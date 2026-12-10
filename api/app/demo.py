"""Build a realistic demo company for pitches: 4 trucks, 4 drivers, ~10 weeks of receipts with photos,
trips for IFTA, and documents with upcoming renewals. Safe to run against the live database: it only
touches the one company it creates.

    python -m app.demo parinay@ualberta.ca "Parinay Kapoor"            # create
    python -m app.demo parinay@ualberta.ca "Parinay Kapoor" --replace  # wipe that company and rebuild

Drivers sign in with plus-addresses of the owner's email (name+gurpreet@...), so their codes land in
the owner's own inbox.
"""

import io
import random
import sys
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from PIL import Image, ImageDraw, ImageFilter, ImageFont

from . import storage
from .db import SessionLocal
from .models import (AuditLog, Company, Document, Expense, FuelPurchase, IftaQuarter, Message, OtpCode, Reminder,
                     Trip, TripJurisdictionKm, Truck, User)

rng = random.Random(42)
EDMONTON = ZoneInfo("America/Edmonton")
TODAY = datetime.now(ZoneInfo("America/Edmonton")).date()
START = (date(TODAY.year, TODAY.month, 1) - timedelta(days=40)).replace(day=1)  # first of the month before last

TRUCKS = [  # unit, plate, vin, driver name, language, email tag, route
    ("101", "CTR-4101", "1XKYD49X5NJ410101", "Gurpreet Singh", "pa", "gurpreet",
     [("Edmonton to Vancouver and back", [("AB", 740), ("BC", 1580)])]),
    ("102", "CTR-4102", "3AKJHHDR7NSN41022", "Harjit Dhillon", "pa", "harjit",
     [("Calgary to Winnipeg and back", [("AB", 580), ("SK", 1160), ("MB", 920)])]),
    ("103", "CTR-4103", "1FUJHHDR2NLN41033", "Rajesh Kumar", "hi", "rajesh",
     [("Edmonton to Saskatoon and back", [("AB", 500), ("SK", 560)]),
      ("Edmonton to Regina and back", [("AB", 520), ("SK", 1080)])]),
    ("104", "CTR-4104", "4V4NC9EH3PN410444", "Mike Thompson", "en", "mike",
     [("Calgary to Kamloops and back", [("AB", 280), ("BC", 960)]),
      ("Edmonton to Calgary and back", [("AB", 600)])]),
]

FUEL = {
    "AB": ["Flying J Edmonton", "Petro-Pass Nisku", "Husky Red Deer", "Esso Cardlock Leduc", "Co-op Cardlock Calgary"],
    "SK": ["Petro-Pass Regina", "Husky Swift Current", "Co-op Cardlock Saskatoon"],
    "BC": ["Petro-Canada Kamloops", "Husky Hope", "Chevron Golden"],
    "MB": ["Petro-Pass Winnipeg", "Flying J Brandon"],
}
PRICE = {"AB": 1.62, "SK": 1.71, "BC": 1.94, "MB": 1.69}
CITY = {"AB": ["Edmonton", "Nisku", "Red Deer", "Calgary"], "SK": ["Regina", "Saskatoon", "Swift Current"],
        "BC": ["Kamloops", "Golden", "Hope"], "MB": ["Winnipeg", "Brandon"]}
GST_PROV = {"AB", "SK", "BC", "MB"}  # 5% GST everywhere on this map

# ---------- pictures ----------

def _font(size: int):
    for p in ("/System/Library/Fonts/Menlo.ttc", "/System/Library/Fonts/Courier.ttc",
              "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"):
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


F_BIG, F, F_SMALL = _font(30), _font(22), _font(18)


def _photo(lines: list[tuple[str, object]], paper=(250, 248, 240)) -> bytes:
    """A paper slip with text on it, photographed slightly crooked on a dark table."""
    w = 560
    h = 70 + sum(46 if f is F_BIG else 32 for _, f in lines) + 40
    slip = Image.new("RGB", (w, h), paper)
    d = ImageDraw.Draw(slip)
    y = 40
    for text, f in lines:
        if text == "---":
            d.line((30, y + 12, w - 30, y + 12), fill=(150, 150, 150), width=2)
        else:
            tw = d.textlength(text, font=f)
            x = (w - tw) / 2 if f is F_BIG else 34
            d.text((x, y), text, font=f, fill=(35, 35, 40))
        y += 46 if f is F_BIG else 32
    slip = slip.rotate(rng.uniform(-3.5, 3.5), expand=True, fillcolor=(40, 42, 46), resample=Image.BICUBIC)
    bg = Image.new("RGB", (slip.width + 120, slip.height + 120), (40, 42, 46))
    bg.paste(slip, (60, 60))
    bg = bg.filter(ImageFilter.GaussianBlur(0.6))
    out = io.BytesIO()
    bg.save(out, "JPEG", quality=72)
    return out.getvalue()


