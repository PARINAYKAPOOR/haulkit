"""IFTA agent: trips -> km by jurisdiction, and the quarterly draft.

Math (from the plan):
  fleet economy (km/L)     = total km / total litres
  litres used in province  = km in province / fleet economy
  tax owed per province    = litres used x rate - tax paid at the pump there (litres bought x rate)

RATES below are SAMPLE placeholders in CAD per litre. Load the official IFTA quarterly
tax-rate table every quarter before relying on any number.
"""

from calendar import monthrange
from collections import defaultdict
from datetime import date

from sqlalchemy.orm import Session

from ..models import FuelPurchase, Message, Trip, TripJurisdictionKm

SAMPLE_RATES_CAD_PER_L: dict[str, float] = {
    "AB": 0.13, "BC": 0.2603, "SK": 0.15, "MB": 0.14, "ON": 0.143, "QC": 0.202,
    "MT": 0.1934, "ND": 0.1513, "WA": 0.3878, "ID": 0.2047, "MN": 0.2045,
}


def quarter_range(year: int, q: int) -> tuple[date, date]:
    start_month = 3 * (q - 1) + 1
    end_month = start_month + 2
    return date(year, start_month, 1), date(year, end_month, monthrange(year, end_month)[1])


def due_date(year: int, q: int) -> date:
    """Last day of the month after the quarter."""
    _, end = quarter_range(year, q)
    m, y = (end.month + 1, end.year) if end.month < 12 else (1, end.year + 1)
    return date(y, m, monthrange(y, m)[1])


def apply_trip(db: Session, msg: Message, data: dict) -> tuple[str, list[str]]:
    t = data["trip"] or {}
    trip = db.query(Trip).filter(Trip.message_id == msg.id).one_or_none() or Trip(
        company_id=msg.company_id, message_id=msg.id
    )
    try:
        trip.date = date.fromisoformat(t["date"]) if t.get("date") else date.today()
    except ValueError:
        trip.date = date.today()
    trip.truck_id = msg.truck_id
    trip.odo_start = t.get("odo_start")
    trip.odo_end = t.get("odo_end")
    trip.route_text = t.get("route_text") or msg.transcript or msg.raw_text
    trip.legs = [TripJurisdictionKm(jurisdiction=l["jurisdiction"], km=l["km"]) for l in t.get("legs") or []]
    trip.status = "draft"
    db.add(trip)
    reasons = []
    if not trip.legs:
        reasons.append("no km by province")
    if trip.odo_start and trip.odo_end and trip.legs:
        odo_km = trip.odo_end - trip.odo_start
        leg_km = sum(l.km for l in trip.legs)
        if abs(odo_km - leg_km) > max(25, 0.05 * odo_km):
            reasons.append("odometer and route km differ")
    return ("needs_review" if reasons else "needs_confirm"), reasons


def build_draft(db: Session, company_id: str, year: int, q: int) -> dict:
    start, end = quarter_range(year, q)
    trips = (
        db.query(Trip)
        .filter(Trip.company_id == company_id, Trip.date >= start, Trip.date <= end, Trip.status != "rejected")
        .all()
    )
    fuel = (
        db.query(FuelPurchase)
        .filter(FuelPurchase.company_id == company_id, FuelPurchase.date >= start, FuelPurchase.date <= end)
        .all()
    )

    km_by = defaultdict(float)
    for t in trips:
        for leg in t.legs:
            km_by[leg.jurisdiction] += leg.km
    litres_bought = defaultdict(float)
    for f in fuel:
        litres_bought[f.jurisdiction or "??"] += f.litres or 0

    total_km = sum(km_by.values())
    total_l = sum(litres_bought.values())
    economy = total_km / total_l if total_l else 0

    rows = []
    for j in sorted(set(km_by) | set(litres_bought)):
        rate = SAMPLE_RATES_CAD_PER_L.get(j)
        used = km_by[j] / economy if economy else 0
        owed = None if rate is None else round(used * rate - litres_bought[j] * rate, 2)
        rows.append({
            "jurisdiction": j,
            "km": round(km_by[j], 1),
            "litres_used": round(used, 1),
            "litres_bought": round(litres_bought[j], 1),
            "rate": rate,
            "net_tax": owed,
        })

    gaps = []
    if not trips:
        gaps.append("No trips logged this quarter. A return is still due even with no travel.")
    if trips and not fuel:
        gaps.append("Trips logged but no fuel slips: send your fuel receipts.")
    if any(r["rate"] is None for r in rows):
        gaps.append("Missing tax rate for some jurisdictions: load the quarterly IFTA rate table.")
    if economy and not (1.2 <= economy <= 4.5):
        gaps.append(f"Fuel economy {economy:.2f} km/L looks unusual: check for missing slips or trips.")
    for t in trips:
        if t.status in ("draft", "needs_review"):
            gaps.append(f"Trip on {t.date} not confirmed yet.")
            break

    return {
        "year": year,
        "quarter": q,
        "period": [start.isoformat(), end.isoformat()],
        "due_date": due_date(year, q).isoformat(),
        "total_km": round(total_km, 1),
        "total_litres": round(total_l, 1),
        "km_per_litre": round(economy, 3),
        "rows": rows,
        "net_tax_total": round(sum(r["net_tax"] or 0 for r in rows), 2),
        "gaps": gaps,
        "rates_note": "Sample rates. Load the official IFTA quarterly rate table before filing.",
    }
