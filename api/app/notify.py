"""Outgoing messages: email (any SMTP server, e.g. Gmail with an app password) and SMS (Twilio).

Locally, anything not configured prints to the console instead of sending.
"""

import logging
import smtplib
import ssl
from email.message import EmailMessage
from email.utils import formataddr, make_msgid

from .config import settings

log = logging.getLogger("haulkit.notify")


def sms_enabled() -> bool:
    return bool(settings.twilio_account_sid and settings.twilio_auth_token and settings.twilio_from_number)


def email_enabled() -> bool:
    return bool(settings.smtp_host and settings.smtp_user and settings.smtp_password)


def send_sms(to: str, body: str) -> bool:
    if not sms_enabled():
        log.info("[sms:console] to=%s", to)
        print(f"[sms] -> {to}: {body}")
        return False
    from twilio.rest import Client

    Client(settings.twilio_account_sid, settings.twilio_auth_token).messages.create(
        to=to, from_=settings.twilio_from_number, body=body
    )
    return True


def send_email(to: str, subject: str, text: str, html: str | None = None) -> bool:
    if not email_enabled():
        log.info("[email:console] to=%s subject=%s", to, subject)
        print(f"[email] -> {to}: {subject}\n{text}")
        return False
    msg = EmailMessage()
    msg["From"] = formataddr((settings.email_from_name, settings.email_from or settings.smtp_user))
    msg["To"] = to
    msg["Subject"] = subject
    msg["Message-ID"] = make_msgid(domain=(settings.email_from or settings.smtp_user).split("@")[-1])
    msg.set_content(text)
    if html:
        msg.add_alternative(html, subtype="html")
    ctx = ssl.create_default_context()
    if settings.smtp_port == 465:
        with smtplib.SMTP_SSL(settings.smtp_host, 465, context=ctx, timeout=20) as s:
            s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    else:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as s:
            s.starttls(context=ctx)
            s.login(settings.smtp_user, settings.smtp_password)
            s.send_message(msg)
    return True


def notify_user(user, subject: str, text: str) -> bool:
    """Reach a person the way they signed up: email first (until SMS is on), else text."""
    if user.email and (email_enabled() or not sms_enabled() or not user.phone):
        return send_email(user.email, subject, text)
    if user.phone:
        return send_sms(user.phone, text)
    return False


def login_code_email(code: str) -> tuple[str, str, str]:
    subject = f"Your Haulkit code: {code}"
    text = (f"Your Haulkit sign-in code is {code}\n\nIt works for 10 minutes. "
            "If you didn't try to sign in, you can ignore this email.\n\nHaulkit")
    html = f"""<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:440px;margin:0 auto;padding:28px;color:#0F1115">
<p style="font-size:15px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#1947df;margin:0">Haulkit</p>
<h1 style="font-size:24px;margin:14px 0 6px">Your sign-in code</h1>
<p style="font-size:15px;color:#555;margin:0 0 20px">Type this code in the Haulkit app. It works for 10 minutes.</p>
<p style="font-size:38px;font-weight:800;letter-spacing:10px;background:#F3F4F6;border-radius:14px;padding:18px;text-align:center;margin:0">{code}</p>
<p style="font-size:13px;color:#888;margin-top:22px">If you didn't try to sign in, you can ignore this email.</p>
</div>"""
    return subject, text, html
