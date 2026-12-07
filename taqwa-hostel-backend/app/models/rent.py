"""RentCycle model. Minimal in Phase 1 (used for the due-date math).

Phase 2 will create one RentCycle per resident per month and drive
the paid / due / overdue lists from it. Phase 1 only needs the
next-due-date calculation (start date + 30 days), which lives in
``app/utils/date_utils.py``.
"""

import enum

from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, UniqueConstraint, func

from app.core.database import Base


class RentCycleStatus(str, enum.Enum):
    """Rent cycle state."""

    PAID = "paid"
    DUE = "due"
    OVERDUE = "overdue"
    PARTIAL = "partial"


class RentCycle(Base):
    """One monthly rent cycle for one resident.

    ``total_amount`` is a snapshot taken when the cycle is created
    (base rent + active extras at that time). ``base_amount`` and
    ``extras_amount`` are the frozen split, so a later rent or extras
    change never rewrites a cycle that already exists. All money is
    integer rupees — no floats anywhere, so no rounding error.
    """

    __tablename__ = "rent_cycles"
    __table_args__ = (
        # One cycle per resident per start day: the duplicate guard
        # for catch-up generation and for concurrent creation.
        UniqueConstraint("resident_id", "start_date", name="uq_rent_cycle_resident_start"),
    )

    id = Column(Integer, primary_key=True, index=True)
    resident_id = Column(Integer, ForeignKey("residents.id"), nullable=False, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    start_date = Column(Date, nullable=False)
    due_date = Column(Date, nullable=False)
    total_amount = Column(Integer, nullable=False)
    base_amount = Column(Integer, nullable=True)
    extras_amount = Column(Integer, nullable=True)
    paid_amount = Column(Integer, nullable=False, default=0)
    status = Column(String(20), nullable=False, default=RentCycleStatus.DUE.value)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class RentAdjustment(Base):
    """An authorized one-time rent adjustment on a cycle.

    ``amount`` is signed rupees: positive adds a charge, negative is
    a discount. The reason, the admin who made it and the effective
    date are always recorded; the original cycle total is never
    rewritten — the adjustment is applied on top of it.
    """

    __tablename__ = "rent_adjustments"

    id = Column(Integer, primary_key=True, index=True)
    resident_id = Column(Integer, ForeignKey("residents.id"), nullable=False, index=True)
    rent_cycle_id = Column(Integer, ForeignKey("rent_cycles.id"), nullable=True, index=True)
    hostel_id = Column(Integer, ForeignKey("hostels.id"), nullable=False, index=True)
    amount = Column(Integer, nullable=False)
    kind = Column(String(20), nullable=False)  # "discount" | "charge"
    reason = Column(String(500), nullable=False)
    effective_date = Column(Date, nullable=False)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
