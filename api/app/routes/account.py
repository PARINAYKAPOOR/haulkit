from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from ..auth import check_otp, company_user, current_user, issue_otp, make_token, normalize_phone, owner_user
from ..db import get_db
from ..models import Company, Truck, User
from ..serialize import audit, company_out, truck_out, user_out

router = APIRouter()


class PhoneIn(BaseModel):
    phone: str


class VerifyIn(BaseModel):
    phone: str
    code: str = Field(min_length=6, max_length=6)


@router.post("/auth/request-otp")
def request_otp(body: PhoneIn, db: Session = Depends(get_db)):
    issue_otp(db, normalize_phone(body.phone))
    return {"ok": True}


@router.post("/auth/verify")
def verify(body: VerifyIn, db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    if not check_otp(db, phone, body.code):
        raise HTTPException(400, "Wrong or expired code")
    user = db.query(User).filter(User.phone == phone).one_or_none()
    if not user:
        user = User(phone=phone, role="owner")
        db.add(user)
        db.commit()
    return {"token": make_token(user), "user": user_out(user)}


@router.get("/me")
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    company = db.get(Company, user.company_id) if user.company_id else None
    trucks = db.query(Truck).filter(Truck.company_id == user.company_id).order_by(Truck.unit_no).all() if company else []
    return {"user": user_out(user), "company": company_out(company) if company else None,
            "trucks": [truck_out(t) for t in trucks]}


class TruckIn(BaseModel):
    unit_no: str
    plate: str | None = None
    vin: str | None = None
    irp_account: str | None = None


class OnboardIn(BaseModel):
    name: str
    legal_name: str
    language: str = "en"
    nsc_number: str | None = None
    ifta_account: str | None = None
    trucks: list[TruckIn] = Field(min_length=1)
    i_drive: bool = True


@router.post("/onboarding")
def onboarding(body: OnboardIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.company_id:
        raise HTTPException(409, "Already set up")
    c = Company(legal_name=body.legal_name, language=body.language, nsc_number=body.nsc_number,
                ifta_account=body.ifta_account, plan="pro")
    db.add(c)
    db.flush()
    trucks = [Truck(company_id=c.id, **t.model_dump()) for t in body.trucks]
    db.add_all(trucks)
    db.flush()
    user.company_id, user.name, user.language, user.role = c.id, body.name, body.language, "owner"
    if body.i_drive and len(trucks) == 1:
        user.default_truck_id = trucks[0].id
    audit(db, actor=user, action="create", entity=f"company:{c.id}", company_id=c.id, after=company_out(c))
    db.commit()
    return me(user, db)


@router.patch("/me")
def update_me(body: dict, user: User = Depends(current_user), db: Session = Depends(get_db)):
    for k in ("name", "language", "default_truck_id"):
        if k in body:
            setattr(user, k, body[k])
    db.commit()
    return user_out(user)


@router.post("/trucks")
def add_truck(body: TruckIn, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    t = Truck(company_id=user.company_id, **body.model_dump())
    db.add(t)
    db.commit()
    return truck_out(t)


@router.get("/drivers")
def list_drivers(user: User = Depends(owner_user), db: Session = Depends(get_db)):
    return [user_out(u) for u in db.query(User).filter(User.company_id == user.company_id).all()]


class DriverIn(BaseModel):
    phone: str
    name: str
    truck_id: str | None = None
    language: str = "pa"


@router.post("/drivers")
def invite_driver(body: DriverIn, user: User = Depends(owner_user), db: Session = Depends(get_db)):
    phone = normalize_phone(body.phone)
    existing = db.query(User).filter(User.phone == phone).one_or_none()
    if existing and existing.company_id and existing.company_id != user.company_id:
        raise HTTPException(409, "That number belongs to another company")
    d = existing or User(phone=phone)
    d.company_id, d.name, d.role, d.language, d.default_truck_id = user.company_id, body.name, "driver", body.language, body.truck_id
    db.add(d)
    audit(db, actor=user, action="invite_driver", entity=f"user:{phone}", company_id=user.company_id)
    db.commit()
    return user_out(d)


@router.get("/company")
def get_company(user: User = Depends(company_user), db: Session = Depends(get_db)):
    return company_out(db.get(Company, user.company_id))
