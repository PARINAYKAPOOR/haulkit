"""Staff review queue across all customers: low confidence, >$1,000, duplicates, documents, IFTA drafts."""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..agents import compliance
from ..auth import staff_user
from ..db import get_db
from ..models import Company, Document, Expense, FuelPurchase, IftaQuarter, Message, Trip, TripJurisdictionKm, User
from ..serialize import audit, document_out, expense_out, message_out, trip_out

router = APIRouter(prefix="/review")


@router.get("")
def queue(user: User = Depends(staff_user), db: Session = Depends(get_db)):
    names = {c.id: c.legal_name for c in db.query(Company)}
    items = []
    for m in db.query(Message).filter(Message.status == "needs_review").order_by(Message.created_at).limit(200):
        out = message_out(m)
        out["company_name"] = names.get(m.company_id)
        if m.kind == "receipt":
            e = db.query(Expense).filter(Expense.message_id == m.id).one_or_none()
            out["expense"] = expense_out(e) if e else None
        elif m.kind == "trip":
            t = db.query(Trip).filter(Trip.message_id == m.id).one_or_none()
            out["trip"] = trip_out(t) if t else None
        elif m.kind == "document":
            d = db.query(Document).filter(Document.message_id == m.id).one_or_none()
            out["document"] = document_out(d) if d else None
        items.append(out)
    # Receipts the driver already said Yes to: a quick final check, then approve (in bulk if they look right).
    ready = []
    for e in (db.query(Expense).filter(Expense.status == "confirmed")
              .order_by(Expense.company_id, Expense.date).limit(500)):
        out = expense_out(e)
        out["company_name"] = names.get(e.company_id)
        ready.append(out)
    ifta_rows = db.query(IftaQuarter).filter(IftaQuarter.status == "in_review").all()
    return {
        "items": items,
        "ready": ready,
        "ifta": [{"id": q.id, "company_id": q.company_id, "company_name": names.get(q.company_id), "year": q.year,
                  "quarter": q.quarter, "totals": q.totals_json} for q in ifta_rows],
    }


class ResolveIn(BaseModel):
    action: str  # approve / reject
    fields: dict = {}


def _d(v):
    return date.fromisoformat(v) if v else None


@router.post("/{message_id}")
def resolve(message_id: str, body: ResolveIn, user: User = Depends(staff_user), db: Session = Depends(get_db)):
    m = db.get(Message, message_id)
    if not m:
        raise HTTPException(404)
    f = body.fields
    # AI could not read it (no key, unclear audio): the reviewer listened/looked and typed it in as a receipt.
    if m.kind not in ("receipt", "trip", "document") and body.action == "approve" and f.get("amount") not in (None, ""):
        m.kind = "receipt"
        if not f.get("date"):
            f["date"] = (m.created_at.date() if m.created_at else date.today()).isoformat()  # day the driver sent it
        db.add(Expense(company_id=m.company_id, truck_id=m.truck_id, message_id=m.id, amount=float(f["amount"]),
                       date=_d(f["date"]), category=f.get("category") or "other", status="needs_review"))
        db.flush()
    if m.kind == "receipt":
        e = db.query(Expense).filter(Expense.message_id == m.id).one()
        before = expense_out(e)
        if body.action == "approve":
            for k in ("vendor", "category", "amount", "gst", "province"):
                if k in f:
                    setattr(e, k, f[k])
            if f.get("date"):  # date is required; a cleared field keeps what was there
                e.date = _d(f["date"])
            if e.category == "fuel" and f.get("litres"):
                fp = e.fuel or FuelPurchase(company_id=e.company_id, expense_id=e.id)
                fp.litres = float(f["litres"])
                db.add(fp)
            if e.fuel:
                e.fuel.date, e.fuel.jurisdiction, e.fuel.truck_id, e.fuel.station = e.date, e.province, e.truck_id, e.vendor
            e.status, e.reviewed_by = "approved", user.id
        else:
            e.status = "rejected"
            if e.fuel:
                db.delete(e.fuel)
        audit(db, actor=user, action=f"review_{body.action}", entity=f"expense:{e.id}", company_id=e.company_id,
              before=before, after=expense_out(e))
    elif m.kind == "trip":
        t = db.query(Trip).filter(Trip.message_id == m.id).one()
        if body.action == "approve":
            if "legs" in f:
                t.legs = [TripJurisdictionKm(jurisdiction=l["jurisdiction"], km=float(l["km"])) for l in f["legs"]]
            t.status = "confirmed"
        else:
            t.status = "rejected"
    elif m.kind == "document":
        d = db.query(Document).filter(Document.message_id == m.id).one()
        if body.action == "approve":
            for k in ("doc_type", "title"):
                if k in f:
                    setattr(d, k, f[k])
            if "expiry_date" in f:
                d.expiry_date = _d(f["expiry_date"])
            if "issue_date" in f:
                d.issue_date = _d(f["issue_date"])
            compliance.activate(db, d)
        else:
            d.superseded = True
    m.status = "confirmed" if body.action == "approve" else "rejected"
    audit(db, actor=user, action=f"review_{body.action}", entity=f"message:{m.id}", company_id=m.company_id)
    db.commit()
    return message_out(m)


class BulkIn(BaseModel):
    ids: list[str]


@router.post("/expenses/approve")
def approve_expenses(body: BulkIn, user: User = Depends(staff_user), db: Session = Depends(get_db)):
    """Approve driver-confirmed receipts. Flagged ones must go through the full check above."""
    done = 0
    for e in db.query(Expense).filter(Expense.id.in_(body.ids), Expense.status == "confirmed"):
        e.status, e.reviewed_by = "approved", user.id
        audit(db, actor=user, action="review_approve", entity=f"expense:{e.id}", company_id=e.company_id)
        done += 1
    db.commit()
    return {"approved": done}


@router.post("/expenses/{expense_id}/reject")
def reject_expense(expense_id: str, user: User = Depends(staff_user), db: Session = Depends(get_db)):
    e = db.get(Expense, expense_id)
    if not e:
        raise HTTPException(404)
    e.status = "rejected"
    if e.fuel:
        db.delete(e.fuel)
    audit(db, actor=user, action="review_reject", entity=f"expense:{e.id}", company_id=e.company_id)
    db.commit()
    return expense_out(e)


@router.post("/ifta/{quarter_id}")
def review_ifta(quarter_id: str, user: User = Depends(staff_user), db: Session = Depends(get_db)):
    q = db.get(IftaQuarter, quarter_id)
    if not q:
        raise HTTPException(404)
    q.status = "reviewed"
    audit(db, actor=user, action="ifta_reviewed", entity=f"ifta:{q.year}Q{q.quarter}", company_id=q.company_id)
    db.commit()
    return {"status": q.status}
