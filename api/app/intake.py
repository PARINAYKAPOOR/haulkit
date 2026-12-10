"""The single "new item" entry point. Every channel (app upload now, WhatsApp and email later)
calls new_item(), so adding a channel is a thin adapter, not a rebuild."""

import mimetypes
import uuid
from pathlib import Path

from fastapi import HTTPException
from sqlalchemy.orm import Session

from . import storage
from .config import settings
from .jobs import enqueue_message
from .models import Message, Truck, User

ALLOWED = {
    "image/jpeg": "image", "image/png": "image", "image/webp": "image", "image/heic": "image",
    "application/pdf": "doc",
    "audio/webm": "audio", "audio/ogg": "audio", "audio/mpeg": "audio", "audio/mp4": "audio",
    "audio/wav": "audio", "audio/x-m4a": "audio", "audio/aac": "audio",
}


# Fixed extensions: the server's own MIME table (Linux) doesn't know .webm, and Whisper needs the right one.
EXT = {
    "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/heic": ".heic",
    "application/pdf": ".pdf",
    "audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mpeg": ".mp3", "audio/mp4": ".m4a",
    "audio/wav": ".wav", "audio/x-m4a": ".m4a", "audio/aac": ".aac",
}


def _sniff_ok(data: bytes, mime: str) -> bool:
    """Cheap magic-byte check so a renamed file can't pose as an image/PDF."""
    if mime == "image/jpeg":
        return data[:3] == b"\xff\xd8\xff"
    if mime == "image/png":
        return data[:8] == b"\x89PNG\r\n\x1a\n"
    if mime == "image/webp":
        return data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    if mime == "application/pdf":
        return data[:5] == b"%PDF-"
    return True


def new_item(
    db: Session,
    *,
    user: User,
    channel: str = "app",
    text: str | None = None,
    data: bytes | None = None,
    mime: str | None = None,
    truck_id: str | None = None,
    external_id: str | None = None,
) -> Message:
    if not text and not data:
        raise HTTPException(400, "Send a photo, voice note or message")

    if truck_id:
        truck = db.get(Truck, truck_id)
        if not truck or truck.company_id != user.company_id:
            raise HTTPException(400, "Unknown truck")
    truck_id = truck_id or user.default_truck_id
    if not truck_id:
        trucks = db.query(Truck).filter(Truck.company_id == user.company_id).all()
        if len(trucks) == 1:
            truck_id = trucks[0].id

    msg = Message(company_id=user.company_id, user_id=user.id, truck_id=truck_id, channel=channel,
                  wa_message_id=external_id, raw_text=text, type="text")

    if data is not None:
        mime = (mime or "").split(";")[0].strip().lower()
        if mime not in ALLOWED:
            raise HTTPException(415, f"File type {mime or 'unknown'} not supported")
        if len(data) > settings.max_upload_mb * 1024 * 1024:
            raise HTTPException(413, f"File over {settings.max_upload_mb} MB")
        if not _sniff_ok(data, mime):
            raise HTTPException(415, "File contents do not match its type")
        ext = EXT.get(mime) or mimetypes.guess_extension(mime) or ".bin"
        rel = Path(user.company_id) / f"{uuid.uuid4().hex}{ext}"
        storage.put(rel.as_posix(), data, mime)
        msg.type = ALLOWED[mime]
        msg.media_path = rel.as_posix()
        msg.media_mime = mime

    db.add(msg)
    db.commit()
    enqueue_message(msg.id)
    return msg
