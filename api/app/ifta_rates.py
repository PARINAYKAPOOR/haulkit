"""Official IFTA quarterly tax rates (diesel, CAN$ per litre), read from IFTA, Inc.'s published matrix.

Each quarter: run  `python scripts/load_ifta_rates.py 2027 1`  to download that quarter's matrix from
iftach.org and save it to app/data/ifta_rates/2027Q1.json. Until a quarter's file exists, the IFTA draft
shows kilometres and litres only (no dollar amounts): never guess a tax rate.

The matrix lists mid-quarter changes as extra rows ("OHIO 10/4/26") and surcharges as "KENTUCKY SurChg".
We keep both, so tax is worked out with the rate in force on each trip's and each fill-up's date.
"""

import csv
import io
import json
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent / "data" / "ifta_rates"
SOURCE_URL = "https://www.iftach.org/taxmatrix/charts/{q}Q{year}.csv"

NAMES = {
    "ALBERTA": "AB", "BRITISH COLUMBIA": "BC", "MANITOBA": "MB", "NEW BRUNSWICK": "NB", "NEWFOUNDLAND": "NL",
    "NOVA SCOTIA": "NS", "ONTARIO": "ON", "PRINCE EDWARD ISLAND": "PE", "QUEBEC": "QC", "SASKATCHEWAN": "SK",
    "ALABAMA": "AL", "ARIZONA": "AZ", "ARKANSAS": "AR", "CALIFORNIA": "CA", "COLORADO": "CO", "CONNECTICUT": "CT",
    "DELAWARE": "DE", "FLORIDA": "FL", "GEORGIA": "GA", "IDAHO": "ID", "ILLINOIS": "IL", "INDIANA": "IN",
    "IOWA": "IA", "KANSAS": "KS", "KENTUCKY": "KY", "LOUISIANA": "LA", "MAINE": "ME", "MARYLAND": "MD",
    "MASSACHUSETTS": "MA", "MICHIGAN": "MI", "MINNESOTA": "MN", "MISSISSIPPI": "MS", "MISSOURI": "MO",
    "MONTANA": "MT", "NEBRASKA": "NE", "NEVADA": "NV", "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ",
    "NEW MEXICO": "NM", "NEW YORK": "NY", "NORTH CAROLINA": "NC", "NORTH DAKOTA": "ND", "OHIO": "OH",
    "OKLAHOMA": "OK", "OREGON": "OR", "PENNSYLVANIA": "PA", "RHODE ISLAND": "RI", "SOUTH CAROLINA": "SC",
    "SOUTH DAKOTA": "SD", "TENNESSEE": "TN", "TEXAS": "TX", "UTAH": "UT", "VERMONT": "VT", "VIRGINIA": "VA",
    "WASHINGTON": "WA", "WEST VIRGINIA": "WV", "WISCONSIN": "WI", "WYOMING": "WY",
}
_LABEL = re.compile(r"^(?P<name>[A-Z .]+?)\s*(?P<sur>SurChg)?\s*(?P<date>\d{1,2}/\d{1,2}/\d{2,4})?\s*(#\d+)?\s*$")


def _money(cell: str) -> float:
    """'$ 0.1500 ' -> 0.15. IFTA's spreadsheet prints zero as '$-'."""
    s = cell.replace("$", "").replace(",", "").strip()
    return 0.0 if s in ("", "-") else float(s)


def _date(s: str) -> date:
    m, d, y = (int(x) for x in s.split("/"))
    return date(2000 + y if y < 100 else y, m, d)


def parse_matrix(text: str, year: int, quarter: int) -> dict:
    """Parse IFTA's quarterly CSV into {code: {"diesel": [[from, rate]], "surcharge": [[from, rate]]}}."""
    rows = list(csv.reader(io.StringIO(text.lstrip("﻿"))))
    if not rows or f"{quarter}" not in rows[0][0] or str(year) not in rows[0][0]:
        raise ValueError(f"File header {rows[0][0] if rows else '?'!r} is not {quarter}Q{year}")
    # The diesel column is headed "Special" on one line and "Diesel" on the next.
    col = next(i for i, h in enumerate(rows[1]) if h.strip().lower() == "special")
    if rows[2][col].strip().lower() != "diesel":
        raise ValueError("Could not find the Special Diesel column")
    start = date(year, 3 * (quarter - 1) + 1, 1)
    out: dict[str, dict[str, list]] = {}
    label = None
    for r in rows[3:]:
        if not r:
            continue
        if r[0].strip() and len(r) > 1 and r[1].strip() == "U.S.":
            label = r[0].strip()
            continue
        if label and len(r) > col and r[1].strip() == "Can":
            m = _LABEL.match(label)
            if not m or m.group("name").strip() not in NAMES:
                raise ValueError(f"Unknown jurisdiction row {label!r}")
            code = NAMES[m.group("name").strip()]
            kind = "surcharge" if m.group("sur") else "diesel"
            frm = _date(m.group("date")) if m.group("date") else start
            out.setdefault(code, {"diesel": [], "surcharge": []})[kind].append([frm.isoformat(), _money(r[col])])
            label = None
    for v in out.values():
        for k in v:
            v[k].sort()
    if len(out) < 55:
        raise ValueError(f"Only {len(out)} jurisdictions found; the file format may have changed")
    return out


def save(year: int, quarter: int, rates: dict, source: str, retrieved: str) -> Path:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    path = DATA_DIR / f"{year}Q{quarter}.json"
    path.write_text(json.dumps({"year": year, "quarter": quarter, "unit": "CAD per litre, special diesel",
                                "source": source, "retrieved": retrieved, "rates": rates}, indent=1, sort_keys=True))
    load.cache_clear()
    return path


@lru_cache
def load(year: int, quarter: int) -> dict | None:
    path = DATA_DIR / f"{year}Q{quarter}.json"
    return json.loads(path.read_text()) if path.exists() else None


def rate_at(table: dict, code: str, on: date, kind: str = "diesel") -> float | None:
    """The rate in force on a date; None if the jurisdiction isn't in the matrix."""
    entry = table["rates"].get(code)
    if not entry:
        return None
    steps = entry.get(kind) or []
    if not steps:
        return 0.0 if kind == "surcharge" else None
    rate = steps[0][1]
    for frm, r in steps:
        if date.fromisoformat(frm) <= on:
            rate = r
    return rate


def changes_mid_quarter(table: dict, code: str) -> bool:
    e = table["rates"].get(code) or {}
    return len(e.get("diesel") or []) > 1 or len(e.get("surcharge") or []) > 1
