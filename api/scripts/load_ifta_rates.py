"""Download one quarter's official IFTA tax matrix and save the diesel rates.

    .venv/bin/python scripts/load_ifta_rates.py 2027 1

Run it once IFTA posts a quarter (usually a few weeks before the quarter starts), then commit
app/data/ifta_rates/<year>Q<q>.json. Check the printed Alberta and mid-quarter lines against
iftach.org before relying on them.
"""

import sys
from datetime import date
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import ifta_rates  # noqa: E402


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    year, quarter = int(sys.argv[1]), int(sys.argv[2])
    url = ifta_rates.SOURCE_URL.format(year=year, q=quarter)
    r = httpx.get(url, timeout=30, follow_redirects=True)
    if r.status_code != 200 or "Quarter" not in r.text[:200]:
        raise SystemExit(f"IFTA has not posted {quarter}Q{year} yet ({url} -> HTTP {r.status_code}).")
    rates = ifta_rates.parse_matrix(r.text, year, quarter)
    path = ifta_rates.save(year, quarter, rates, url, date.today().isoformat())
    print(f"Saved {len(rates)} jurisdictions to {path}")
    for code in ("AB", "BC", "SK", "MB", "ON"):
        print(f"  {code}: {rates[code]['diesel']}")
    for code, v in sorted(rates.items()):
        if len(v["diesel"]) > 1 or v["surcharge"]:
            print(f"  note {code}: diesel {v['diesel']} surcharge {v['surcharge']}")


if __name__ == "__main__":
    main()
