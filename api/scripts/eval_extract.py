"""Score the AI against the test set built by make_eval_set.py.

    .venv/bin/python scripts/eval_extract.py              # real AI (paid: one Claude call per case)
    .venv/bin/python scripts/eval_extract.py --mock       # check the scoring code for free
    .venv/bin/python scripts/eval_extract.py --only r0,t1  # cases whose id starts with r0 or t1

What matters most is "silent mistakes": a wrong field on a receipt the app would NOT flag for
review (confidence >= the auto-confirm bar, amount readable, under the review threshold). Wrong
answers that get flagged are caught by the reviewer; silent ones reach the books.
Voice cases need OPENAI_API_KEY (Whisper); they are skipped without it.
"""

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import llm, transcribe  # noqa: E402
from app.config import settings  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent / "eval"
MIME = {".jpg": "image/jpeg", ".png": "image/png", ".m4a": "audio/mp4"}


def close(a, b, tol):
    return a is not None and b is not None and abs(float(a) - float(b)) <= tol


def flagged(out: dict) -> bool:
    r = out.get("receipt") or {}
    amt = r.get("amount")
    return (out.get("confidence") or 0) < settings.auto_confirm_min_confidence or (
        out.get("kind") == "receipt" and (amt is None or amt > settings.review_amount_threshold))


def score(case: dict, out: dict) -> dict:
    exp = case["expect"]
    checks: dict[str, bool] = {"kind": out.get("kind") == exp["kind"]}
    if exp["kind"] == "receipt":
        r = out.get("receipt") or {}
        if "category" in exp:
            checks["category"] = r.get("category") == exp["category"]
        if "province" in exp:
            checks["province"] = r.get("province") == exp["province"]
        if exp.get("note", "").startswith("US slip"):
            # USD total must not be booked silently as CAD
            checks["usd_not_silent"] = r.get("amount") is None or flagged(out)
        elif "amount" in exp:
            checks["amount"] = close(r.get("amount"), exp["amount"], 0.02)
        if exp.get("gst") is not None:
            checks["gst"] = close(r.get("gst"), exp["gst"], 0.05)
        if exp.get("litres") is not None:
            checks["litres"] = close(r.get("litres"), exp["litres"], max(1.0, 0.01 * exp["litres"]))
        if "date" in exp:
            checks["date"] = r.get("date") == exp["date"]
    elif exp["kind"] == "trip":
        t = out.get("trip") or {}
        legs = t.get("legs") or []
        checks["total_km"] = close(sum(l["km"] for l in legs), exp["total_km"], 0.03 * exp["total_km"])
        checks["provinces"] = set(exp["provinces"]) <= {l["jurisdiction"] for l in legs}
    wrong = [k for k, ok in checks.items() if not ok]
    return {"checks": checks, "wrong": wrong, "flagged": flagged(out), "silent": bool(wrong) and not flagged(out)}


def run_case(case: dict) -> dict:
    t0 = time.time()
    try:
        if case["type"] == "voice":
            if not settings.openai_api_key and not llm.mock_enabled():
                return {**case, "skipped": "no OPENAI_API_KEY"}
            data = (ROOT / case["file"]).read_bytes()
            heard = transcribe.transcribe(data, case["file"])
            out = llm.classify_and_extract(text=heard, media=None, mime=None, language_hint=case["lang"])
            case = {**case, "heard": heard}
        elif case["type"] == "photo":
            p = ROOT / case["file"]
            out = llm.classify_and_extract(text=None, media=p.read_bytes(), mime=MIME[p.suffix])
        else:
            out = llm.classify_and_extract(text=case["text"], media=None, mime=None,
                                           language_hint={"hinglish": "pa"}.get(case["lang"], case["lang"]))
    except Exception as e:  # noqa: BLE001
        return {**case, "error": f"{type(e).__name__}: {e}", "secs": round(time.time() - t0, 1)}
    return {**case, "out": out, **score(case, out), "secs": round(time.time() - t0, 1)}


def main():
    args = sys.argv[1:]
    settings.mock_ai = "--mock" in args
    only = tuple(args[args.index("--only") + 1].split(",")) if "--only" in args else ("",)
    cases = [c for c in json.loads((ROOT / "cases.json").read_text()) if c["id"].startswith(only)]
    llm.classify_and_extract(text="warm-up", media=None, mime=None) if cases and not settings.mock_ai else None  # sign in once before going parallel
    with ThreadPoolExecutor(4) as ex:
        results = list(ex.map(run_case, cases))

    done = [r for r in results if "checks" in r]
    fields: dict[str, list[bool]] = {}
    for r in done:
        for k, ok in r["checks"].items():
            fields.setdefault(k, []).append(ok)
    print(f"\n{'mock' if settings.mock_ai else settings.anthropic_model}: {len(done)} scored, "
          f"{sum(1 for r in results if 'skipped' in r)} skipped, {sum(1 for r in results if 'error' in r)} errors\n")
    for typ in ("photo", "text", "voice"):
        rs = [r for r in done if r["type"] == typ]
        if rs:
            allright = sum(1 for r in rs if not r["wrong"])
            print(f"  {typ:6} all fields right: {allright}/{len(rs)}   silent mistakes: {sum(r['silent'] for r in rs)}")
    print("\n  field accuracy:")
    for k, v in fields.items():
        print(f"    {k:15} {sum(v)}/{len(v)}")
    print("\n  misses (! = silent, would reach the books without review):")
    for r in done:
        if r["wrong"]:
            got = r["out"].get("receipt") or r["out"].get("trip") or {}
            shown = {k: got.get(k) for k in ("category", "amount", "gst", "province", "litres", "date")} if r["out"].get("receipt") else got
            print(f"   {'!' if r['silent'] else ' '} {r['id']} {r.get('style') or r.get('lang')}: wrong {r['wrong']} "
                  f"conf={r['out'].get('confidence')} got={json.dumps(shown, ensure_ascii=False)[:220]}")
            print(f"       expected={json.dumps(r['expect'], ensure_ascii=False)[:220]}")
    for r in results:
        if "error" in r:
            print(f"   ERROR {r['id']}: {r['error'][:200]}")
    out = ROOT / "last_run.json"
    out.write_text(json.dumps(results, indent=1, ensure_ascii=False, default=str))
    print(f"\n  full results: {out}")


if __name__ == "__main__":
    main()
