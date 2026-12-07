"""Voice notes -> text with Whisper (handles mixed Punjabi/Hindi/English)."""

import logging
from pathlib import Path

from .config import settings
from .llm import AINotConfigured, mock_enabled

log = logging.getLogger("haulkit.transcribe")


def transcribe(path: Path) -> str:
    if mock_enabled():
        return "Paid 380 for tires in Saskatoon"
    if not settings.openai_api_key:
        # Never invent a transcript when real AI is on: the voice note goes to review instead.
        raise AINotConfigured("Voice notes need OPENAI_API_KEY (Whisper) in api/.env")
    from openai import OpenAI

    client = OpenAI(api_key=settings.openai_api_key)
    with path.open("rb") as f:
        result = client.audio.transcriptions.create(model="whisper-1", file=f)
    return result.text
