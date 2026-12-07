"""Router: read an upload, classify it, hand it to the right agent. Runs inside a queue job."""

import logging
import traceback

from sqlalchemy.orm import Session

from .. import llm
from ..config import settings
from ..db import SessionLocal
from ..models import Message, User
from ..transcribe import transcribe
from . import bookkeeping, compliance, ifta

log = logging.getLogger("haulkit.router")


def process_message(message_id: str) -> None:
    db: Session = SessionLocal()
    try:
        msg = db.get(Message, message_id)
        if not msg:
            return
        msg.status = "processing"
        db.commit()

        media: bytes | None = None
        mime = msg.media_mime
        if msg.type == "audio" and msg.media_path and not msg.transcript:
            msg.transcript = transcribe(settings.upload_dir / msg.media_path)
            db.commit()
        elif msg.media_path and msg.type in ("image", "doc"):
            media = (settings.upload_dir / msg.media_path).read_bytes()

        user = db.get(User, msg.user_id)
        text = msg.transcript or msg.raw_text
        data = llm.classify_and_extract(text=text, media=media, mime=mime, language_hint=user.language if user else "en")

        kind = data.get("kind", "unknown")
        msg.kind = kind
        reasons: list[str] = []
        if kind == "receipt" and data.get("receipt"):
            status, reasons = bookkeeping.apply(db, msg, data)
        elif kind == "trip" and data.get("trip"):
            status, reasons = ifta.apply_trip(db, msg, data)
        elif kind == "document" and data.get("document"):
            status, reasons = compliance.apply_document(db, msg, data)
        elif kind == "question" and data.get("question"):
            q = data["question"]
            doc = compliance.find_document(db, msg.company_id, q.get("doc_type"), msg.truck_id)
            data["answer_document_id"] = doc.id if doc else None
            status = "answered"
        else:
            status, reasons = "needs_review", ["could not tell what this is"]

        data["review_reasons"] = reasons
        msg.result = data
        msg.status = status
        db.commit()
    except Exception as e:
        db.rollback()
        log.exception("processing failed for %s", message_id)
        msg = db.get(Message, message_id)
        if msg:
            msg.status = "needs_review"
            msg.error = f"{e}\n{traceback.format_exc()[-1500:]}"
            reason = "AI not configured" if isinstance(e, llm.AINotConfigured) else "processing error"
            msg.result = {"review_reasons": [reason], "kind": "unknown"}
            db.commit()
    finally:
        db.close()
