"""One structured-output call that classifies an upload (the router) and extracts its fields.

Uses Claude vision with a strict JSON schema. When no Anthropic credentials are available
(or HAULKIT_MOCK_AI=1) it returns realistic mock output so the app can be demoed offline.
"""

import base64
import json
import logging
import os
from datetime import date

from .config import settings

log = logging.getLogger("haulkit.llm")

CATEGORIES = [
    "fuel", "def", "repairs_maintenance", "tires", "insurance", "licences_permits",
    "tolls_scales", "meals", "lodging", "truck_payment", "phone", "parking", "other",
]
DOC_TYPES = ["cab_card", "insurance", "cvip", "nsc", "licence", "medical", "permit", "other"]
JURISDICTIONS = [
    "AB", "BC", "SK", "MB", "ON", "QC", "NB", "NS", "PE", "NL",
    "WA", "OR", "ID", "MT", "ND", "MN", "WI", "IL", "MI", "OH", "NY", "CA", "NV", "UT", "AZ",
    "WY", "CO", "NM", "TX", "OK", "KS", "NE", "SD", "IA", "MO", "OTHER",
]


def _nullable(schema: dict) -> dict:
    return {"anyOf": [schema, {"type": "null"}]}


S = {"type": "string"}
N = {"type": "number"}
# The API allows at most 16 nullable/union fields per schema. Text fields are plain strings where ""
# means "not readable"; only numbers and the four section objects are nullable (10 in total).
# _normalize() turns "" back into None so the rest of the app sees nulls.
DATE = {"type": "string", "description": "YYYY-MM-DD, or \"\" if not readable"}
JUR = {"type": "string", "enum": JURISDICTIONS + [""]}

SCHEMA = {
    "type": "object",
    "additionalProperties": False,
    "required": ["kind", "confidence", "language", "confirm_text", "truck_hint", "receipt", "trip", "document", "question"],
    "properties": {
        "kind": {"type": "string", "enum": ["receipt", "trip", "document", "question", "unknown"]},
        "confidence": {"type": "number", "description": "0 to 1: how sure you are every extracted field is right"},
        "language": {"type": "string", "enum": ["en", "pa", "hi"]},
        "confirm_text": {"type": "string", "description": "One short line to read back to the driver, in their language"},
        "truck_hint": {"type": "string", "description": "Truck/unit number if mentioned, else \"\""},
        "receipt": _nullable({
            "type": "object",
            "additionalProperties": False,
            "required": ["date", "vendor", "category", "amount", "gst", "province", "payment_method", "litres", "price_per_litre"],
            "properties": {
                "date": DATE,
                "vendor": S,
                "category": {"type": "string", "enum": CATEGORIES},
                "amount": _nullable({"type": "number", "description": "Total paid, CAD"}),
                "gst": _nullable(N),
                "province": JUR,
                "payment_method": S,
                "litres": _nullable(N),
                "price_per_litre": _nullable(N),
            },
        }),
        "trip": _nullable({
            "type": "object",
            "additionalProperties": False,
            "required": ["date", "odo_start", "odo_end", "route_text", "legs"],
            "properties": {
                "date": DATE,
                "odo_start": _nullable(N),
                "odo_end": _nullable(N),
                "route_text": S,
                "legs": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "additionalProperties": False,
                        "required": ["jurisdiction", "km"],
                        "properties": {"jurisdiction": {"type": "string", "enum": JURISDICTIONS}, "km": N},
                    },
                },
            },
        }),
        "document": _nullable({
            "type": "object",
            "additionalProperties": False,
            "required": ["doc_type", "title", "issue_date", "expiry_date", "unit_no"],
            "properties": {
                "doc_type": {"type": "string", "enum": DOC_TYPES},
                "title": S,
                "issue_date": DATE,
                "expiry_date": DATE,
                "unit_no": S,
            },
        }),
        "question": _nullable({
            "type": "object",
            "additionalProperties": False,
            "required": ["intent", "doc_type"],
            "properties": {
                "intent": {"type": "string", "enum": ["send_document", "other"]},
                "doc_type": {"type": "string", "enum": DOC_TYPES + [""]},
            },
        }),
    },
}


