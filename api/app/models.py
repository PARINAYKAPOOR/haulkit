"""The 12 MVP tables. Every tenant row carries company_id; queries are always scoped
by it in the app layer, and Postgres row-level security (sql/rls.sql) enforces it in prod."""

import uuid
from datetime import date, datetime

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def uid() -> str:
    return uuid.uuid4().hex


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


class Company(Base, TimestampMixin):
    __tablename__ = "companies"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    legal_name: Mapped[str] = mapped_column(String(200))
    nsc_number: Mapped[str | None] = mapped_column(String(50))
    ifta_account: Mapped[str | None] = mapped_column(String(50))
    base_jurisdiction: Mapped[str] = mapped_column(String(5), default="AB")
    plan: Mapped[str] = mapped_column(String(20), default="pro")  # basic / pro / fleet
    language: Mapped[str] = mapped_column(String(5), default="en")  # en / pa / hi


class User(Base, TimestampMixin):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str | None] = mapped_column(ForeignKey("companies.id"), index=True)
    # Sign-in is by email or phone (at least one). Codes go by email until SMS is switched on.
    phone: Mapped[str | None] = mapped_column(String(20), unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(254), unique=True, index=True)
    name: Mapped[str | None] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20), default="owner")  # owner / driver / reviewer (Haulkit staff: checks and approves)
    language: Mapped[str] = mapped_column(String(5), default="en")
    default_truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"))


class OtpCode(Base, TimestampMixin):
    """Short-lived login codes (not one of the 12 business tables)."""

    __tablename__ = "otp_codes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    target: Mapped[str] = mapped_column(String(254), index=True)  # the email address or phone number it was sent to
    code: Mapped[str] = mapped_column(String(6))
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, server_default="0")


class Truck(Base, TimestampMixin):
    __tablename__ = "trucks"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    unit_no: Mapped[str] = mapped_column(String(20))
    vin: Mapped[str | None] = mapped_column(String(20))
    plate: Mapped[str | None] = mapped_column(String(20))
    irp_account: Mapped[str | None] = mapped_column(String(50))
    fuel_type: Mapped[str] = mapped_column(String(20), default="diesel")


class Message(Base, TimestampMixin):
    """Every upload from any channel (app now, WhatsApp/email later) lands here first."""

    __tablename__ = "messages"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"))
    channel: Mapped[str] = mapped_column(String(20), default="app")  # app / whatsapp / email
    wa_message_id: Mapped[str | None] = mapped_column(String(100))
    type: Mapped[str] = mapped_column(String(10))  # text / image / audio / doc
    media_path: Mapped[str | None] = mapped_column(String(300))
    media_mime: Mapped[str | None] = mapped_column(String(80))
    raw_text: Mapped[str | None] = mapped_column(Text)
    transcript: Mapped[str | None] = mapped_column(Text)
    kind: Mapped[str | None] = mapped_column(String(20))  # receipt / fuel / trip / document / question
    status: Mapped[str] = mapped_column(String(20), default="queued")
    # queued -> processing -> needs_confirm | needs_review -> confirmed | failed
    result: Mapped[dict | None] = mapped_column(JSON)
    error: Mapped[str | None] = mapped_column(Text)


class Expense(Base, TimestampMixin):
    __tablename__ = "expenses"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"), index=True)
    message_id: Mapped[str | None] = mapped_column(ForeignKey("messages.id"))
    date: Mapped[date | None] = mapped_column(Date)
    vendor: Mapped[str | None] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40), default="other")
    amount: Mapped[float] = mapped_column(Float, default=0)
    gst: Mapped[float | None] = mapped_column(Float)
    province: Mapped[str | None] = mapped_column(String(5))
    payment_method: Mapped[str | None] = mapped_column(String(40))
    confidence: Mapped[float | None] = mapped_column(Float)
    reviewed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    review_reason: Mapped[str | None] = mapped_column(String(200))
    status: Mapped[str] = mapped_column(String(20), default="pending")  # draft (driver to confirm) / confirmed (with reviewer) / needs_review (flagged) / approved / rejected

    truck: Mapped["Truck | None"] = relationship()
    fuel: Mapped["FuelPurchase | None"] = relationship(back_populates="expense", uselist=False)
    message: Mapped["Message | None"] = relationship()


