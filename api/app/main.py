import logging
from contextlib import asynccontextmanager

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import Base, engine
from .reminders import run_reminders
from .routes import account, capture, office, review

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)  # swap for Alembic migrations before production
    if not settings.redis_url:
        # In-process jobs die with the process: pick up anything left unfinished.
        from .db import SessionLocal
        from .jobs import enqueue_message
        from .models import Message

        with SessionLocal() as db:
            for (mid,) in db.query(Message.id).filter(Message.status.in_(["queued", "processing"])):
                enqueue_message(mid)
    sched = BackgroundScheduler(timezone="America/Edmonton")
    sched.add_job(run_reminders, "cron", hour=8, minute=0, id="reminders")
    sched.start()
    yield
    sched.shutdown(wait=False)


app = FastAPI(title="Haulkit API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin, "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (account.router, capture.router, office.router, review.router):
    app.include_router(r)


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/dev/run-reminders")
def dev_run_reminders():
    if settings.env != "dev":
        return {"error": "dev only"}
    return {"sent": run_reminders()}
