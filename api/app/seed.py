"""Seed a demo company (2 trucks, owner + driver), a reviewer, and a second company to test isolation.

    python -m app.seed

Logins (dev OTP 000000 works for all):
  owner    +1 780 555 0101   Sandhu Transport Ltd.
  driver   +1 780 555 0102   (Truck 2)
  reviewer +1 780 555 0199
  other co +1 403 555 0201   Calgary Haul Inc. (must never see Sandhu data)
"""

from datetime import date, timedelta

from .config import settings
from .db import Base, SessionLocal, engine
from .models import Company, Document, Expense, FuelPurchase, Reminder, Trip, TripJurisdictionKm, Truck, User


def run():
    if settings.is_prod:
        raise SystemExit("Refusing to seed demo data in production (it wipes every table).")
    Base.metadata.drop_all(engine)
    with engine.begin() as c:
        c.exec_driver_sql("DROP TABLE IF EXISTS alembic_version")
    Base.metadata.create_all(engine)
    # The tables now match the latest models: record that, so migrations start from here.
    from alembic import command

    from .migrate import _config

    command.stamp(_config(), "head")
    db = SessionLocal()
    today = date.today()

    c = Company(legal_name="Sandhu Transport Ltd.", nsc_number="AB123-4567", ifta_account="AB-IFTA-000123", language="pa")
    db.add(c)
    db.flush()
    t1 = Truck(company_id=c.id, unit_no="1", plate="BX4-1201", vin="1XKYD49X1NJ000001", irp_account="IRP-55501")
    t2 = Truck(company_id=c.id, unit_no="2", plate="BX4-1202", vin="1XKYD49X1NJ000002", irp_account="IRP-55501")
    db.add_all([t1, t2])
    db.flush()
    db.add_all([
        User(company_id=c.id, phone="+17805550101", name="Harpreet Sandhu", role="owner", language="pa", default_truck_id=t1.id),
        User(company_id=c.id, phone="+17805550102", name="Gurpreet Singh", role="driver", language="pa", default_truck_id=t2.id),
        User(phone="+17805550199", name="Reviewer", role="reviewer", language="en"),
    ])

    rows = [
        (t1, 2, "Husky Lloydminster", "fuel", 412.60, 19.65, "AB", 248.6),
        (t1, 5, "Petro-Pass Regina", "fuel", 655.10, 31.20, "SK", 401.3),
        (t2, 3, "Flying J Edmonton", "fuel", 702.45, 33.45, "AB", 421.0),
        (t2, 6, "Kal Tire Nisku", "tires", 1840.00, 87.62, "AB", None),
        (t1, 7, "Tim Hortons", "meals", 18.45, 0.88, "SK", None),
        (t2, 9, "Weigh scale Leduc", "tolls_scales", 22.00, 1.05, "AB", None),
        (t1, 10, "Truck wash Nisku", "repairs_maintenance", 85.00, 4.05, "AB", None),
    ]
    for truck, ago, vendor, cat, amt, gst, prov, litres in rows:
        d = today - timedelta(days=ago)
        e = Expense(company_id=c.id, truck_id=truck.id, date=d, vendor=vendor, category=cat, amount=amt, gst=gst,
                    province=prov, confidence=0.95, status="confirmed" if ago > 4 else "draft")
        db.add(e)
        db.flush()
        if litres:
            db.add(FuelPurchase(company_id=c.id, truck_id=truck.id, expense_id=e.id, date=d, litres=litres,
                                price_per_litre=round(amt / litres, 3), jurisdiction=prov, station=vendor))

    for truck, ago, route, legs in [
        (t1, 5, "Edmonton to Regina and back", [("AB", 560), ("SK", 1000)]),
        (t2, 3, "Edmonton to Calgary and back", [("AB", 600)]),
    ]:
        db.add(Trip(company_id=c.id, truck_id=truck.id, date=today - timedelta(days=ago), route_text=route, status="confirmed",
                    legs=[TripJurisdictionKm(jurisdiction=j, km=k) for j, k in legs]))

    for truck, dtype, title, days in [
        (t1, "insurance", "Commercial auto insurance", 28),
        (t1, "cab_card", "IRP cab card 2026", 120),
        (t2, "cvip", "CVIP inspection", 6),
        (None, "nsc", "NSC carrier profile", None),
        (t2, "cab_card", "IRP cab card 2026", 120),
    ]:
        doc = Document(company_id=c.id, truck_id=truck.id if truck else None, doc_type=dtype, title=title,
                       expiry_date=today + timedelta(days=days) if days else None, confirmed=True)
        db.add(doc)
        db.flush()
        if doc.expiry_date:
            db.add(Reminder(company_id=c.id, document_id=doc.id, due_date=doc.expiry_date))

    other = Company(legal_name="Calgary Haul Inc.", language="en")
    db.add(other)
    db.flush()
    ot = Truck(company_id=other.id, unit_no="7")
    db.add(ot)
    db.flush()
    db.add(User(company_id=other.id, phone="+14035550201", name="Other Owner", role="owner", default_truck_id=ot.id))
    db.add(Expense(company_id=other.id, truck_id=ot.id, date=today, vendor="SECRET vendor", category="fuel", amount=999, status="confirmed"))

    db.commit()
    db.close()
    print("Seeded demo data. See app/seed.py docstring for logins.")


if __name__ == "__main__":
    run()