def receipt_photo(vendor, city, prov, d: date, items, amount, gst, litres=None, price=None, card="VISA ****4417"):
    L = [(vendor.upper(), F_BIG), (f"{city}, {prov}", F_SMALL), (f"GST# 8{rng.randint(10000000, 99999999)} RT0001", F_SMALL),
         ("---", F), (f"{d:%Y-%m-%d}   {rng.randint(6, 22):02d}:{rng.randint(0, 59):02d}", F)]
    if litres:
        L += [(f"PUMP {rng.randint(1, 12):02d}  DIESEL", F), (f"{litres:.3f} L @ {price:.3f}/L", F)]
    sub = round(amount - gst, 2)
    total = sum(v for _, v in items) or 0
    vals = [round(v * sub / total, 2) for _, v in items] if total else [sub]
    if vals:
        vals[-1] = round(sub - sum(vals[:-1]), 2)  # make the lines add up to the subtotal
    for (name, _), val in zip(items or [("PURCHASE", 0)], vals):
        L.append((f"{name[:24]:<24}{val:>10.2f}", F))
    L += [("---", F), (f"{'GST 5%':<24}{gst:>10.2f}", F), (f"{'TOTAL':<24}{amount:>10.2f}", F),
          (card, F_SMALL), ("APPROVED  THANK YOU", F_SMALL)]
    return _photo(L)


def document_photo(title, lines):
    L = [(title.upper(), F_BIG), ("---", F)] + [(x, F) for x in lines]
    return _photo(L, paper=(244, 246, 252))


def _put(company_id: str, data: bytes, ext="jpg", mime="image/jpeg") -> str:
    key = f"{company_id}/demo-{rng.getrandbits(64):016x}.{ext}"
    storage.put(key, data, mime)
    return key

# ---------- data ----------

def _wipe(db, company_id: str):
    users = [u.id for u in db.query(User).filter(User.company_id == company_id)]
    db.query(Reminder).filter(Reminder.company_id == company_id).delete()
    db.query(Document).filter(Document.company_id == company_id).delete()
    db.query(FuelPurchase).filter(FuelPurchase.company_id == company_id).delete()
    db.query(Expense).filter(Expense.company_id == company_id).delete()
    trips = [t.id for t in db.query(Trip.id).filter(Trip.company_id == company_id)]
    if trips:
        db.query(TripJurisdictionKm).filter(TripJurisdictionKm.trip_id.in_(trips)).delete(synchronize_session=False)
    db.query(Trip).filter(Trip.company_id == company_id).delete()
    db.query(Message).filter(Message.company_id == company_id).delete()
    db.query(IftaQuarter).filter(IftaQuarter.company_id == company_id).delete()
    db.query(AuditLog).filter(AuditLog.company_id == company_id).delete()
    db.query(User).filter(User.id.in_(users)).update({User.default_truck_id: None}, synchronize_session=False)
    db.flush()
    db.query(User).filter(User.id.in_(users)).delete(synchronize_session=False)
    db.query(Truck).filter(Truck.company_id == company_id).delete()
    db.query(Company).filter(Company.id == company_id).delete()
    db.flush()


def _status(d: date) -> str:
    age = (TODAY - d).days
    return "approved" if age > 3 else "confirmed"