class FuelPurchase(Base, TimestampMixin):
    __tablename__ = "fuel_purchases"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"))
    expense_id: Mapped[str | None] = mapped_column(ForeignKey("expenses.id"))
    date: Mapped[date | None] = mapped_column(Date)
    litres: Mapped[float] = mapped_column(Float, default=0)
    price_per_litre: Mapped[float | None] = mapped_column(Float)
    jurisdiction: Mapped[str | None] = mapped_column(String(5))
    station: Mapped[str | None] = mapped_column(String(200))

    expense: Mapped["Expense | None"] = relationship(back_populates="fuel")


class Trip(Base, TimestampMixin):
    __tablename__ = "trips"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"))
    message_id: Mapped[str | None] = mapped_column(ForeignKey("messages.id"))
    date: Mapped[date | None] = mapped_column(Date)
    odo_start: Mapped[float | None] = mapped_column(Float)
    odo_end: Mapped[float | None] = mapped_column(Float)
    route_text: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="pending")
    source: Mapped[str | None] = mapped_column(String(40), index=True)  # "eld:<file hash>" for imported mileage

    legs: Mapped[list["TripJurisdictionKm"]] = relationship(cascade="all, delete-orphan")


class TripJurisdictionKm(Base):
    __tablename__ = "trip_jurisdiction_km"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id"), index=True)
    jurisdiction: Mapped[str] = mapped_column(String(5))
    km: Mapped[float] = mapped_column(Float)


class Document(Base, TimestampMixin):
    __tablename__ = "documents"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    truck_id: Mapped[str | None] = mapped_column(ForeignKey("trucks.id"))
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    message_id: Mapped[str | None] = mapped_column(ForeignKey("messages.id"))
    doc_type: Mapped[str] = mapped_column(String(30))  # cab_card / insurance / cvip / nsc / licence / medical / permit / other
    title: Mapped[str | None] = mapped_column(String(200))
    file_path: Mapped[str | None] = mapped_column(String(300))
    file_mime: Mapped[str | None] = mapped_column(String(80))
    issue_date: Mapped[date | None] = mapped_column(Date)
    expiry_date: Mapped[date | None] = mapped_column(Date)
    confirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    superseded: Mapped[bool] = mapped_column(Boolean, default=False)


class Reminder(Base, TimestampMixin):
    __tablename__ = "reminders"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id"))
    due_date: Mapped[date] = mapped_column(Date)
    sent_60: Mapped[bool] = mapped_column(Boolean, default=False)
    sent_30: Mapped[bool] = mapped_column(Boolean, default=False)
    sent_7: Mapped[bool] = mapped_column(Boolean, default=False)
    last_daily_sent: Mapped[date | None] = mapped_column(Date)
    acknowledged: Mapped[bool] = mapped_column(Boolean, default=False)

    document: Mapped["Document"] = relationship()


class IftaQuarter(Base, TimestampMixin):
    __tablename__ = "ifta_quarters"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    company_id: Mapped[str] = mapped_column(ForeignKey("companies.id"), index=True)
    year: Mapped[int] = mapped_column(Integer)
    quarter: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="draft")  # draft / reviewed / approved / filed
    totals_json: Mapped[dict | None] = mapped_column(JSON)
    filed_at: Mapped[datetime | None] = mapped_column(DateTime)


class AuditLog(Base):
    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    company_id: Mapped[str | None] = mapped_column(String(32), index=True)
    actor: Mapped[str | None] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(50))
    entity: Mapped[str] = mapped_column(String(80))
    before: Mapped[dict | None] = mapped_column(JSON)
    after: Mapped[dict | None] = mapped_column(JSON)
    at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
