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
- Add Postgres row-level security as a second guard on company isolation.
- Web push needs VAPID keys (the service worker already handles `push` events).

## Production

`ENV=prod` refuses to start unless everything is safe: a 32+ character `JWT_SECRET`, Postgres `DATABASE_URL`, a private S3 bucket (`STORAGE_BACKEND=s3`), `ANTHROPIC_API_KEY`, Twilio keys and an https `WEB_ORIGIN`. It also turns off the `000000` code, `/docs` and the `/dev` routes. Every setting is listed in `api/.env.example`; set them as host secrets, never in a committed file.

- **Database migrations** (Alembic, `api/migrations/`): run `python -m app.migrate` once per deploy, before the new version starts (the host's "release command"). In dev the API migrates itself on startup. After changing `models.py`: `alembic revision --autogenerate -m "what changed"`.
- **Files** go to a private S3-compatible bucket (AWS S3 `ca-central-1`, Supabase Storage or R2). The API hands out 5-minute signed links; the bucket is never public.
- **Background work** runs inside the API process (one instance is fine to start). Uploads left half-done by a restart are picked up again, and a message is never processed twice. Keep `RUN_SCHEDULER=true` on exactly one instance for the 8am reminders.
- **Health check**: `GET /health` returns 503 if the database or storage is down.
- **Errors**: set `SENTRY_DSN` to get alerts (no request bodies or personal data are sent).
- **Container**: `docker build -t haulkit-api api/`. The web app deploys separately (Vercel) with `NEXT_PUBLIC_API_URL` pointing at the API.
