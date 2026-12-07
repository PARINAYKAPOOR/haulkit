"""SMS (Twilio) with a console fallback for local dev. Web push comes later (needs VAPID keys)."""

import logging

from .config import settings

log = logging.getLogger("haulkit.notify")


def send_sms(to: str, body: str) -> bool:
    if not (settings.twilio_account_sid and settings.twilio_auth_token and settings.twilio_from_number):
        log.info("[sms:console] to=%s body=%s", to, body)
        print(f"[sms] -> {to}: {body}")
        return False
    from twilio.rest import Client

    Client(settings.twilio_account_sid, settings.twilio_auth_token).messages.create(
        to=to, from_=settings.twilio_from_number, body=body
    )
    return True
