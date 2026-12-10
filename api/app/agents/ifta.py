"""IFTA agent: trips -> km by jurisdiction, and the quarterly draft.

Math (from the plan):
  fleet economy (km/L)     = total km / total litres
  litres used in province  = km in province / fleet economy
  tax owed per province    = litres used x rate - tax paid at the pump there (litres bought x rate)

Rates come from IFTA, Inc.'s official quarterly matrix (see app/ifta_rates.py). Without that
quarter's table we show km and litres only and never a dollar amount.
"""

from calendar import monthrange
from collections import defaultdict
from datetime import date

from sqlalchemy.orm import Session

from .. import ifta_rates
from ..models import FuelPurchase, Message, Trip, TripJurisdictionKm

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
    table = ifta_rates.load(year, q)

    # km and fuel per jurisdiction, keeping dates so a mid-quarter rate change is applied correctly
    km_by: dict[str, list[tuple[date, float]]] = defaultdict(list)
    for t in trips:
        for leg in t.legs:
            km_by[leg.jurisdiction].append((t.date, leg.km))
    bought_by: dict[str, list[tuple[date, float]]] = defaultdict(list)
    for f in fuel:
        bought_by[f.jurisdiction or "??"].append((f.date or start, f.litres or 0))

    total_km = sum(km for v in km_by.values() for _, km in v)
    total_l = sum(l for v in bought_by.values() for _, l in v)
    economy = total_km / total_l if total_l else 0

    rows, missing = [], []
    for j in sorted(set(km_by) | set(bought_by)):
        km = sum(k for _, k in km_by[j])
        used = km / economy if economy else 0
        bought = sum(l for _, l in bought_by[j])
        rate = net = None
        if table and economy:
            known = ifta_rates.rate_at(table, j, end) is not None
            if known:
                owed = sum(k / economy * (ifta_rates.rate_at(table, j, d) + ifta_rates.rate_at(table, j, d, "surcharge"))
                           for d, k in km_by[j])
                paid = sum(l * ifta_rates.rate_at(table, j, d) for d, l in bought_by[j])
                net = round(owed - paid, 2)
                rate = ifta_rates.rate_at(table, j, end)
            else:
                missing.append(j)
        rows.append({
            "jurisdiction": j,
            "km": round(km, 1),
            "litres_used": round(used, 1),
            "litres_bought": round(bought, 1),
            "rate": rate,
            "rate_changed": bool(table and ifta_rates.changes_mid_quarter(table, j)),
            "net_tax": net,
        })

    gaps = []
    if not trips:
        gaps.append("No trips logged this quarter. A return is still due even with no travel.")
    if trips and not fuel:
        gaps.append("Trips logged but no fuel slips: send your fuel receipts.")
    if "??" in bought_by:
        gaps.append("Some fuel slips have no province: fix them so the fuel is credited to the right place.")
    if missing:
        gaps.append(f"No IFTA rate for {', '.join(missing)}: check the jurisdiction code.")
    if economy and not (1.2 <= economy <= 4.5):
        gaps.append(f"Fuel economy {economy:.2f} km/L looks unusual: check for missing slips or trips.")
    eld_trucks = {t.truck_id for t in trips if t.source}
    mixed = {t.truck_id for t in trips if not t.source and t.truck_id in eld_trucks}
    if mixed:
        gaps.append("Some trucks have both ELD mileage and hand-logged trips this quarter: "
                    "check they don't count the same km twice.")
    for t in trips:
        if t.status in ("draft", "needs_review"):
            gaps.append(f"Trip on {t.date} not confirmed yet.")
            break

    if table:
        note = (f"Official IFTA {q}Q{year} diesel rates (CAD per litre, surcharges included), "
                f"downloaded {table['retrieved']}. Rates that changed mid-quarter are applied by date.")
    else:
        note = (f"Preview: IFTA hasn't published the {q}Q{year} tax rates yet, so this shows km and litres only. "
                "Tax amounts appear once the rates are loaded.")
    return {
        "year": year,
        "quarter": q,
        "period": [start.isoformat(), end.isoformat()],
        "due_date": due_date(year, q).isoformat(),
        "total_km": round(total_km, 1),
        "total_litres": round(total_l, 1),
        "km_per_litre": round(economy, 3),
        "rows": rows,
        "rates_loaded": bool(table),
        "net_tax_total": round(sum(r["net_tax"] or 0 for r in rows), 2) if table and economy else None,
        "gaps": gaps,
        "rates_note": note,
    }
