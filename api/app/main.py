import logging
import time
import uuid
from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from . import storage
from .config import settings
from .db import SessionLocal
from .reminders import run_reminders
from .routes import account, capture, office, review

logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("haulkit")
VERSION = "0.2.0"

if settings.sentry_dsn:
    import sentry_sdk

    # No request bodies or personal data: receipts and phone numbers stay out of Sentry.
    sentry_sdk.init(dsn=settings.sentry_dsn, environment=settings.env, release=VERSION,
                    send_default_pii=False, traces_sample_rate=0.0)


def _resume_unfinished() -> None:
    """In-process jobs die with the process: put anything left unfinished back on the queue."""
    from .jobs import enqueue_message
    from .models import Message

    with SessionLocal() as db:
        db.query(Message).filter(Message.status == "processing").update({Message.status: "queued"}, synchronize_session=False)
        db.commit()
        ids = [mid for (mid,) in db.query(Message.id).filter(Message.status == "queued")]
    for mid in ids:
        enqueue_message(mid)
    if ids:
        log.info("resumed %s unfinished uploads", len(ids))


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.auto_migrate:
        from .migrate import upgrade

        upgrade()
    if not settings.redis_url and settings.run_scheduler:
        _resume_unfinished()
    sched = None
    if settings.run_scheduler:
        sched = BackgroundScheduler(timezone="America/Edmonton")
        sched.add_job(run_reminders, "cron", hour=8, minute=0, id="reminders", coalesce=True, misfire_grace_time=3600)
        sched.start()
    log.info("Haulkit API %s started (env=%s, storage=%s)", VERSION, settings.env, settings.storage_backend)
    yield
    if sched:
        sched.shutdown(wait=False)


app = FastAPI(
    title="Haulkit API", version=VERSION, lifespan=lifespan,
    # The interactive API docs are handy locally but only help attackers in production.
    docs_url=None if settings.is_prod else "/docs",
    redoc_url=None, openapi_url=None if settings.is_prod else "/openapi.json",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def request_log(request: Request, call_next):
    rid = request.headers.get("x-request-id") or uuid.uuid4().hex[:12]
    start = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        log.exception("unhandled error rid=%s %s %s", rid, request.method, request.url.path)
        response = JSONResponse({"detail": "Something went wrong on our side. Try again."}, status_code=500)
    ms = (time.perf_counter() - start) * 1000
    # Path only: never log query strings or bodies (file tokens, phone numbers).
    path = "/files/…" if request.url.path.startswith("/files/") else request.url.path
    if request.url.path != "/health":
        log.info("rid=%s %s %s %s %.0fms", rid, request.method, path, response.status_code, ms)
    response.headers["X-Request-ID"] = rid
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    if settings.is_prod:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response


for r in (account.router, capture.router, office.router, review.router):
    app.include_router(r)


@app.get("/health")
def health():
    """Liveness + readiness: the database and file storage must both answer."""
    checks: dict[str, str] = {}
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        checks["database"] = "ok"
    except Exception:  # noqa: BLE001
        log.exception("health: database down")
        checks["database"] = "down"
    try:
        storage.check()
        checks["storage"] = "ok"
    except Exception:  # noqa: BLE001
        log.exception("health: storage down")
        checks["storage"] = "down"
    ok = all(v == "ok" for v in checks.values())
    return JSONResponse({"ok": ok, "version": VERSION, **checks}, status_code=200 if ok else 503)


if not settings.is_prod:

    @app.post("/dev/run-reminders")
    def dev_run_reminders():
        return {"sent": run_reminders()}