def _normalize(v):
    """Empty strings from the schema mean "not readable": turn them into None."""
    if isinstance(v, dict):
        return {k: _normalize(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_normalize(x) for x in v]
    return None if v == "" else v


SYSTEM = f"""You are the intake router for Haulkit, a back office for small Alberta trucking companies.
A driver sent a photo, a PDF, or a message (possibly a transcribed Punjabi/Hindi/English voice note).
Decide what it is and extract the fields.

kind:
- receipt: any purchase (fuel slip, DEF, repair invoice, tires, meals, scale ticket...). Fuel slips: fill litres and price_per_litre.
- trip: a trip or odometer report ("Edmonton to Regina and back, 1,560 km", odometer photo). Split km into jurisdiction legs using
  the usual highway route; if the driver gives a total, the legs must add up to it.
- document: a compliance document (IRP cab card, insurance pink card, CVIP inspection, NSC profile, driver licence, medical, permit). Read the expiry date.
- question: the driver asks for something, e.g. "send my cab card" -> intent send_document.
- unknown: none of the above.

Rules: amounts are CAD totals. Dates are YYYY-MM-DD; today is {{today}}. Province is where the purchase happened.
Never guess a value you cannot read: use null for numbers, "" for text, and lower confidence. Fill only the object for the chosen kind; the others are null.
confirm_text is a short read-back in the driver's language, e.g. "Fuel, $412.60, Husky Lloydminster. Correct?"
Categories: {", ".join(CATEGORIES)}."""


def _mock(text: str | None, has_media: bool) -> dict:
    t = (text or "").lower()
    base = {"truck_hint": None, "receipt": None, "trip": None, "document": None, "question": None, "language": "en"}
    if ("send" in t or "show" in t) and ("cab card" in t or "insurance" in t):
        return {**base, "kind": "question", "confidence": 0.95, "confirm_text": "Here is your document.",
                "question": {"intent": "send_document", "doc_type": "cab_card" if "cab" in t else "insurance"}}
    if " km" in t or ("to " in t and "and back" in t):
        return {**base, "kind": "trip", "confidence": 0.8, "confirm_text": "Trip Edmonton → Regina and back, 1,560 km. Correct?",
                "trip": {"date": date.today().isoformat(), "odo_start": None, "odo_end": None,
                         "route_text": text, "legs": [{"jurisdiction": "AB", "km": 560}, {"jurisdiction": "SK", "km": 1000}]}}
    if "tire" in t or "380" in t:
        return {**base, "kind": "receipt", "confidence": 0.9, "confirm_text": "Tires, $380.00, Saskatoon. Correct?",
                "receipt": {"date": date.today().isoformat(), "vendor": "Tire shop (voice note)", "category": "tires", "amount": 380.0,
                            "gst": 18.10, "province": "SK", "payment_method": None, "litres": None, "price_per_litre": None}}
    return {**base, "kind": "receipt", "confidence": 0.92, "confirm_text": "Fuel, $412.60, Husky Lloydminster. Correct?",
            "receipt": {"date": date.today().isoformat(), "vendor": "Husky Lloydminster", "category": "fuel", "amount": 412.60,
                        "gst": 19.65, "province": "AB", "payment_method": "Fleet card", "litres": 248.6, "price_per_litre": 1.659}}


class AINotConfigured(RuntimeError):
    pass


def mock_enabled() -> bool:
    return settings.mock_ai or os.getenv("HAULKIT_MOCK_AI") == "1"


def classify_and_extract(*, text: str | None, media: bytes | None, mime: str | None, language_hint: str = "en") -> dict:
    # Never fall back to canned answers when real AI is switched on: fake data would be saved as real.
    if mock_enabled():
        return _mock(text, media is not None)

    import anthropic

    try:
        client = anthropic.Anthropic()
    except Exception as e:
        raise AINotConfigured("No Anthropic credentials: run `ant auth login` or set ANTHROPIC_API_KEY") from e

    content: list[dict] = []
    if media is not None and mime:
        b64 = base64.standard_b64encode(media).decode()
        if mime == "application/pdf":
            content.append({"type": "document", "source": {"type": "base64", "media_type": mime, "data": b64}})
        else:
            content.append({"type": "image", "source": {"type": "base64", "media_type": mime, "data": b64}})
    content.append({"type": "text", "text": f"Driver's preferred language: {language_hint}.\nMessage: {text or '(photo only)'}"})

    try:
        resp = client.beta.messages.create(
            model=settings.anthropic_model,
            max_tokens=16000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": SCHEMA}},
            system=SYSTEM.replace("{today}", date.today().isoformat()),
            messages=[{"role": "user", "content": content}],
        )
    except anthropic.AuthenticationError as e:
        raise AINotConfigured("Anthropic rejected the credentials (sign in again or replace the key)") from e
    except TypeError as e:  # SDK found no credential at request time
        raise AINotConfigured("No Anthropic credentials: run `ant auth login` or set ANTHROPIC_API_KEY") from e

    if resp.stop_reason == "refusal":
        raise RuntimeError("Model declined this item; sent to review")
    if resp.stop_reason == "max_tokens":
        raise RuntimeError("Extraction was cut off")
    raw = next(b.text for b in resp.content if b.type == "text")
    return _normalize(json.loads(raw))
