"""Bookkeeping agent: turns an extracted receipt into an expense (and a fuel purchase for IFTA)."""

from datetime import date

from sqlalchemy import or_
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Expense, FuelPurchase, Message


def _parse_date(s: str | None) -> date | None:
    try:
        return date.fromisoformat(s) if s else None
    except ValueError:
        return None


def review_reasons(db: Session, msg: Message, r: dict, confidence: float) -> list[str]:
    """Review-queue rules from the plan."""
    reasons = []
    amount = r.get("amount")
    if confidence < settings.auto_confirm_min_confidence:
        reasons.append("low confidence")
    if amount is None:
        reasons.append("amount unreadable")
    elif amount > settings.review_amount_threshold:
        reasons.append(f"amount over ${settings.review_amount_threshold:,.0f}")
    vendor = (r.get("vendor") or "").strip()
    if vendor:
        seen = (
            db.query(Expense.id)
            .filter(Expense.company_id == msg.company_id, Expense.vendor == vendor, or_(Expense.message_id.is_(None), Expense.message_id != msg.id))
            .first()
        )
        if not seen:
            reasons.append("new vendor")
        d = _parse_date(r.get("date"))
        if amount is not None and d:
            dup = (
                db.query(Expense.id)
                .filter(
                    Expense.company_id == msg.company_id,
                    Expense.vendor == vendor,
                    Expense.amount == amount,
                    Expense.date == d,
                    or_(Expense.message_id.is_(None), Expense.message_id != msg.id),
                )
                .first()
            )
            if dup:
                reasons.append("possible duplicate")
    return reasons


def apply(db: Session, msg: Message, data: dict) -> tuple[str, list[str]]:
    r = data["receipt"] or {}
    confidence = float(data.get("confidence") or 0)
    reasons = review_reasons(db, msg, r, confidence)
    # "new vendor" alone is informational for the very first receipts; it only forces review with other signals.
    blocking = [x for x in reasons if x != "new vendor"]

    exp = db.query(Expense).filter(Expense.message_id == msg.id).one_or_none() or Expense(
        company_id=msg.company_id, message_id=msg.id
    )
    exp.truck_id = msg.truck_id
    exp.date = _parse_date(r.get("date"))
    exp.vendor = r.get("vendor")
    exp.category = r.get("category") or "other"
    exp.amount = r.get("amount") or 0
    exp.gst = r.get("gst")
    exp.province = r.get("province")
    exp.payment_method = r.get("payment_method")
    exp.confidence = confidence
    exp.review_reason = ", ".join(reasons) or None
    exp.status = "needs_review" if blocking else "draft"
    db.add(exp)
    db.flush()

    if exp.category == "fuel" and r.get("litres"):
        fp = exp.fuel or FuelPurchase(company_id=msg.company_id, expense_id=exp.id)
        fp.truck_id = msg.truck_id
        fp.date = exp.date
        fp.litres = r["litres"]
        fp.price_per_litre = r.get("price_per_litre")
        fp.jurisdiction = exp.province
        fp.station = exp.vendor
        db.add(fp)

    return ("needs_review" if blocking else "needs_confirm"), reasons
