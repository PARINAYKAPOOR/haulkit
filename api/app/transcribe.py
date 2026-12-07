"""Voice notes -> text with Whisper (handles mixed Punjabi/Hindi/English)."""

import logging
from .config import settings
from .llm import AINotConfigured, mock_enabled

log = logging.getLogger("haulkit.transcribe")


def transcribe(data: bytes, filename: str) -> str:
    if mock_enabled():
        return "Paid 380 for tires in Saskatoon"
    if not settings.openai_api_key:
        # Never invent a transcript when real AI is on: the voice note goes to review instead.
        raise AINotConfigured("Voice notes need OPENAI_API_KEY (Whisper) in api/.env")
    from openai import OpenAI

    client = OpenAI(api_key=settings.openai_api_key)
    name = filename.rsplit("/", 1)[-1] or "voice.webm"
    result = client.audio.transcriptions.create(model="whisper-1", file=(name, data))
    return result.text
