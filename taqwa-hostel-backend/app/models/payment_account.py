"""Hostel payment accounts (Phase 10).

One account per payment method per hostel. Cash needs no account
details (only instructions, e.g. where to hand the money over);
Bank needs title / provider / account number; Easypaisa and JazzCash
need a wallet number + title. Disabling a method never touches
historical payments — it only hides the method from the resident
portal from then on.
"""

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint, func

from app.core.database import Base


class HostelPaymentAccount(Base):
    """Where residents send money for one payment method."""

    __tablename__ = "hostel_payment_accounts"
    __table_args__ = (UniqueConstraint("hostel_id", "method", name="uq_payment_account_hostel_method"),)

    id = Column(Integer, primary_key=True, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    method = Column(String(20), nullable=False)
    account_title = Column(String(200), nullable=True)
    provider_name = Column(String(200), nullable=True)
    account_number = Column(String(100), nullable=True)
    wallet_number = Column(String(20), nullable=True)
    instructions = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
