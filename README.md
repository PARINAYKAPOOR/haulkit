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

Dev logins (code `000000`): owner `780 555 0101`, driver `780 555 0102`, reviewer `780 555 0199`, other company `403 555 0201`.

## How an upload flows

`POST /uploads` → `intake.new_item()` saves the file and a `messages` row → job queue (RQ if `REDIS_URL`, else an in-process thread pool) → `agents/router.py` transcribes voice (Whisper), then one Claude vision call classifies and extracts (`llm.py`, strict JSON schema) → bookkeeping / IFTA / compliance / vault agent → review rules (confidence < 0.85, over $1,000, possible duplicate, every new document) → driver taps Yes/Fix, or the item goes to `/review`.

WhatsApp (phase 2) is a webhook that calls the same `new_item()`.

## Turning on real AI

`MOCK_AI=false` in `api/.env` (now the default) uses Claude for real; sign in with `ant auth login` (or set `ANTHROPIC_API_KEY`). Try it on photos without the app: `.venv/bin/python scripts/try_extract.py samples/*.jpg`. Voice needs `OPENAI_API_KEY`; without it, voice notes go to review marked "AI not configured" (never a made-up transcript). SMS needs the Twilio keys (otherwise texts print to the console). Set `MOCK_AI=true` to demo with no API calls.

## Before real customers

- IFTA rates in `api/app/agents/ifta.py` are **sample placeholders**: load the official quarterly table.
- Punjabi and Hindi strings in `web/src/lib/i18n.ts` are drafts: have a Punjabi-speaking driver check them.
- Move to Postgres in `ca-central-1` (set `DATABASE_URL`), add Alembic migrations and row-level security, and put uploads in an encrypted Canadian S3 bucket.
- Web push needs VAPID keys (the service worker already handles `push` events).
