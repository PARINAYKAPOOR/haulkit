"""Owner dashboard: expenses, P&L, accountant CSV, trips, IFTA, documents, reminders."""

import csv
import io
from collections import defaultdict
import datetime as dt
from datetime import date, datetime, timedelta

import json

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, selectinload

from .. import eld_import
from ..agents import ifta
from ..auth import company_user, owner_user
from ..db import get_db
from ..models import Document, Expense, FuelPurchase, IftaQuarter, Message, Reminder, Trip, TripJurisdictionKm, Truck, User
from ..serialize import audit, document_out, expense_out, reminder_out, trip_out

router = APIRouter()


def _month_range(month: str | None) -> tuple[date, date]:
    d = date.fromisoformat((month or date.today().strftime("%Y-%m")) + "-01")
    nxt = (d.replace(day=28) + timedelta(days=4)).replace(day=1)
    return d, nxt - timedelta(days=1)


# ---------- dashboard ----------

@router.get("/dashboard")
def dashboard(user: User = Depends(owner_user), db: Session = Depends(get_db)):
    start, end = _month_range(None)
    trucks = db.query(Truck).filter(Truck.company_id == user.company_id).order_by(Truck.unit_no).all()
    exps = (
        db.query(Expense)
        .filter(Expense.company_id == user.company_id, Expense.date >= start, Expense.date <= end, Expense.status != "rejected")
        .all()
    )
    by_truck = defaultdict(float)
    by_cat = defaultdict(float)
    for e in exps:
        by_truck[e.truck_id or "unassigned"] += e.amount
        by_cat[e.category] += e.amount

    today = date.today()
    q = (today.month - 1) // 3 + 1
    upcoming = (
        db.query(Reminder)
        .filter(Reminder.company_id == user.company_id, Reminder.acknowledged.is_(False),
                Reminder.due_date <= today + timedelta(days=60))
        .order_by(Reminder.due_date)
        .all()
    )
    # Owners no longer approve: this counts what is with our reviewer (drafts are still with the driver).
    pending = db.query(Expense).filter(
        Expense.company_id == user.company_id, Expense.status.in_(["confirmed", "needs_review"])
    ).count()
    return {
        "month": start.strftime("%Y-%m"),
        "spend_month": round(sum(by_truck.values()), 2),
        "by_truck": [{"truck_id": t.id, "unit_no": t.unit_no, "spend": round(by_truck.get(t.id, 0), 2)} for t in trucks]
        + ([{"truck_id": None, "unit_no": "Unassigned", "spend": round(by_truck["unassigned"], 2)}] if by_truck.get("unassigned") else []),
        "by_category": sorted([{"category": k, "amount": round(v, 2)} for k, v in by_cat.items()], key=lambda x: -x["amount"]),
        "pending_approvals": pending,
        "ifta": {"year": today.year, "quarter": q, "due_date": ifta.due_date(today.year, q).isoformat()},
        "renewals": [reminder_out(r) for r in upcoming],
    }


# ---------- expenses ----------

@router.get("/expenses")
def list_expenses(month: str | None = None, truck_id: str | None = None, status: str | None = None,
                  user: User = Depends(owner_user), db: Session = Depends(get_db)):
    # Receipts our reviewer threw out (duplicates, not a receipt) quietly drop off the owner's list.
    q = db.query(Expense).filter(Expense.company_id == user.company_id, Expense.status != "rejected")
    if month:
        s, e = _month_range(month)
        q = q.filter(Expense.date >= s, Expense.date <= e)
    if truck_id:
        q = q.filter(Expense.truck_id == truck_id)
    if status:
        q = q.filter(Expense.status == status)
    q = q.options(selectinload(Expense.message), selectinload(Expense.fuel))
    return [expense_out(e) for e in q.order_by(Expense.date.desc().nullslast(), Expense.created_at.desc()).limit(500)]


class ExpensePatch(BaseModel):
    truck_id: str | None = None
    date: dt.date | None = None
    vendor: str | None = None
    category: str | None = None
    amount: float | None = None
    gst: float | None = None
    province: str | None = None
    litres: float | None = None


def _own_expense(db, user, expense_id) -> Expense:
    e = db.get(Expense, expense_id)
    if not e or e.company_id != user.company_id:
        raise HTTPException(404, "Not found")
    return e


