"""Run real extraction on receipt / document photos and print what the AI read.

    .venv/bin/python scripts/try_extract.py samples/*.jpg
    .venv/bin/python scripts/try_extract.py --text "Paid 380 for tires in Saskatoon"

Each photo is one paid Claude call. Ignores MOCK_AI so it always tests the real model.
"""

import json
import mimetypes
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import llm  # noqa: E402
from app.config import settings  # noqa: E402

settings.mock_ai = False


def show(label: str, **kw):
    t0 = time.time()
    try:
        out = llm.classify_and_extract(**kw)
    except Exception as e:
        print(f"\n== {label}: FAILED ({type(e).__name__}) {e}")
        return
    print(f"\n== {label}  ({time.time() - t0:.1f}s)  kind={out['kind']} confidence={out['confidence']}")
    print("   ", out["confirm_text"])
    for k in ("receipt", "trip", "document", "question"):
        if out.get(k):
            print("   ", json.dumps(out[k], ensure_ascii=False))


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--text"]:
        show("text", text=" ".join(args[1:]), media=None, mime=None)
    for p in args if args[:1] != ["--text"] else []:
        path = Path(p)
        mime = mimetypes.guess_type(path.name)[0] or "image/jpeg"
        show(path.name, text=None, media=path.read_bytes(), mime=mime)
