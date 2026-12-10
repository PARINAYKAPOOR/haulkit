from .auth import sign_file_link
from .models import AuditLog, Company, Document, Expense, Message, Reminder, Trip, Truck, User


def iso(d):
    return d.isoformat() if d else None


def file_url(path: str | None) -> str | None:
    return f"/files/{sign_file_link(path)}" if path else None


def user_out(u: User) -> dict:
    return {"id": u.id, "phone": u.phone, "email": u.email, "name": u.name, "role": u.role, "language": u.language,
            "company_id": u.company_id, "default_truck_id": u.default_truck_id}


def company_out(c: Company) -> dict:
    return {"id": c.id, "legal_name": c.legal_name, "nsc_number": c.nsc_number, "ifta_account": c.ifta_account,
            "base_jurisdiction": c.base_jurisdiction, "plan": c.plan, "language": c.language}


def truck_out(t: Truck) -> dict:
    return {"id": t.id, "unit_no": t.unit_no, "vin": t.vin, "plate": t.plate, "irp_account": t.irp_account,
            "fuel_type": t.fuel_type}


def message_out(m: Message) -> dict:
    return {"id": m.id, "type": m.type, "kind": m.kind, "status": m.status, "truck_id": m.truck_id,
            "raw_text": m.raw_text, "transcript": m.transcript, "result": m.result, "error": m.error and m.error[:300],
            "media_url": file_url(m.media_path), "media_mime": m.media_mime, "created_at": iso(m.created_at),
            "user_id": m.user_id, "company_id": m.company_id}


def expense_out(e: Expense) -> dict:
    return {"id": e.id, "truck_id": e.truck_id, "message_id": e.message_id, "date": iso(e.date), "vendor": e.vendor,
            "category": e.category, "amount": e.amount, "gst": e.gst, "province": e.province,
            "payment_method": e.payment_method, "confidence": e.confidence, "status": e.status,
            "review_reason": e.review_reason, "litres": e.fuel.litres if e.fuel else None,
            # The photo the driver snapped, so the owner can see the receipt itself
            "media_url": file_url(e.message.media_path) if e.message else None,
            "media_mime": e.message.media_mime if e.message else None,
            "source": e.message.type if e.message else "manual",
            "created_at": iso(e.created_at)}


def trip_out(t: Trip) -> dict:
    return {"id": t.id, "truck_id": t.truck_id, "date": iso(t.date), "odo_start": t.odo_start, "odo_end": t.odo_end,
            "route_text": t.route_text, "status": t.status, "source": t.source,
            "legs": [{"jurisdiction": l.jurisdiction, "km": l.km} for l in t.legs],
            "total_km": round(sum(l.km for l in t.legs), 1)}


def document_out(d: Document) -> dict:
    return {"id": d.id, "truck_id": d.truck_id, "doc_type": d.doc_type, "title": d.title,
            "issue_date": iso(d.issue_date), "expiry_date": iso(d.expiry_date), "confirmed": d.confirmed,
            "superseded": d.superseded, "file_url": file_url(d.file_path), "file_mime": d.file_mime,
            "created_at": iso(d.created_at)}


def reminder_out(r: Reminder) -> dict:
    return {"id": r.id, "document_id": r.document_id, "due_date": iso(r.due_date), "acknowledged": r.acknowledged,
            "doc_type": r.document.doc_type, "truck_id": r.document.truck_id, "title": r.document.title}


def audit(db, *, actor: User | None, action: str, entity: str, company_id: str | None, before=None, after=None):
    db.add(AuditLog(actor=actor.id if actor else None, action=action, entity=entity, company_id=company_id,
                    before=before, after=after))