@router.patch("/expenses/{expense_id}")
def edit_expense(expense_id: str, body: ExpensePatch, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    e = _own_expense(db, user, expense_id)
    if e.status == "rejected":
        raise HTTPException(404, "Not found")
    if e.status == "approved":
        e.status = "confirmed"  # an owner's change goes back to our reviewer, quietly
    before = expense_out(e)
    fields = body.model_dump(exclude_unset=True)
    litres = fields.pop("litres", None)
    for k, v in fields.items():
        setattr(e, k, v)
    if e.category == "fuel" and litres:
        fp = e.fuel or FuelPurchase(company_id=e.company_id, expense_id=e.id)
        fp.litres, fp.truck_id, fp.date, fp.jurisdiction, fp.station = litres, e.truck_id, e.date, e.province, e.vendor
        db.add(fp)
    elif e.fuel:
        e.fuel.truck_id, e.fuel.date, e.fuel.jurisdiction = e.truck_id, e.date, e.province
    audit(db, actor=user, action="edit", entity=f"expense:{e.id}", company_id=e.company_id, before=before, after=expense_out(e))
    db.commit()
    return expense_out(e)


@router.get("/reports/pnl")
def pnl(month: str | None = None, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    """Expense side of monthly P&L by truck and category. Revenue arrives with the loads agent."""
    s, e = _month_range(month)
    rows = (
        db.query(Expense)
        .filter(Expense.company_id == user.company_id, Expense.date >= s, Expense.date <= e, Expense.status != "rejected")
        .all()
    )
    trucks = {t.id: t.unit_no for t in db.query(Truck).filter(Truck.company_id == user.company_id)}
    table = defaultdict(lambda: defaultdict(float))
    for x in rows:
        table[trucks.get(x.truck_id, "Unassigned")][x.category] += x.amount
    return {
        "month": s.strftime("%Y-%m"),
        "revenue": None,
        "expenses_total": round(sum(x.amount for x in rows), 2),
        "gst_paid": round(sum(x.gst or 0 for x in rows), 2),
        "by_truck": {k: {c: round(v, 2) for c, v in cats.items()} for k, cats in table.items()},
    }


@router.get("/reports/accountant.csv")
def accountant_csv(month: str | None = None, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    s, e = _month_range(month)
    trucks = {t.id: t.unit_no for t in db.query(Truck).filter(Truck.company_id == user.company_id)}
    rows = (
        db.query(Expense)
        .filter(Expense.company_id == user.company_id, Expense.date >= s, Expense.date <= e, Expense.status != "rejected")
        .order_by(Expense.date)
        .all()
    )
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["date", "truck", "vendor", "category", "amount", "gst", "province", "litres", "payment_method", "status"])
    for x in rows:
        w.writerow([x.date, trucks.get(x.truck_id, ""), x.vendor, x.category, f"{x.amount:.2f}",
                    f"{x.gst:.2f}" if x.gst is not None else "", x.province, x.fuel.litres if x.fuel else "",
                    x.payment_method or "", x.status])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="haulkit-{s:%Y-%m}.csv"'})


# ---------- trips & IFTA ----------

@router.get("/trips")
def list_trips(user: User = Depends(company_user), db: Session = Depends(get_db)):
    q = db.query(Trip).filter(Trip.company_id == user.company_id)
    if user.role == "driver":
        q = q.join(Message, Message.id == Trip.message_id).filter(Message.user_id == user.id)
    return [trip_out(t) for t in q.order_by(Trip.date.desc()).limit(200)]


class Leg(BaseModel):
    jurisdiction: str
    km: float


class TripIn(BaseModel):
    truck_id: str | None = None
    date: dt.date
    odo_start: float | None = None
    odo_end: float | None = None
    route_text: str | None = None
    legs: list[Leg]


@router.post("/trips")
def add_trip(body: TripIn, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    t = Trip(company_id=user.company_id, truck_id=body.truck_id, date=body.date, odo_start=body.odo_start,
             odo_end=body.odo_end, route_text=body.route_text, status="confirmed",
             legs=[TripJurisdictionKm(jurisdiction=l.jurisdiction.upper(), km=l.km) for l in body.legs])
    db.add(t)
    db.commit()
    return trip_out(t)


@router.post("/trips/import")
async def import_trips(
    file: UploadFile = File(...),
    mapping: str | None = Form(None),
    fallback_date: dt.date | None = Form(None),
    commit: bool = Form(False),
    user: User = Depends(owner_user),
    db: Session = Depends(get_db),
):
    """Preview (commit=false) or save (commit=true) an ELD IFTA mileage report."""
    data = await file.read(5_000_001)
    if len(data) > 5_000_000:
        raise HTTPException(413, "That file is over 5 MB. Export one quarter at a time.")
    trucks = {t.unit_no: t.id for t in db.query(Truck).filter(Truck.company_id == user.company_id)}
    try:
        m = json.loads(mapping) if mapping else None
        preview = eld_import.parse(data, m, trucks, fallback_date)
    except (eld_import.ImportError_, json.JSONDecodeError, TypeError) as e:
        raise HTTPException(400, str(e) or "Couldn't read that file")
    source = f"eld:{preview['file_hash']}"
    already = db.query(Trip.id).filter(Trip.company_id == user.company_id, Trip.source == source).first()
    preview["already_imported"] = bool(already)
    if not commit:
        return preview
    if already:
        raise HTTPException(409, "This file was already imported. Undo the earlier import first if you want to redo it.")
    name = (file.filename or "ELD report")[:80]
    for t in preview["trips"]:
        db.add(Trip(company_id=user.company_id, truck_id=t["truck_id"], date=date.fromisoformat(t["date"]),
                    route_text=f"ELD mileage ({name})" + (f", unit {t['unit']}" if t["unit"] and not t["truck_id"] else ""),
                    status="confirmed", source=source,
                    legs=[TripJurisdictionKm(jurisdiction=l["jurisdiction"], km=l["km"]) for l in t["legs"]]))
    audit(db, actor=user, action="eld_import", entity=source, company_id=user.company_id,
          after={"file": name, "trips": len(preview["trips"]), "km": preview["total_km"]})
    db.commit()
    return {**preview, "imported": len(preview["trips"]), "source": source}


@router.delete("/trips/import/{source}")
def undo_import(source: str, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    trips = db.query(Trip).filter(Trip.company_id == user.company_id, Trip.source == source).all()
    if not trips or not source.startswith("eld:"):
        raise HTTPException(404, "Import not found")
    for t in trips:
        db.delete(t)
    audit(db, actor=user, action="eld_import_undo", entity=source, company_id=user.company_id)
    db.commit()
    return {"removed": len(trips)}


@router.get("/ifta/{year}/{quarter}")
def ifta_quarter(year: int, quarter: int, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    if quarter not in (1, 2, 3, 4):
        raise HTTPException(400, "Quarter is 1-4")
    draft = ifta.build_draft(db, user.company_id, year, quarter)
    row = db.query(IftaQuarter).filter_by(company_id=user.company_id, year=year, quarter=quarter).one_or_none()
    draft["status"] = row.status if row else "draft"
    draft["filed_at"] = row.filed_at.isoformat() if row and row.filed_at else None
    return draft


@router.post("/ifta/{year}/{quarter}/request-review")
def ifta_request_review(year: int, quarter: int, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    row = db.query(IftaQuarter).filter_by(company_id=user.company_id, year=year, quarter=quarter).one_or_none()
    if not row:
        row = IftaQuarter(company_id=user.company_id, year=year, quarter=quarter)
        db.add(row)
    row.status = "in_review"
    row.totals_json = ifta.build_draft(db, user.company_id, year, quarter)
    db.commit()
    return {"status": row.status}


@router.post("/ifta/{year}/{quarter}/{action}")
def ifta_action(year: int, quarter: int, action: str, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    """Owner approves the reviewed draft, then marks it filed after filing in TRACS."""
    if action not in ("approve", "filed"):
        raise HTTPException(404)
    row = db.query(IftaQuarter).filter_by(company_id=user.company_id, year=year, quarter=quarter).one_or_none()
    if not row:
        row = IftaQuarter(company_id=user.company_id, year=year, quarter=quarter)
        db.add(row)
    if action == "approve" and row.status != "reviewed":
        raise HTTPException(409, "A reviewer has to check this draft before you approve it")
    if action == "filed" and row.status != "approved":
        raise HTTPException(409, "Approve the draft first")
    row.totals_json = ifta.build_draft(db, user.company_id, year, quarter)
    row.status = "approved" if action == "approve" else "filed"
    if action == "filed":
        row.filed_at = datetime.utcnow()
    audit(db, actor=user, action=f"ifta_{action}", entity=f"ifta:{year}Q{quarter}", company_id=user.company_id)
    db.commit()
    return ifta_quarter(year, quarter, user, db)


@router.get("/ifta/{year}/{quarter}/csv")
def ifta_csv(year: int, quarter: int, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    d = ifta.build_draft(db, user.company_id, year, quarter)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["jurisdiction", "km", "litres_used", "litres_bought", "rate_cad_per_l", "net_tax_cad"])
    for r in d["rows"]:
        w.writerow([r["jurisdiction"], r["km"], r["litres_used"], r["litres_bought"], r["rate"], r["net_tax"]])
    w.writerow([])
    w.writerow(["total_km", d["total_km"], "total_litres", d["total_litres"], "km_per_litre", d["km_per_litre"]])
    w.writerow(["note", d["rates_note"]])
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f'attachment; filename="ifta-{year}-Q{quarter}.csv"'})


# ---------- documents & reminders ----------

@router.get("/documents")
def list_documents(include_old: bool = False, user: User = Depends(company_user), db: Session = Depends(get_db)):
    q = db.query(Document).filter(Document.company_id == user.company_id)
    if not include_old:
        q = q.filter(Document.superseded.is_(False))
    if user.role == "driver":
        q = q.filter((Document.truck_id == user.default_truck_id) | (Document.truck_id.is_(None)) | (Document.user_id == user.id))
    return [document_out(d) for d in q.order_by(Document.doc_type, Document.created_at.desc())]


@router.get("/reminders")
def list_reminders(user: User = Depends(owner_user), db: Session = Depends(get_db)):
    rs = (
        db.query(Reminder)
        .filter(Reminder.company_id == user.company_id, Reminder.acknowledged.is_(False))
        .order_by(Reminder.due_date)
        .all()
    )
    return [reminder_out(r) for r in rs]


@router.post("/reminders/{reminder_id}/renewed")
def mark_renewed(reminder_id: str, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    r = db.get(Reminder, reminder_id)
    if not r or r.company_id != user.company_id:
        raise HTTPException(404)
    r.acknowledged = True
    db.commit()
    return reminder_out(r)
