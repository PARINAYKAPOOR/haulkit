import hmac
import logging
import re
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import OtpCode, User
from .notify import login_code_email, send_email, send_sms, sms_enabled

bearer = HTTPBearer(auto_error=False)
log = logging.getLogger("haulkit.auth")


def normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        digits = "1" + digits  # Canada / US default
    if len(digits) < 11 or len(digits) > 15:
        raise HTTPException(400, "Enter a valid phone number")
    return "+" + digits


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def normalize_email(raw: str) -> str:
    email = (raw or "").strip().lower()
    if len(email) > 254 or not EMAIL_RE.match(email):
        raise HTTPException(400, "Enter a valid email address")
    return email


def normalize_contact(email: str | None, phone: str | None) -> tuple[str, str]:
    """Returns ("email" | "phone", normalized value)."""
    if email:
        return "email", normalize_email(email)
    if phone:
        return "phone", normalize_phone(phone)
    raise HTTPException(400, "Enter your email address")


def issue_otp(db: Session, kind: str, target: str) -> None:
    if kind == "phone" and settings.is_prod and not sms_enabled():
        raise HTTPException(400, "Text sign-in is coming soon. Use your email address for now.")
    recent = (
        db.query(OtpCode)
        .filter(OtpCode.target == target, OtpCode.created_at >= datetime.utcnow() - timedelta(hours=1))
        .count()
    )
    if recent >= settings.otp_max_per_hour:
        raise HTTPException(429, "Too many codes requested. Wait a while and try again.")
    # A new code replaces any older one still waiting.
    db.query(OtpCode).filter(OtpCode.target == target, OtpCode.used.is_(False)).update({OtpCode.used: True})
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(OtpCode(target=target, code=code, expires_at=datetime.utcnow() + timedelta(minutes=10)))
    db.commit()
    try:
        if kind == "email":
            send_email(target, *login_code_email(code))
        else:
            send_sms(target, f"Your Haulkit code is {code}. It expires in 10 minutes.")
    except Exception:  # noqa: BLE001
        log.exception("login code %s failed", kind)
        what = "email" if kind == "email" else "text"
        raise HTTPException(502, f"We could not send the {what}. Check it and try again.")
    if not settings.is_prod:
        print(f"[dev] code for {target}: {code}  (000000 also works in dev)")


def check_otp(db: Session, target: str, code: str) -> bool:
    if not settings.is_prod and settings.dev_otp_bypass and code == "000000":
        return True
    row = (
        db.query(OtpCode)
        .filter(OtpCode.target == target, OtpCode.used.is_(False), OtpCode.expires_at > datetime.utcnow())
        .order_by(OtpCode.id.desc())
        .first()
    )
    if not row:
        return False
    if not hmac.compare_digest(row.code, code):
        row.attempts = (row.attempts or 0) + 1
        if row.attempts >= settings.otp_max_attempts:
            row.used = True  # too many guesses: this code is dead, ask for a new one
        db.commit()
        return False
    row.used = True
    db.commit()
    return True


def make_token(user: User) -> str:
    payload = {
        "sub": user.id,
        "exp": datetime.now(timezone.utc) + timedelta(days=settings.jwt_ttl_days),
        "typ": "session",
    }
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def sign_file_link(path: str, minutes: int = 10) -> str:
    """Short-lived signed link for a private file (receipts, licences)."""
    payload = {"p": path, "exp": datetime.now(timezone.utc) + timedelta(minutes=minutes), "typ": "file"}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def read_file_link(token: str) -> str:
    try:
        data = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(403, "Link expired")
    if data.get("typ") != "file":
        raise HTTPException(403, "Bad link")
    return data["p"]


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)
) -> User:
    if not creds:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not signed in")
    try:
        data = jwt.decode(creds.credentials, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    if data.get("typ") != "session":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bad token")
    user = db.get(User, data["sub"])
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return user


def company_user(user: User = Depends(current_user)) -> User:
    if not user.company_id:
        raise HTTPException(409, "Finish setup first")
    return user


def owner_user(user: User = Depends(company_user)) -> User:
    if user.role != "owner":
        raise HTTPException(403, "Owner only")
    return user


def staff_user(user: User = Depends(current_user)) -> User:
    if user.role != "reviewer":
        raise HTTPException(403, "Staff only")
    return user
