# Haulkit

An AI back office for Alberta owner-operators and small fleets. Drivers snap receipts or send voice notes, AI agents turn them into books, IFTA drafts and renewal reminders, and a person reviews anything uncertain.

```
web/   Next.js 14 + Tailwind PWA: landing page, driver app (/app), owner dashboard (/dashboard), staff review (/review)
api/   FastAPI: phone-code login, upload intake, router + agents, IFTA math, reminders cron
```

## Run locally

```bash
cd api && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env              # MOCK_AI=true: no API calls, canned answers
.venv/bin/python -m app.seed      # demo company + logins
.venv/bin/uvicorn app.main:app --port 8000 --reload --reload-dir app
```

```bash
cd web && npm install && npm run dev   # http://localhost:3000
```

Dev logins (code `000000`): owner `780 555 0101`, driver `780 555 0102`, reviewer (Haulkit admin) `780 555 0199`.

Three roles: **owner** (sees the books, fixes details), **driver** (sends receipts, trips and papers) and **reviewer** (Haulkit's admin: checks and approves every receipt; owners never approve).

## How an upload flows

`POST /uploads` → `intake.new_item()` saves the file and a `messages` row → job queue (RQ if `REDIS_URL`, else an in-process thread pool) → `agents/router.py` transcribes voice (Whisper), then one Claude vision call classifies and extracts (`llm.py`, strict JSON schema) → bookkeeping / IFTA / compliance / vault agent → review rules (confidence < 0.85, over $1,000, possible duplicate, every new document) → driver taps Yes/Fix, or the item goes to `/review`.

WhatsApp (phase 2) is a webhook that calls the same `new_item()`.

## Turning on real AI

`MOCK_AI=false` in `api/.env` (now the default) uses Claude for real; sign in with `ant auth login` (or set `ANTHROPIC_API_KEY`). Try it on photos without the app: `.venv/bin/python scripts/try_extract.py samples/*.jpg`. Voice needs `OPENAI_API_KEY`; without it, voice notes go to review marked "AI not configured" (never a made-up transcript). SMS needs the Twilio keys (otherwise texts print to the console). Set `MOCK_AI=true` to demo with no API calls.

## Quarterly and pre-launch chores

- **IFTA rates, every quarter.** Once IFTA posts the next quarter (a few weeks before it starts), run
  `cd api && .venv/bin/python scripts/load_ifta_rates.py 2027 1` and commit `api/app/data/ifta_rates/`.
  Until a quarter's rates are loaded, its IFTA draft shows km and litres only, marked as a preview.
- **AI accuracy test.** `scripts/make_eval_set.py` builds fake receipts and messages with known answers in `api/eval/`;
  `scripts/eval_extract.py` scores the AI (one paid Claude call per case; `--mock` is free). Re-run it after changing the
  prompt or model. Put real receipts in `api/samples/` (never committed) and try them with `scripts/try_extract.py`.
- **ELD mileage.** Owners import their ELD's IFTA mileage CSV on the IFTA page (miles or km, any column names; re-imports are refused, and an import can be undone).
- **Translations.** `python3 web/scripts/translations.py export` writes `docs/translations-review.csv` for a native speaker;
  `... import docs/translations-review.csv` loads their fixes back.
- **Real phones.** Run `docs/phone-test-checklist.md` on an iPhone and an Android once the site is on https.
- Later: Postgres row-level security as a second guard on company isolation; web push needs VAPID keys.

## Production

`ENV=prod` refuses to start unless everything is safe: a 32+ character `JWT_SECRET`, Postgres `DATABASE_URL`, a private S3 bucket (`STORAGE_BACKEND=s3`), `ANTHROPIC_API_KEY`, Twilio keys and an https `WEB_ORIGIN`. It also turns off the `000000` code, `/docs` and the `/dev` routes. Every setting is listed in `api/.env.example`; set them as host secrets, never in a committed file.

- **Database migrations** (Alembic, `api/migrations/`): run `python -m app.migrate` once per deploy, before the new version starts (the host's "release command"). In dev the API migrates itself on startup. After changing `models.py`: `alembic revision --autogenerate -m "what changed"`.
- **Files** go to a private S3-compatible bucket (AWS S3 `ca-central-1`, Supabase Storage or R2). The API hands out 5-minute signed links; the bucket is never public.
- **Background work** runs inside the API process (one instance is fine to start). Uploads left half-done by a restart are picked up again, and a message is never processed twice. Keep `RUN_SCHEDULER=true` on exactly one instance for the 8am reminders.
- **Health check**: `GET /health` returns 503 if the database or storage is down.
- **Errors**: set `SENTRY_DSN` to get alerts (no request bodies or personal data are sent).
- **Container**: `docker build -t haulkit-api api/`. The web app deploys separately (Vercel) with `NEXT_PUBLIC_API_URL` pointing at the API.
