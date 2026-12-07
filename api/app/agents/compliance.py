"""Compliance + vault agents: store documents, read expiry dates, schedule reminders, answer "send my cab card"."""

from datetime import date

from sqlalchemy.orm import Session

from ..models import Document, Message, Reminder


def _d(s: str | None) -> date | None:
    try:
        return date.fromisoformat(s) if s else None
    except ValueError:
        return None


def apply_document(db: Session, msg: Message, data: dict) -> tuple[str, list[str]]:
    d = data["document"] or {}
    doc = db.query(Document).filter(Document.message_id == msg.id).one_or_none() or Document(
        company_id=msg.company_id, message_id=msg.id
    )
    doc.truck_id = msg.truck_id
    doc.user_id = msg.user_id
    doc.doc_type = d.get("doc_type") or "other"
    doc.title = d.get("title")
    doc.file_path = msg.media_path
    doc.file_mime = msg.media_mime
    doc.issue_date = _d(d.get("issue_date"))
    doc.expiry_date = _d(d.get("expiry_date"))
    # Staff confirms the expiry on first upload of each document.
    doc.confirmed = False
    db.add(doc)
    db.flush()
    reasons = ["first upload: confirm expiry date"]
    if not doc.expiry_date and doc.doc_type not in ("nsc", "other"):
        reasons.append("expiry date unreadable")
    return "needs_review", reasons


def activate(db: Session, doc: Document) -> None:
    """Called once a person confirms the document: closes old reminders, opens a new one."""
    doc.confirmed = True
    olds = (
        db.query(Document)
        .filter(
            Document.company_id == doc.company_id,
            Document.doc_type == doc.doc_type,
            Document.truck_id == doc.truck_id,
            Document.id != doc.id,
            Document.superseded.is_(False),
        )
        .all()
    )
    for old in olds:
        old.superseded = True
        for r in db.query(Reminder).filter(Reminder.document_id == old.id, Reminder.acknowledged.is_(False)):
            r.acknowledged = True
    if doc.expiry_date:
        db.add(Reminder(company_id=doc.company_id, document_id=doc.id, due_date=doc.expiry_date))


def find_document(db: Session, company_id: str, doc_type: str | None, truck_id: str | None) -> Document | None:
    q = db.query(Document).filter(Document.company_id == company_id, Document.superseded.is_(False))
    if doc_type:
        q = q.filter(Document.doc_type == doc_type)
    if truck_id:
        q = q.filter((Document.truck_id == truck_id) | (Document.truck_id.is_(None)))
    return q.order_by(Document.created_at.desc()).first()
