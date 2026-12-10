"""Daily reminder cron: 60 / 30 / 7 days before expiry, then daily once inside 7 days until renewed."""

import logging
from datetime import date, datetime
from zoneinfo import ZoneInfo

from sqlalchemy import text

from .db import IS_SQLITE, SessionLocal
from .models import Reminder, User
from .notify import notify_user

log = logging.getLogger("haulkit.reminders")
REMINDER_LOCK = 72_001  # arbitrary app-wide advisory lock id

LABELS = {
    "cab_card": "IRP cab card", "insurance": "insurance", "cvip": "CVIP inspection", "nsc": "NSC profile",
    "licence": "driver's licence", "medical": "medical", "permit": "permit", "other": "document",
}


def run_reminders(today: date | None = None) -> int:
    today = today or datetime.now(ZoneInfo("America/Edmonton")).date()
    db = SessionLocal()
    sent = 0
    try:
        if not IS_SQLITE:
            # Only one server sends reminders, even if several run the scheduler.
            got = db.execute(text("SELECT pg_try_advisory_xact_lock(:k)"), {"k": REMINDER_LOCK}).scalar()
            if not got:
                log.info("reminders already running elsewhere; skipping")
                return 0
        for r in db.query(Reminder).filter(Reminder.acknowledged.is_(False)).all():
            days = (r.due_date - today).days
            send = False
            if days <= 7:
                if not r.sent_7:
                    r.sent_7 = send = True
                elif r.last_daily_sent != today:
                    send = True
            elif days <= 30 and not r.sent_30:
                r.sent_30 = send = True
            elif days <= 60 and not r.sent_60:
                r.sent_60 = send = True
            if not send:
                continue
            r.last_daily_sent = today
            label = LABELS.get(r.document.doc_type, "document")
            when = "has expired" if days < 0 else ("expires today" if days == 0 else f"expires in {days} days")
            body = f"Haulkit: your {label} {when} ({r.due_date:%b %d}). Send a photo of the new one to close this reminder."
            owners = db.query(User).filter(User.company_id == r.company_id, User.role == "owner").all()
            for o in owners:
                try:
                    notify_user(o, f"Renewal: your {label} {when}", body)
                    sent += 1
                except Exception:  # noqa: BLE001  one bad number must not stop the rest
                    log.exception("reminder SMS failed for reminder %s", r.id)
        db.commit()
    finally:
        db.close()
    log.info("reminders sent: %s", sent)
    return sent
