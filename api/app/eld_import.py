"""Read an ELD's IFTA mileage report (CSV) into trips.

Every ELD exports something like "date, unit, jurisdiction, distance", but the column names, units
(miles or km), date style and province spelling differ. We guess the columns from the header, let the
owner correct the guess, and preview the km by jurisdiction before anything is saved.

One trip is made per (date, truck); a file is remembered by its hash so importing it twice is refused.
"""

import csv
import hashlib
import io
import re
from collections import defaultdict
from datetime import date, datetime

from .ifta_rates import NAMES

MILE_KM = 1.609344
CODES = set(NAMES.values())
FIELDS = ("date", "unit", "jurisdiction", "distance")
HINTS = {
    "date": ("date", "day", "trip date", "start date", "time"),
    "unit": ("vehicle", "unit", "truck", "asset", "equipment", "tractor"),
    "jurisdiction": ("jurisdiction", "state", "province", "state/province", "region", "juris"),
    "distance": ("distance", "miles", "mileage", "km", "kilometers", "kilometres", "total distance", "taxable"),
}


class ImportError_(ValueError):
    pass


def _norm(h: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z/ ]", " ", h.lower())).strip()


def _is_juris_header(c: str) -> bool:
    h = _norm(c)
    return h in HINTS["jurisdiction"] or "jurisdiction" in h or h.startswith(("state", "province"))


def read_rows(data: bytes) -> tuple[list[str], list[list[str]], str]:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = data.decode("latin-1")
    lines = text.splitlines()
    # Some ELDs put a title or company line above the real header: find the line that names a
    # jurisdiction column, and the delimiter that splits it.
    for i, line in enumerate(lines[:15]):
        for delim in (",", ";", "\t"):
            cells = next(csv.reader([line], delimiter=delim))
            if len(cells) > 2 and any(_is_juris_header(c) for c in cells):
                rows = [r for r in csv.reader(io.StringIO("\n".join(lines[i + 1:])), delimiter=delim) if any(c.strip() for c in r)]
                return [c.strip() for c in cells], rows, delim
    raise ImportError_("Couldn't find a header row with a State, Province or Jurisdiction column.")


def guess_mapping(header: list[str]) -> dict:
    m: dict = {}
    normed = [_norm(h) for h in header]
    for field in FIELDS:
        best = None
        for i, h in enumerate(normed):
            if i in m.values():
                continue
            if h in HINTS[field]:
                best = i
                break
            if best is None and any(k in h for k in HINTS[field]) and not (field == "date" and "odometer" in h):
                best = i
        m[field] = best
    dist = normed[m["distance"]] if m["distance"] is not None else ""
    m["distance_unit"] = "km" if re.search(r"\bkm\b|kilomet", dist) else "mi"
    return m


def jurisdiction_code(v: str) -> str | None:
    s = re.sub(r"[^A-Za-z ]", " ", v).strip().upper()
    s = re.sub(r"\s+", " ", s)
    if s in CODES:
        return s
    if s in NAMES:
        return NAMES[s]
    if s in ("NEWFOUNDLAND AND LABRADOR", "NEWFOUNDLAND LABRADOR"):
        return "NL"
    if s in ("PEI", "P E I"):
        return "PE"
    if s in ("QUEBEC", "QUÉBEC", "QU BEC"):
        return "QC"
    return None


def _number(v: str, decimal_comma: bool = False) -> float | None:
    v = v.strip()
    if decimal_comma and re.fullmatch(r"-?\d+,\d{1,3}", v):
        v = v.replace(",", ".")
    s = re.sub(r"[^\d.\-]", "", v.replace(",", ""))
    try:
        return float(s)
    except ValueError:
        return None


def _date_parser(values: list[str]):
    """Pick one date format for the whole file (MM/DD vs DD/MM decided by the data)."""
    vals = [v.strip().split("T")[0].split(" ")[0] for v in values if v.strip()]
    day_first = any(re.match(r"^(\d{1,2})[/-](\d{1,2})[/-]\d{2,4}$", v) and int(re.match(r"^(\d{1,2})", v).group(1)) > 12 for v in vals)
    fmts = ["%Y-%m-%d", "%Y/%m/%d"] + (["%d/%m/%Y", "%d-%m-%Y", "%d/%m/%y"] if day_first else ["%m/%d/%Y", "%m-%d-%Y", "%m/%d/%y"])

    def parse(v: str) -> date | None:
        v = v.strip().split("T")[0]
        for cand in (v, v.split(" ")[0]):
            for f in fmts + ["%b %d, %Y", "%d %b %Y", "%B %d, %Y"]:
                try:
                    return datetime.strptime(cand, f).date()
                except ValueError:
                    pass
        return None

    return parse


