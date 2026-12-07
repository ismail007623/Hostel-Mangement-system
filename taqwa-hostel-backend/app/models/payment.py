"""Payment model. Minimal in Phase 1; approval flow is Phase 2.

A resident uploads a rent screenshot in Phase 2; the admin approves
or rejects it there. Phase 1 only defines the table so the schema
and migrations stay stable.

Phase 7 added admin-recorded payments (created already approved).
Phase 8 adds references, source, transaction details, review audit
fields and reversals. Money is integer rupees — no floats anywhere.
"""

import enum

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, func

from app.core.database import Base


class PaymentMethod(str, enum.Enum):
    """How rent was paid."""

    JAZZCASH = "JazzCash"
    EASYPAISA = "Easypaisa"
    BANK = "Bank"
    CASH = "Cash"
    OTHER = "Other"


class PaymentStatus(str, enum.Enum):
    """Payment review state."""

    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    REVERSED = "reversed"


class Payment(Base):
    """One rent payment (with screenshot in Phase 2).

    ``reference`` is the unique payment reference shown on receipts
    (``PAY-YYYYMMDD-NNNN``). ``source`` is who entered it: "admin"
    (recorded by hand, approved at once) or "resident" (submitted
    through the portal, approved after review). ``balance_after`` is
    the cycle's remaining balance right after this payment was
    approved — the figure printed on the receipt.
    """

    __tablename__ = "payments"

    id = Column(Integer, primary_key=True, index=True)
    resident_id = Column(Integer, ForeignKey("residents.id"), nullable=False, index=True)
    rent_cycle_id = Column(Integer, ForeignKey("rent_cycles.id"), nullable=True, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)
    method = Column(String(20), nullable=False)
    screenshot_url = Column(String(500), nullable=True)
    screenshot_path = Column(String(500), nullable=True)
    payment_date = Column(Date, nullable=True)
    status = Column(String(20), nullable=False, default=PaymentStatus.PENDING.value)
    reject_reason = Column(String(500), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)
    reference = Column(String(30), nullable=True, index=True)
    source = Column(String(20), nullable=True)
    transaction_ref = Column(String(100), nullable=True)
    method_detail = Column(String(100), nullable=True)
    remarks = Column(String(500), nullable=True)
    balance_after = Column(Integer, nullable=True)
    reversed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reversed_at = Column(DateTime(timezone=True), nullable=True)
    reversal_reason = Column(String(500), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class PaymentReversal(Base):
    """The audit record for one reversed payment.

    The original payment row is never deleted or rewritten — its
    status becomes "reversed" and this row links to it with the
    reason, the admin who reversed it and the time. One payment can
    be reversed at most once (payment_id is unique here).
    """

    __tablename__ = "payment_reversals"

    id = Column(Integer, primary_key=True, index=True)
    payment_id = Column(Integer, ForeignKey("payments.id"), nullable=False, unique=True, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)
    reason = Column(String(500), nullable=False)
    reversed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
