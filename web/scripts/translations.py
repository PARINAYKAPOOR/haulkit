"""Export every Punjabi and Hindi line for a native speaker to check, then load their fixes back.

    python3 web/scripts/translations.py export      # -> docs/translations-review.csv
    python3 web/scripts/translations.py import docs/translations-review.csv

The CSV opens in Google Sheets or Excel. Each row has the English, the Punjabi and the Hindi side by
side, with "correct?" and "fix" columns. The reviewer types Y, or writes the better wording in "fix".
`import` puts every fix back into the exact place in the code it came from (and refuses anything ambiguous).
"""

import csv
import re
import sys
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
SRC = WEB / "src"
OUT = WEB.parent / "docs" / "translations-review.csv"
INDIC = re.compile(r"[਀-੿ऀ-ॿ]")
STR = r'"((?:[^"\\]|\\.)*)"'
KV = re.compile(r"(\w+):\s*" + STR)
INLINE = re.compile(r"\ben:\s*" + STR + r",\s*pa:\s*" + STR + r",\s*hi:\s*" + STR)
BLOCK_START = re.compile(r"^\s*(en|pa|hi):\s*\{(.*)$")

WHERE = {
    "lib/i18n.ts": "Driver app",
    "app/login/page.tsx": "Login page",
    "components/landing/Interactive.tsx": "Website demo (chat)",
    "components/landing/DemoVideo.tsx": "Website video captions",
}
HEADER = ["id", "where", "file", "key", "English", "Punjabi", "Punjabi correct? (Y/N)", "Punjabi fix",
          "Hindi", "Hindi correct? (Y/N)", "Hindi fix", "Notes"]


def collect() -> list[dict]:
    rows: list[dict] = []
    for path in sorted(SRC.rglob("*.ts*")):
        text = path.read_text()
        if not INDIC.search(text):
            continue
        rel = path.relative_to(SRC).as_posix()
        seen: set[str] = set()
        # 1) Inline {en, pa, hi} triples (video captions)
        for i, m in enumerate(INLINE.finditer(text), 1):
            rows.append({"file": rel, "key": f"caption {i}", "English": m[1], "Punjabi": m[2], "Hindi": m[3]})
            seen.update([m[2], m[3]])
        # 2) Keyed blocks: en: { key: "..." }, pa: { ... }, hi: { ... } (one line or many)
        blocks: dict[str, dict[str, str]] = {}
        lang, depth = None, 0
        for line in text.splitlines():
            m = BLOCK_START.match(line) if lang is None else None
            if m:
                lang, depth = m[1], 1
                line = m[2]
            if lang is None:
                continue
            if INLINE.search(line):
                continue
            for k, v in KV.findall(line):
                blocks.setdefault(lang, {}).setdefault(k, v)
            depth += line.count("{") - line.count("}")
            if depth <= 0:
                lang = None
        if "pa" in blocks or "hi" in blocks:
            for k in list(blocks.get("en", {})) + [k for k in blocks.get("pa", {}) if k not in blocks.get("en", {})]:
                pa, hi = blocks.get("pa", {}).get(k, ""), blocks.get("hi", {}).get(k, "")
                if not (pa or hi):
                    continue
                rows.append({"file": rel, "key": k, "English": blocks.get("en", {}).get(k, ""), "Punjabi": pa, "Hindi": hi})
                seen.update([pa, hi])
        # 3) Any other Punjabi/Hindi text (demo chat bubbles etc.): no English partner in the code
        for m in re.finditer(STR + r"|>([^<>{}\"]*[਀-੿ऀ-ॿ][^<>{}\"]*)<", text):
            s = (m[1] if m[1] is not None else m[2]).strip()
            if not s or not INDIC.search(s) or s in seen:
                continue
            seen.add(s)
            gurmukhi = bool(re.search(r"[਀-੿]", s))
            rows.append({"file": rel, "key": "text", "English": "", "Punjabi": s if gurmukhi else "",
                         "Hindi": "" if gurmukhi else s, "Notes": "Mixed with English" if re.search(r"[A-Za-z]{3}", s) else ""})
    for i, r in enumerate(rows, 1):
        r["id"] = i
        r["where"] = WHERE.get(r["file"], "Website" if r["file"].startswith(("components/landing", "app/page")) else r["file"])
    return rows


def export() -> None:
    rows = collect()
    OUT.parent.mkdir(exist_ok=True)
    with OUT.open("w", newline="", encoding="utf-8-sig") as f:  # BOM so Excel shows Gurmukhi/Devanagari
        w = csv.DictWriter(f, HEADER, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({**{h: "" for h in HEADER}, **r})
    by = {}
    for r in rows:
        by[r["where"]] = by.get(r["where"], 0) + 1
    print(f"{len(rows)} rows -> {OUT}")
    for k, v in by.items():
        print(f"  {k}: {v}")


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"', '\\"')


def apply(csv_path: str) -> None:
    changed, problems = 0, []
    with open(csv_path, encoding="utf-8-sig") as f:
        for r in csv.DictReader(f):
            for lang in ("Punjabi", "Hindi"):
                old, new = (r.get(lang) or "").strip(), (r.get(f"{lang} fix") or "").strip()
                if not new or new == old:
                    continue
                path = SRC / r["file"]
                text = path.read_text()
                # Match the literal as it appears in code: quoted string, or JSX text between tags.
                quoted = f'"{esc(old)}"'
                n = text.count(quoted)
                if n == 1:
                    path.write_text(text.replace(quoted, f'"{esc(new)}"'))
                    changed += 1
                elif n == 0 and text.count(f">{old}<") == 1:
                    path.write_text(text.replace(f">{old}<", f">{new}<"))
                    changed += 1
                else:
                    problems.append(f"row {r['id']} {lang}: found {n} copies of the original in {r['file']}; change it by hand")
    print(f"{changed} fixes applied.")
    for p in problems:
        print("  !", p)


if __name__ == "__main__":
    if sys.argv[1:2] == ["export"]:
        export()
    elif sys.argv[1:2] == ["import"] and len(sys.argv) == 3:
        apply(sys.argv[2])
    else:
        raise SystemExit(__doc__)