def run(email: str, owner_name: str, replace: bool = False):
    email = email.strip().lower()
    local, domain = email.split("@")
    db = SessionLocal()
    try:
        existing = db.query(User).filter(User.email == email).one_or_none()
        if existing:
            if not replace:
                raise SystemExit(f"{email} already has an account. Re-run with --replace to rebuild its company.")
            if existing.role != "owner" or not existing.company_id:
                raise SystemExit(f"{email} is a {existing.role}, not a company owner; not touching it.")
            _wipe(db, existing.company_id)
        driver_emails = [f"{local}+{t[5]}@{domain}" for t in TRUCKS]
        clash = db.query(User).filter(User.email.in_(driver_emails)).all()
        if clash:
            raise SystemExit(f"Driver emails already in use: {[u.email for u in clash]}")

        c = Company(legal_name="Kapoor Freight Lines Ltd.", nsc_number="AB264-1188", ifta_account="AB-IFTA-0457712",
                    language="en", plan="fleet")
        db.add(c)
        db.flush()
        owner = User(company_id=c.id, email=email, name=owner_name, role="owner", language="en")
        db.add(owner)
        trucks, drivers = [], []
        for unit, plate, vin, dname, lang, tag, _ in TRUCKS:
            t = Truck(company_id=c.id, unit_no=unit, plate=plate, vin=vin, irp_account="IRP-AB-88213")
            db.add(t)
            db.flush()
            u = User(company_id=c.id, email=f"{local}+{tag}@{domain}", name=dname, role="driver", language=lang,
                     default_truck_id=t.id)
            db.add(u)
            trucks.append(t)
            drivers.append(u)
        db.flush()
        owner.default_truck_id = trucks[0].id

        n_exp = 0

        def add_receipt(t, u, d, vendor, prov, category, amount, items, litres=None, price=None, via="image",
                        said=None, draft=False):
            nonlocal n_exp
            d = min(d, TODAY)  # a trip's last-day costs never land in the future
            amount = round(amount, 2)
            gst = round(amount * 5 / 105, 2) if prov in GST_PROV else None
            city = rng.choice(CITY.get(prov, ["Edmonton"]))
            receipt = {"vendor": vendor, "date": d.isoformat(), "category": category, "amount": amount, "gst": gst,
                       "province": prov, "litres": litres, "price_per_litre": price, "payment_method": "card"}
            what = {"fuel": "fuel", "meals": "food", "lodging": "a motel", "repairs_maintenance": "repairs",
                    "tires": "tires", "def": "DEF", "tolls_scales": "the scale", "parking": "parking"}.get(category, category)
            confirm = f"${amount:,.2f} for {what} at {vendor} on {d:%b %d}. Right?"
            # Sent between 7 am and 9 pm Alberta time; the database keeps UTC.
            local = datetime.combine(d, datetime.min.time()) + timedelta(hours=rng.randint(7, 20), minutes=rng.randint(0, 59))
            created = local.replace(tzinfo=EDMONTON).astimezone(timezone.utc).replace(tzinfo=None)
            if created > datetime.utcnow():
                created = datetime.utcnow() - timedelta(minutes=rng.randint(5, 90))
            m = Message(company_id=c.id, user_id=u.id, truck_id=t.id, channel="app", type=via, kind="receipt",
                        status="needs_confirm" if draft else "confirmed", created_at=created,
                        result={"kind": "receipt", "confidence": 0.96, "receipt": receipt, "confirm_text": confirm,
                                "review_reasons": []})
            if via == "image":
                m.media_path = _put(c.id, receipt_photo(vendor, city, prov, d, items, amount, gst or 0, litres, price))
                m.media_mime = "image/jpeg"
            elif via == "audio":
                m.transcript = said
            else:
                m.raw_text = said
            db.add(m)
            db.flush()
            e = Expense(company_id=c.id, truck_id=t.id, message_id=m.id, date=d, vendor=vendor, category=category,
                        amount=amount, gst=gst, province=prov, payment_method="card", confidence=0.96,
                        status="draft" if draft else _status(d), created_at=created)
            db.add(e)
            db.flush()
            if litres:
                db.add(FuelPurchase(company_id=c.id, truck_id=t.id, expense_id=e.id, date=d, litres=litres,
                                    price_per_litre=price, jurisdiction=prov, station=vendor))
            n_exp += 1
            return e

        def fuel(t, u, d, prov, km, **kw):
            litres = round(km * rng.uniform(0.36, 0.42) + rng.uniform(-15, 15), 1)
            price = round(PRICE[prov] + rng.uniform(-0.06, 0.06), 3)
            amt = litres * price
            add_receipt(t, u, d, rng.choice(FUEL[prov]), prov, "fuel", amt, [("DIESEL", amt / 1.05)], litres, price, **kw)

        # Trips, fuel and road costs, truck by truck
        n_trips = 0
        for (unit, *_rest), t, u in zip(TRUCKS, trucks, drivers):
            routes = _rest[-1]
            d = START + timedelta(days=rng.randint(0, 2))
            while d <= TODAY - timedelta(days=1):
                route, legs = rng.choice(routes)
                days = max(1, round(sum(k for _, k in legs) / 900))
                tr = Trip(company_id=c.id, truck_id=t.id, date=d, route_text=route, status="confirmed",
                          odo_start=None, odo_end=None,
                          legs=[TripJurisdictionKm(jurisdiction=j, km=round(k + rng.uniform(-20, 20))) for j, k in legs])
                db.add(tr)
                n_trips += 1
                for i, (j, k) in enumerate(legs):
                    fd = min(d + timedelta(days=min(i, days - 1)), TODAY)
                    fuel(t, u, fd, j, k)
                if rng.random() < 0.8:
                    add_receipt(t, u, d + timedelta(days=days - 1), rng.choice(["Tim Hortons", "Husky House Restaurant", "A&W", "Smitty's"]),
                                legs[-1][0], "meals", rng.uniform(14, 38), [("MEAL", 0)])
                if days >= 2 and rng.random() < 0.6:
                    add_receipt(t, u, d + timedelta(days=1), rng.choice(["Super 8", "Days Inn", "Travelodge"]),
                                legs[-1][0], "lodging", rng.uniform(119, 159), [("ROOM 1 NIGHT", 0)])
                if rng.random() < 0.35:
                    add_receipt(t, u, d, rng.choice(["Nisku DEF Supply", "Flying J Edmonton"]), "AB", "def",
                                rng.uniform(55, 95), [("DEF 2.5 GAL", 0)])
                if rng.random() < 0.25:
                    add_receipt(t, u, d, "Leduc Scale", "AB", "tolls_scales", rng.choice([15.75, 18.0, 21.0]), [("CAT SCALE", 0)])
                d += timedelta(days=days + rng.randint(1, 3))

        # Shop work, tires and a few voice / typed entries
        shop = [
            (0, 40, "Kal Tire Nisku", "AB", "tires", 2380.50, [("TIRE 11R22.5 x4", 2140), ("MOUNT & BAL", 127.14)]),
            (1, 33, "Western Star Calgary", "AB", "repairs_maintenance", 1146.88, [("PM SERVICE A", 690), ("OIL 15W40", 402.27)]),
            (2, 21, "Strathcona Truck Repair", "AB", "repairs_maintenance", 644.70, [("BRAKE ADJUST", 614)]),
            (3, 12, "Fountain Tire Calgary", "AB", "tires", 1240.00, [("STEER TIRE x2", 1180.95)]),
            (0, 6, "Nisku Truck Wash", "AB", "repairs_maintenance", 95.00, [("WASH + TRAILER", 90.48)]),
            (1, 3, "Regina Fleet Parts", "SK", "repairs_maintenance", 340.08, [("AIR FILTER", 165), ("WIPERS", 158.89)]),
        ]
        for i, ago, vendor, prov, cat, amt, items in shop:
            add_receipt(trucks[i], drivers[i], TODAY - timedelta(days=ago), vendor, prov, cat, amt, items)
        voice = [
            (0, 2, "Husky Hope", "BC", "fuel", 702.40, "Husky Hope ch 702 da diesel paya, 362 litre"),
            (2, 1, "Leduc Truck Parking", "AB", "parking", 52.50, "Leduc parking 52 dollar 50, monthly pass"),
            (3, 0, "Petro-Pass Nisku", "AB", "fuel", 611.20, "Fuelled up at Petro-Pass Nisku, 611 dollars 20, 372 litres"),
        ]
        for i, ago, vendor, prov, cat, amt, said in voice:
            lit = 362 if "362" in said else (372 if "372" in said else None)
            add_receipt(trucks[i], drivers[i], TODAY - timedelta(days=ago), vendor, prov, cat, amt, [], lit,
                        round(amt / lit, 3) if lit else None, via="audio", said=said, draft=ago == 0)
        add_receipt(trucks[1], drivers[1], TODAY - timedelta(days=4), "Tim Hortons", "SK", "meals", 21.35, [], via="text",
                    said="tims 21.35 regina")
        add_receipt(trucks[2], drivers[2], TODAY, "Co-op Cardlock Saskatoon", "SK", "fuel", 588.90,
                    [("DIESEL", 560.86)], 344.0, 1.712, draft=True)

        # Fixed monthly costs, entered by the office (no photo)
        m0 = date(START.year, START.month, 1)
        months = []
        while m0 <= TODAY:
            months.append(m0)
            m0 = (m0.replace(day=28) + timedelta(days=4)).replace(day=1)
        for m in months:
            for t in trucks:
                for day, vendor, cat, amt in [(1, "Paccar Financial", "truck_payment", 3180.00),
                                              (5, "Intact Insurance", "insurance", 1125.00),
                                              (15, "Telus Mobility", "phone", 85.00)]:
                    d = m.replace(day=day)
                    if d > TODAY:
                        continue
                    db.add(Expense(company_id=c.id, truck_id=t.id, date=d, vendor=vendor, category=cat, amount=amt,
                                   gst=round(amt * 5 / 105, 2) if cat != "insurance" else None, province="AB",
                                   payment_method="pre-authorized debit", confidence=1.0, status=_status(d)))
                    n_exp += 1
            d = m.replace(day=3)
            if d <= TODAY:
                db.add(Expense(company_id=c.id, truck_id=trucks[months.index(m) % len(trucks)].id, date=d, vendor="Alberta Transportation", category="licences_permits",
                               amount=145.00, province="AB", payment_method="card", confidence=1.0, status=_status(d)))
                n_exp += 1

        # Papers and renewals
        def doc(t, u, dtype, title, lines, days, issued_days_ago=300):
            exp = TODAY + timedelta(days=days) if days is not None else None
            key = _put(c.id, document_photo(title, lines + ([f"EXPIRES  {exp:%Y-%m-%d}"] if exp else [])))
            dd = Document(company_id=c.id, truck_id=t.id if t else None, user_id=u.id if u else None, doc_type=dtype,
                          title=title, file_path=key, file_mime="image/jpeg",
                          issue_date=TODAY - timedelta(days=issued_days_ago), expiry_date=exp, confirmed=True)
            db.add(dd)
            db.flush()
            if exp:
                # Thresholds already past count as sent, so loading the demo doesn't fire a burst of emails.
                db.add(Reminder(company_id=c.id, document_id=dd.id, due_date=exp, sent_60=days <= 60,
                                sent_30=days <= 30, sent_7=days <= 7, last_daily_sent=TODAY if days <= 7 else None))

        doc(None, None, "nsc", "NSC carrier profile", ["Kapoor Freight Lines Ltd.", "NSC AB264-1188", "Safety rating: Satisfactory"], None)
        renew = {"101": (19, 142, 210), "102": (44, 142, 12), "103": (205, 142, 88), "104": (73, 142, 27)}
        for (unit, plate, vin, dname, *_), t, u in zip(TRUCKS, trucks, drivers):
            ins, cab, cvip = renew[unit]
            doc(t, None, "insurance", f"Commercial auto insurance - Unit {unit}", ["Intact Insurance", f"Unit {unit}  {plate}", "Liability $2,000,000"], ins)
            doc(t, None, "cab_card", f"IRP cab card - Unit {unit}", [f"Plate {plate}", f"VIN {vin}", "AB SK BC MB"], cab)
            doc(t, None, "cvip", f"CVIP inspection - Unit {unit}", [f"Unit {unit}  {plate}", "Result: PASS"], cvip)
            doc(None, u, "licence", f"Class 1 licence - {dname}", [dname, "Class 1  Alberta"], rng.randint(400, 1400))
            doc(None, u, "medical", f"Driver medical - {dname}", [dname, "Fit for duty"], rng.choice([35, 160, 290, 520]))

        db.commit()
        print(f"Demo company ready: {c.legal_name}")
        print(f"  owner   {email}")
        for u in drivers:
            print(f"  driver  {u.email}  ({u.name})")
        print(f"  {len(trucks)} trucks, {n_trips} trips, {n_exp} expenses")
    except BaseException:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if len(args) < 2:
        raise SystemExit(__doc__)
    run(args[0], args[1], replace="--replace" in sys.argv)