def _unit_key(v: str) -> str:
    s = re.sub(r"(?i)\b(truck|unit|tractor|vehicle|#)\b", " ", v)
    s = re.sub(r"[^A-Za-z0-9]", "", s).upper()
    return s.lstrip("0") or s


def parse(data: bytes, mapping: dict | None, trucks: dict[str, str], fallback_date: date | None) -> dict:
    """trucks: unit_no -> truck id. Returns a preview with trips ready to save."""
    header, rows, delim = read_rows(data)
    m = {**guess_mapping(header), **{k: v for k, v in (mapping or {}).items() if v is not None or k in FIELDS}}
    if m.get("jurisdiction") is None or m.get("distance") is None:
        raise ImportError_("Pick which columns hold the jurisdiction and the distance.")
    factor = MILE_KM if m.get("distance_unit", "mi") == "mi" else 1.0
    col = lambda r, k: r[m[k]] if m.get(k) is not None and m[k] < len(r) else ""  # noqa: E731
    parse_date = _date_parser([col(r, "date") for r in rows]) if m.get("date") is not None else None
    tkeys = {_unit_key(u): tid for u, tid in trucks.items()}

    trips: dict[tuple, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    by_j: dict[str, float] = defaultdict(float)
    problems: list[str] = []
    bad_j: set[str] = set()
    unmatched: set[str] = set()
    skipped = 0
    for n, r in enumerate(rows, 2):
        jraw, draw = col(r, "jurisdiction").strip(), col(r, "distance").strip()
        if not jraw and not draw:
            continue
        if jraw.lower().startswith("total"):
            continue  # summary lines at the bottom of the report
        j = jurisdiction_code(jraw)
        dist = _number(draw, decimal_comma=delim == ";")
        if j is None:
            bad_j.add(jraw)
            skipped += 1
            continue
        if dist is None or dist < 0:
            skipped += 1
            continue
        d = parse_date(col(r, "date")) if parse_date else None
        if d is None:
            d = fallback_date
        if d is None:
            if not parse_date:
                raise ImportError_("This report has no date column. Pick the quarter it covers.")
            problems.append(f"Row {n}: no readable date.")
            skipped += 1
            continue
        u = col(r, "unit").strip()
        tid = tkeys.get(_unit_key(u)) if u else None
        if u and tid is None:
            unmatched.add(u)
        trips[(d, tid, u)][j] += dist * factor
        by_j[j] += dist * factor

    if bad_j:
        problems.append(f"Unknown jurisdiction names skipped: {', '.join(sorted(bad_j)[:8])}.")
    if unmatched:
        problems.append(f"Unit numbers not in your fleet (saved without a truck): {', '.join(sorted(unmatched)[:8])}.")
    if skipped:
        problems.append(f"{skipped} row(s) skipped.")
    if not trips:
        raise ImportError_("No mileage rows found. Check the column choices.")
    dates = sorted(k[0] for k in trips)
    return {
        "header": header,
        "mapping": m,
        "rows": len(rows),
        "trips": [{"date": d.isoformat(), "truck_id": tid, "unit": u,
                   "legs": [{"jurisdiction": j, "km": round(km, 1)} for j, km in sorted(legs.items()) if km > 0]}
                  for (d, tid, u), legs in sorted(trips.items(), key=lambda kv: (kv[0][0], kv[0][2]))],
        "by_jurisdiction": [{"jurisdiction": j, "km": round(km, 1)} for j, km in sorted(by_j.items(), key=lambda x: -x[1])],
        "total_km": round(sum(by_j.values()), 1),
        "first_date": dates[0].isoformat(),
        "last_date": dates[-1].isoformat(),
        "problems": problems,
        "file_hash": hashlib.sha256(data).hexdigest()[:16],
    }
