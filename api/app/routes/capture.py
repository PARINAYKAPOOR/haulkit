"""Driver capture: upload photo / voice / text, poll the result, confirm or fix."""

from datetime import date

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .. import storage
from ..agents import compliance
from ..auth import company_user, read_file_link
from ..config import settings
from ..db import get_db
from ..intake import new_item
from ..jobs import enqueue_message
from ..models import Document, Expense, Message, Trip, Truck, User
from ..serialize import audit, document_out, message_out

router = APIRouter()


@router.post("/uploads")
async def upload(
    file: UploadFile | None = File(None),
    text: str | None = Form(None),
    truck_id: str | None = Form(None),
    user: User = Depends(company_user),
    db: Session = Depends(get_db),
):
    data = await file.read() if file else None
    msg = new_item(db, user=user, channel="app", text=text, data=data,
                   mime=file.content_type if file else None, truck_id=truck_id or None)
    return message_out(msg)


def _own_message(db: Session, user: User, message_id: str) -> Message:
    m = db.get(Message, message_id)
    if not m or m.company_id != user.company_id:
        raise HTTPException(404, "Not found")
    if user.role == "driver" and m.user_id != user.id:
        raise HTTPException(404, "Not found")
    return m


@router.get("/messages")
def list_messages(limit: int = 30, user: User = Depends(company_user), db: Session = Depends(get_db)):
    q = db.query(Message).filter(Message.company_id == user.company_id)
    if user.role == "driver":
        q = q.filter(Message.user_id == user.id)
    return [message_out(m) for m in q.order_by(Message.created_at.desc()).limit(min(limit, 100))]


@router.get("/messages/{message_id}")
def get_message(message_id: str, user: User = Depends(company_user), db: Session = Depends(get_db)):
    m = _own_message(db, user, message_id)
    out = message_out(m)
    if m.kind == "question" and m.result and m.result.get("answer_document_id"):
        doc = db.get(Document, m.result["answer_document_id"])
        out["answer_document"] = document_out(doc) if doc else None
    return out


class ConfirmIn(BaseModel):
    truck_id: str | None = None


@router.post("/messages/{message_id}/confirm")
def confirm(message_id: str, body: ConfirmIn, user: User = Depends(company_user), db: Session = Depends(get_db)):
    m = _own_message(db, user, message_id)
    if body.truck_id:
        t = db.get(Truck, body.truck_id)
        if not t or t.company_id != user.company_id:
            raise HTTPException(400, "Unknown truck")
        m.truck_id = t.id
    if m.status not in ("needs_confirm", "needs_review"):
        raise HTTPException(409, f"Cannot confirm an item that is {m.status}")

    if m.kind == "receipt":
        e = db.query(Expense).filter(Expense.message_id == m.id).one()
        e.truck_id = m.truck_id
        if e.fuel:
            e.fuel.truck_id = m.truck_id
        if e.status == "draft":
            e.status = "confirmed"
    elif m.kind == "trip":
        t = db.query(Trip).filter(Trip.message_id == m.id).one()
        t.truck_id = m.truck_id
        if t.status == "draft":
            t.status = "confirmed"
    elif m.kind == "document":
        d = db.query(Document).filter(Document.message_id == m.id).one()
        d.truck_id = m.truck_id

    # Items flagged for review stay in the queue even after the driver says yes.
    if m.status == "needs_confirm":
        m.status = "confirmed"
    audit(db, actor=user, action="confirm", entity=f"message:{m.id}", company_id=m.company_id)
    db.commit()
    return message_out(m)


class FixIn(BaseModel):
    text: str


@router.post("/messages/{message_id}/fix")
def fix(message_id: str, body: FixIn, user: User = Depends(company_user), db: Session = Depends(get_db)):
    """Driver's correction (typed or transcribed): re-run extraction with it appended."""
    m = _own_message(db, user, message_id)
    original = m.transcript or m.raw_text or ""
    m.raw_text = (original + "\n" if original else "") + f"Driver correction: {body.text}"
    m.transcript = None if m.type != "audio" else m.raw_text
    m.status = "queued"
    db.commit()
    enqueue_message(m.id)
    return message_out(m)


@router.get("/files/{token}")
def get_file(token: str):
    key = read_file_link(token)
    if settings.storage_backend == "s3":
        # Hand the browser a short-lived link straight to the private bucket.
        return RedirectResponse(storage.presigned_url(key), status_code=307, headers={"Cache-Control": "private, max-age=240"})
    try:
        path = storage.local_file(key)
    except storage.StorageError:
        path = None
    if not path:
        raise HTTPException(404, "Not found")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=300"})


@router.get("/vault/find")
def vault_find(doc_type: str, truck_id: str | None = None, user: User = Depends(company_user), db: Session = Depends(get_db)):
    """'Send my cab card' — returns the newest matching document."""
    d = compliance.find_document(db, user.company_id, doc_type, truck_id or user.default_truck_id)
    if not d:
        raise HTTPException(404, "No document of that type yet")
    return document_out(d)


@router.get("/today")
def today_summary(user: User = Depends(company_user), db: Session = Depends(get_db)):
    q = db.query(Message).filter(Message.company_id == user.company_id, Message.created_at >= date.today())
    if user.role == "driver":
        q = q.filter(Message.user_id == user.id)
    return {"uploads_today": q.count()}
