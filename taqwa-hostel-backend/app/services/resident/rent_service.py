"""Resident rent-cycle logic (Phase 2, extended in Phase 7).

Rent rule (locked):
- due_date = start_date + rent_duration_days (default 30, from hostel settings).
- A fully-paid cycle creates the next cycle starting from the previous
  due date, NOT from the payment date, so a late payer gains no extra days.
- Final deadline = due_date + grace_days (from settings). A cycle is
  overdue only after the grace period passes.
- remaining is always adjusted total - paid_amount; it is computed, never
  stored separately.

Phase 7 additions:
- Two status dimensions, so a partial payment can never hide overdue:
  payment status (paid / partial / unpaid) and timing (upcoming /
  due / overdue). The legacy ``status`` string keeps its old meaning
  for existing consumers (paid / partial / overdue / due).
- Cycle totals are frozen snapshots: base_amount + extras_amount are
  stored at creation, so a later rent or extras change only affects
  future cycles.
- Continuous-stay billing: cycles keep being generated while a
  resident stays, even when earlier cycles are unpaid. ``ensure_cycles``
  is the idempotent catch-up (also after server downtime); a unique
  constraint on (resident_id, start_date) stops duplicate cycles.
- One-time adjustments (discount / extra charge) sit on top of a
  cycle's frozen total: the original total is never rewritten.
- All money is integer rupees — no floats anywhere, so no rounding error.
"""

import re
import urllib.parse
from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.models.building import Building, Portion
from app.models.hostel import Hostel
from app.models.payment import Payment
from app.models.rent import RentAdjustment, RentCycle, RentCycleStatus
from app.models.resident import Resident
from app.models.room import Room, Seat
from app.models.user import User
from app.utils.date_utils import next_due_date

logger = get_logger(__name__)

DUE_SOON_DAYS = 3

# A resident is billed while their stay continues. Checked-out residents
# never get new cycles; their unpaid balances stay visible instead.
BILLABLE_STATUSES = ("active", "on_notice")

# Safety cap: one ensure run creates at most this many cycles per
# resident (two years of missed billing). Anything beyond that needs
# a human to look at the resident's record first.
MAX_CATCH_UP_CYCLES = 24


def calculate_due_date(start_date: date, duration_days: int = 30) -> date:
    """Return the due date for a cycle starting on *start_date*."""
    return next_due_date(start_date, duration_days)


async def get_hostel_settings(db: AsyncSession, hostel_id: int) -> tuple[int, int]:
    """Return ``(rent_duration_days, grace_days)`` for a hostel."""
    try:
        logger.info("Fetching hostel settings from DB")
        result = await db.execute(select(Hostel).where(Hostel.id == hostel_id))
        hostel = result.scalars().first()
        if hostel is None:
            return 30, 3
        logger.info("Hostel settings fetched successfully.")
        return hostel.rent_duration_days or 30, hostel.grace_days or 0
    except Exception as e:
        logger.error(f"Database error while fetching hostel settings: {e}")
        raise Exception(f"Database error while fetching hostel settings: {e}")


def final_deadline(due_date: date, grace_days: int) -> date:
    """Return the last day to pay: due date plus grace days."""
    return due_date + timedelta(days=grace_days)


def payment_status(cycle: RentCycle, adjustments_total: int = 0) -> str:
    """Payment state of a cycle: paid / partial / unpaid.

    A cycle is paid only when what came in covers its adjusted total
    (frozen total + adjustments), never just the frozen total.
    """
    total = cycle.total_amount + adjustments_total
    if cycle.paid_amount >= total:
        return RentCycleStatus.PAID.value
    if cycle.paid_amount > 0:
        return RentCycleStatus.PARTIAL.value
    return RentCycleStatus.DUE.value


def timing_status(cycle: RentCycle, grace_days: int, today: date | None = None) -> str:
    """Due-date state of a cycle: upcoming / due / overdue.

    upcoming: due date still in the future.
    due: due date reached but still inside the grace period.
    overdue: past due date + grace days.
    """
    today = today or date.today()
    if cycle.due_date > today:
        return "upcoming"
    if today > final_deadline(cycle.due_date, grace_days):
        return "overdue"
    return "due"


def effective_status(cycle: RentCycle, grace_days: int, today: date | None = None,
                     adjustments_total: int = 0) -> str:
    """Legacy combined status: paid / partial / overdue / due.

    Kept for existing consumers (due-list filter, dashboard counts).
    Partial + overdue reports "overdue" here — the two-dimension
    fields on serialize_cycle are what the UI shows, so a partial
    payment never hides overdue there.
    """
    today = today or date.today()
    pay = payment_status(cycle, adjustments_total)
    if pay == RentCycleStatus.PAID.value:
        return RentCycleStatus.PAID.value
    if today > final_deadline(cycle.due_date, grace_days):
        return RentCycleStatus.OVERDUE.value
    return pay


def display_status(cycle: RentCycle, grace_days: int, today: date | None = None,
                   adjustments_total: int = 0) -> str:
    """Human label that never hides a partial payment behind overdue."""
    pay = payment_status(cycle, adjustments_total)
    timing = timing_status(cycle, grace_days, today)
    if pay == RentCycleStatus.PAID.value:
        return "Paid"
    if pay == RentCycleStatus.PARTIAL.value:
        return "Partially paid • Overdue" if timing == "overdue" else "Partially paid"
    return "Overdue" if timing == "overdue" else ("Upcoming" if timing == "upcoming" else "Due")


def adjusted_total(cycle: RentCycle, adjustments_total: int = 0) -> int:
    """What this cycle actually costs: frozen total + adjustments."""
    return cycle.total_amount + adjustments_total


def remaining_amount(cycle: RentCycle, adjustments_total: int = 0) -> int:
    """Return what is still unpaid for a cycle (never below 0)."""
    return max(0, adjusted_total(cycle, adjustments_total) - cycle.paid_amount)


async def cycle_adjustments(db: AsyncSession, cycle_id: int) -> list[dict]:
    """All adjustments on one cycle, newest first, with who made them."""
    result = await db.execute(
        select(RentAdjustment)
        .where(RentAdjustment.rent_cycle_id == cycle_id)
        .order_by(RentAdjustment.created_at.desc(), RentAdjustment.id.desc())
    )
    rows = result.scalars().all()
    out = []
    for a in rows:
        by = None
        if a.created_by:
            r = await db.execute(select(User).where(User.id == a.created_by))
            user = r.scalars().first()
            by = user.full_name if user else None
        out.append(
            {
                "id": a.id,
                "kind": a.kind,
                "amount": a.amount,
                "reason": a.reason,
                "effective_date": a.effective_date.isoformat(),
                "created_by": by,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
        )
    return out


async def adjustments_total(db: AsyncSession, cycle_id: int) -> int:
    """Signed sum of a cycle's adjustments (charges minus discounts)."""
    result = await db.execute(
        select(func.coalesce(func.sum(RentAdjustment.amount), 0)).where(
            RentAdjustment.rent_cycle_id == cycle_id
        )
    )
    return int(result.scalar_one())


async def serialize_cycle(db: AsyncSession, cycle: RentCycle) -> dict:
    """Serialize one cycle with computed remaining, statuses and deadline."""
    try:
        logger.info("Serializing rent cycle")
        duration, grace = await get_hostel_settings(db, cycle.hostel_id)
        adj_total = await adjustments_total(db, cycle.id)
        pay = payment_status(cycle, adj_total)
        timing = timing_status(cycle, grace)
        result = await db.execute(select(Resident).where(Resident.id == cycle.resident_id))
        resident = result.scalars().first()
        # Frozen snapshot first; fall back to the resident's current
        # rent only for cycles created before snapshots existed.
        base = cycle.base_amount if cycle.base_amount is not None else (
            resident.monthly_rent if resident else cycle.total_amount
        )
        extras = cycle.extras_amount if cycle.extras_amount is not None else max(
            0, cycle.total_amount - base
        )
        logger.info("Rent cycle serialized successfully.")
        return {
            "id": cycle.id,
            "resident_id": cycle.resident_id,
            "start_date": cycle.start_date.isoformat(),
            "due_date": cycle.due_date.isoformat(),
            "final_deadline": final_deadline(cycle.due_date, grace).isoformat(),
            "grace_days": grace,
            "total_amount": cycle.total_amount,
            "base_amount": base,
            "extras_amount": extras,
            "adjustments_amount": adj_total,
            "adjusted_total": adjusted_total(cycle, adj_total),
            "paid_amount": cycle.paid_amount,
            "remaining": remaining_amount(cycle, adj_total),
            "status": effective_status(cycle, grace, adjustments_total=adj_total),
            "payment_status": pay,
            "timing_status": timing,
            "is_overdue": timing == "overdue" and pay != RentCycleStatus.PAID.value,
            "is_partial": pay == RentCycleStatus.PARTIAL.value,
            "display_status": display_status(cycle, grace, adjustments_total=adj_total),
        }
    except Exception as e:
        logger.error(f"Database error while serializing rent cycle: {e}")
        raise Exception(f"Database error while serializing rent cycle: {e}")


async def _cycle_totals(db: AsyncSession, resident: Resident) -> tuple[int, int, int]:
    """(base rent, extras, monthly total) for a resident right now."""
    from app.services.admin import extra_charge_service

    total = await extra_charge_service.monthly_total(db, resident)
    base = resident.monthly_rent
    return base, max(0, total - base), total


async def _existing_cycle(db: AsyncSession, resident_id: int, start: date) -> RentCycle | None:
    result = await db.execute(
        select(RentCycle).where(RentCycle.resident_id == resident_id, RentCycle.start_date == start)
    )
    return result.scalars().first()


async def create_first_cycle(db: AsyncSession, resident: Resident) -> RentCycle | None:
    """Create the first rent cycle for a newly approved resident."""
    try:
        logger.info("Fetching rent cycles from DB")
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.resident_id == resident.id)
            .order_by(RentCycle.start_date.asc())
        )
        existing = result.scalars().first()
        if existing is not None:
            return existing
        duration, _grace = await get_hostel_settings(db, resident.hostel_id)
        base, extras, total = await _cycle_totals(db, resident)
        cycle = RentCycle(
            resident_id=resident.id,
            hostel_id=resident.hostel_id,
            start_date=resident.start_date,
            due_date=calculate_due_date(resident.start_date, duration),
            total_amount=total,
            base_amount=base,
            extras_amount=extras,
            paid_amount=0,
            status=RentCycleStatus.DUE.value,
        )
        db.add(cycle)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            return await _existing_cycle(db, resident.id, resident.start_date)
        await db.refresh(cycle)
        logger.info("First rent cycle created successfully.")
        return cycle
    except Exception as e:
        logger.error(f"Database error while creating first rent cycle: {e}")
        raise Exception(f"Database error while creating first rent cycle: {e}")


async def create_next_cycle(db: AsyncSession, cycle: RentCycle) -> RentCycle | None:
    """Create the cycle after *cycle* (starts at its due date).

    Idempotent: when a cycle starting on that day already exists it
    is returned instead of a duplicate. Checked-out residents never
    get a next cycle — their final settlement closes billing.
    """
    try:
        logger.info("Fetching resident from DB for next cycle")
        result = await db.execute(select(Resident).where(Resident.id == cycle.resident_id))
        resident = result.scalars().first()
        if resident is not None and resident.status == "checked_out":
            return None
        start = cycle.due_date
        existing = await _existing_cycle(db, cycle.resident_id, start)
        if existing is not None:
            return existing
        duration, _grace = await get_hostel_settings(db, cycle.hostel_id)
        # Next cycle total = base rent + ACTIVE extras NOW. A change to
        # extras never rewrites this cycle — only the next one.
        if resident is not None:
            base, extras, total = await _cycle_totals(db, resident)
        else:
            base, extras, total = cycle.total_amount, 0, cycle.total_amount
        new_cycle = RentCycle(
            resident_id=cycle.resident_id,
            hostel_id=cycle.hostel_id,
            start_date=start,
            due_date=calculate_due_date(start, duration),
            total_amount=total,
            base_amount=base,
            extras_amount=extras,
            paid_amount=0,
            status=RentCycleStatus.DUE.value,
        )
        db.add(new_cycle)
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()
            return await _existing_cycle(db, cycle.resident_id, start)
        await db.refresh(new_cycle)
        logger.info("Next rent cycle created successfully.")
        return new_cycle
    except Exception as e:
        logger.error(f"Database error while creating next rent cycle: {e}")
        raise Exception(f"Database error while creating next rent cycle: {e}")


async def get_current_cycle(db: AsyncSession, resident_id: int) -> RentCycle | None:
    """Return the resident's latest cycle (the current one)."""
    try:
        logger.info("Fetching current rent cycle from DB")
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.resident_id == resident_id)
            .order_by(RentCycle.start_date.desc(), RentCycle.id.desc())
        )
        cycle = result.scalars().first()
        logger.info("Current rent cycle fetched successfully.")
        return cycle
    except Exception as e:
        logger.error(f"Database error while fetching current rent cycle: {e}")
        raise Exception(f"Database error while fetching current rent cycle: {e}")


async def list_cycles_for_resident(db: AsyncSession, resident_id: int) -> list[dict]:
    """Return all cycles for one resident, newest first."""
    try:
        logger.info("Fetching rent cycles from DB")
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.resident_id == resident_id)
            .order_by(RentCycle.start_date.desc(), RentCycle.id.desc())
        )
        rows = result.scalars().all()
        out = []
        for c in rows:
            out.append(await serialize_cycle(db, c))
        logger.info("Rent cycles fetched successfully.")
        return out
    except Exception as e:
        logger.error(f"Database error while fetching rent cycles: {e}")
        raise Exception(f"Database error while fetching rent cycles: {e}")


async def ensure_cycles_for_resident(db: AsyncSession, resident: Resident,
                                     today: date | None = None) -> int:
    """Generate every cycle a resident is missing up to today.

    Continuous-stay billing: a new cycle starts on the previous
    cycle's due date even when the previous one is still unpaid.
    Checked-out residents are skipped. Returns how many were made.
    """
    today = today or date.today()
    if resident.status == "checked_out":
        return 0
    created = 0
    latest = await get_current_cycle(db, resident.id)
    if latest is None:
        latest = await create_first_cycle(db, resident)
        if latest is not None:
            created += 1
    while latest is not None and latest.due_date <= today and created < MAX_CATCH_UP_CYCLES:
        nxt = await create_next_cycle(db, latest)
        if nxt is None or nxt.id == latest.id:
            break
        latest = nxt
        created += 1
    if created >= MAX_CATCH_UP_CYCLES:
        logger.warning(f"Resident {resident.id} hit the catch-up cap ({MAX_CATCH_UP_CYCLES} cycles)")
    return created


async def ensure_cycles(db: AsyncSession, hostel_id: int) -> dict:
    """Catch-up for the whole hostel: every billable resident gets
    the cycles they are missing up to today. Idempotent — running it
    twice creates nothing the second time."""
    try:
        logger.info("Running rent cycle catch-up")
        result = await db.execute(
            select(Resident).where(
                Resident.hostel_id == hostel_id,
                Resident.status.in_(BILLABLE_STATUSES),
            )
        )
        residents = result.scalars().all()
        total = 0
        for resident in residents:
            total += await ensure_cycles_for_resident(db, resident)
        logger.info(f"Rent cycle catch-up created {total} cycles.")
        return {"residents_checked": len(residents), "cycles_created": total}
    except Exception as e:
        logger.error(f"Database error while running rent catch-up: {e}")
        raise Exception(f"Database error while running rent catch-up: {e}")


async def _accommodation(db: AsyncSession, resident: Resident) -> dict:
    """Building / room / seat names for a resident."""
    seat = None
    if resident.seat_id:
        result = await db.execute(select(Seat).where(Seat.id == resident.seat_id))
        seat = result.scalars().first()
    room = None
    if seat:
        result = await db.execute(select(Room).where(Room.id == seat.room_id))
        room = result.scalars().first()
    building = None
    if room:
        result = await db.execute(select(Building).where(Building.id == room.building_id))
        building = result.scalars().first()
    portion_name = None
    if room and room.portion_id:
        result = await db.execute(select(Portion).where(Portion.id == room.portion_id))
        portion = result.scalars().first()
        portion_name = portion.name if portion else None
    return {
        "building_name": building.name if building else None,
        "building_id": building.id if building else None,
        "portion_name": portion_name,
        "room_number": room.room_number if room else None,
        "room_id": room.id if room else None,
        "seat_label": seat.seat_label if seat else None,
    }


def _whatsapp_url(phone: str, message: str) -> str:
    digits = re.sub(r"\D", "", phone or "")
    if digits.startswith("0"):
        digits = "92" + digits[1:]
    return f"https://wa.me/{digits}?text={urllib.parse.quote(message)}"


async def get_rent_summary(db: AsyncSession, hostel_id: int,
                           date_from: date, date_to: date) -> dict:
    """Period totals for the KPI cards.

    The period is defined by cycle start date: a cycle belongs to the
    period its billing month starts in. Collected is the approved
    money on those same cycles, so expected = collected + outstanding
    always reconciles exactly.
    """
    try:
        logger.info("Fetching rent summary from DB")
        await ensure_cycles(db, hostel_id)
        duration, grace = await get_hostel_settings(db, hostel_id)
        result = await db.execute(
            select(RentCycle).where(
                RentCycle.hostel_id == hostel_id,
                RentCycle.start_date >= date_from,
                RentCycle.start_date <= date_to,
            )
        )
        cycles = result.scalars().all()
        expected = 0
        collected = 0
        outstanding = 0
        overdue = 0
        overdue_cycles = 0
        resident_ids: set[int] = set()
        for c in cycles:
            adj = await adjustments_total(db, c.id)
            total = adjusted_total(c, adj)
            remaining = remaining_amount(c, adj)
            expected += total
            collected += c.paid_amount
            outstanding += remaining
            resident_ids.add(c.resident_id)
            if remaining > 0 and timing_status(c, grace) == "overdue":
                overdue += remaining
                overdue_cycles += 1
        logger.info("Rent summary fetched successfully.")
        return {
            "period": {"from": date_from.isoformat(), "to": date_to.isoformat()},
            "total_expected": expected,
            "collected": collected,
            "outstanding": outstanding,
            "overdue": overdue,
            "cycles_count": len(cycles),
            "residents_count": len(resident_ids),
            "overdue_cycles_count": overdue_cycles,
        }
    except Exception as e:
        logger.error(f"Database error while fetching rent summary: {e}")
        raise Exception(f"Database error while fetching rent summary: {e}")


async def get_rent_overview(db: AsyncSession, hostel_id: int,
                            date_from: date, date_to: date) -> list[dict]:
    """One row per resident with cycles starting in the period.

    Checked-out residents are included: their unpaid balances stay
    visible after checkout. Each row aggregates its open cycles and
    carries a WhatsApp reminder for the total outstanding.
    """
    try:
        logger.info("Fetching rent overview from DB")
        await ensure_cycles(db, hostel_id)
        duration, grace = await get_hostel_settings(db, hostel_id)
        result = await db.execute(
            select(RentCycle)
            .where(
                RentCycle.hostel_id == hostel_id,
                RentCycle.start_date >= date_from,
                RentCycle.start_date <= date_to,
            )
            .order_by(RentCycle.resident_id, RentCycle.start_date)
        )
        cycles = result.scalars().all()
        by_resident: dict[int, list[RentCycle]] = {}
        for c in cycles:
            by_resident.setdefault(c.resident_id, []).append(c)
        rows: list[dict] = []
        for resident_id, resident_cycles in by_resident.items():
            result = await db.execute(select(Resident).where(Resident.id == resident_id))
            resident = result.scalars().first()
            if resident is None:
                continue
            result = await db.execute(select(User).where(User.id == resident.user_id))
            user = result.scalars().first()
            serialized = [await serialize_cycle(db, c) for c in resident_cycles]
            open_cycles = [s for s in serialized if s["remaining"] > 0]
            total_payable = sum(s["adjusted_total"] for s in serialized)
            total_paid = sum(s["paid_amount"] for s in serialized)
            total_outstanding = sum(s["remaining"] for s in serialized)
            due_dates = [s["due_date"] for s in serialized]
            worst = "upcoming"
            if any(s["timing_status"] == "overdue" for s in serialized if s["remaining"] > 0):
                worst = "overdue"
            elif any(s["timing_status"] == "due" for s in serialized if s["remaining"] > 0):
                worst = "due"
            has_partial = any(s["is_partial"] for s in serialized)
            name = user.full_name if user else ""
            phone = user.phone if user else ""
            message = (
                f"Assalam-o-Alaikum {name}, aapka hostel rent Rs {total_outstanding} due hai, "
                f"due date {min(due_dates) if due_dates else ''} hai. Please jald pay kar dein."
            )
            row = {
                "resident_id": resident.id,
                "full_name": name,
                "phone": phone,
                "resident_status": resident.status,
                "security_paid": resident.security_paid,
                "cycles": serialized,
                "open_cycles_count": len(open_cycles),
                "total_payable": total_payable,
                "total_paid": total_paid,
                "total_outstanding": total_outstanding,
                "earliest_due_date": min(due_dates) if due_dates else None,
                "latest_due_date": max(due_dates) if due_dates else None,
                "worst_timing": worst,
                "has_partial": has_partial,
                "whatsapp_url": _whatsapp_url(phone, message) if total_outstanding > 0 else None,
            }
            row.update(await _accommodation(db, resident))
            rows.append(row)
        rows.sort(key=lambda r: (r["earliest_due_date"] or "", r["full_name"]))
        logger.info("Rent overview fetched successfully.")
        return rows
    except Exception as e:
        logger.error(f"Database error while fetching rent overview: {e}")
        raise Exception(f"Database error while fetching rent overview: {e}")


async def get_resident_ledger(db: AsyncSession, hostel_id: int, resident_id: int) -> dict:
    """Full rent ledger for one resident: every cycle with its
    adjustments and payments, plus the running totals."""
    try:
        logger.info("Fetching resident ledger from DB")
        result = await db.execute(
            select(Resident).where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        result = await db.execute(select(User).where(User.id == resident.user_id))
        user = result.scalars().first()
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.resident_id == resident.id)
            .order_by(RentCycle.start_date.desc(), RentCycle.id.desc())
        )
        cycles = result.scalars().all()
        cycle_rows = []
        total_expected = 0
        total_paid = 0
        total_outstanding = 0
        for c in cycles:
            s = await serialize_cycle(db, c)
            s["adjustments"] = await cycle_adjustments(db, c.id)
            result = await db.execute(
                select(Payment)
                .where(Payment.rent_cycle_id == c.id)
                .order_by(Payment.created_at.desc(), Payment.id.desc())
            )
            payments = result.scalars().all()
            s["payments"] = [
                {
                    "id": p.id,
                    "amount": p.amount,
                    "method": p.method,
                    "payment_date": p.payment_date.isoformat() if p.payment_date else None,
                    "status": p.status,
                    "reject_reason": p.reject_reason,
                    "created_at": p.created_at.isoformat() if p.created_at else None,
                }
                for p in payments
            ]
            cycle_rows.append(s)
            total_expected += s["adjusted_total"]
            total_paid += s["paid_amount"]
            total_outstanding += s["remaining"]
        # Previous unpaid = outstanding on every cycle except the latest.
        previous_unpaid = sum(s["remaining"] for s in cycle_rows[1:]) if len(cycle_rows) > 1 else 0
        ledger = {
            "resident_id": resident.id,
            "full_name": user.full_name if user else "",
            "phone": user.phone if user else "",
            "guardian_phone": resident.guardian_phone,
            "resident_status": resident.status,
            "start_date": resident.start_date.isoformat(),
            "monthly_rent": resident.monthly_rent,
            "security_paid": resident.security_paid,
            "cycles": cycle_rows,
            "total_expected": total_expected,
            "total_paid": total_paid,
            "total_outstanding": total_outstanding,
            "previous_unpaid": previous_unpaid,
            "open_cycles_count": sum(1 for s in cycle_rows if s["remaining"] > 0),
        }
        ledger.update(await _accommodation(db, resident))
        logger.info("Resident ledger fetched successfully.")
        return ledger
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching resident ledger: {e}")
        raise Exception(f"Database error while fetching resident ledger: {e}")


async def create_adjustment(db: AsyncSession, hostel_id: int, cycle_id: int, admin_id: int,
                           kind: str, amount: int, reason: str,
                           effective_date: date | None = None) -> dict:
    """Add a one-time discount or extra charge to a cycle.

    The cycle's frozen total is never rewritten; the adjustment is
    applied on top. A discount can never push the adjusted total
    below what is already paid. Only open cycles can be adjusted.
    """
    try:
        logger.info("Creating rent adjustment")
        if kind not in ("discount", "charge"):
            raise ValueError("Adjustment kind must be discount or charge")
        if amount <= 0:
            raise ValueError("Adjustment amount must be more than zero")
        if not reason or len(reason.strip()) < 3:
            raise ValueError("A reason is required for every adjustment")
        result = await db.execute(
            select(RentCycle).where(RentCycle.id == cycle_id, RentCycle.hostel_id == hostel_id)
        )
        cycle = result.scalars().first()
        if cycle is None:
            raise LookupError("Rent cycle not found")
        adj_total = await adjustments_total(db, cycle.id)
        if payment_status(cycle, adj_total) == RentCycleStatus.PAID.value:
            raise ValueError("A fully paid cycle cannot be adjusted")
        signed = -amount if kind == "discount" else amount
        if kind == "discount" and adjusted_total(cycle, adj_total) + signed < cycle.paid_amount:
            raise ValueError("Discount is more than the unpaid balance")
        adjustment = RentAdjustment(
            resident_id=cycle.resident_id,
            rent_cycle_id=cycle.id,
            hostel_id=hostel_id,
            amount=signed,
            kind=kind,
            reason=reason.strip(),
            effective_date=effective_date or date.today(),
            created_by=admin_id,
        )
        db.add(adjustment)
        await db.commit()
        await db.refresh(adjustment)
        logger.info("Rent adjustment created successfully.")
        serialized = await serialize_cycle(db, cycle)
        serialized["adjustments"] = await cycle_adjustments(db, cycle.id)
        return serialized
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while creating rent adjustment: {e}")
        raise Exception(f"Database error while creating rent adjustment: {e}")


async def list_adjustments(db: AsyncSession, hostel_id: int, cycle_id: int) -> list[dict]:
    """All adjustments on one cycle."""
    try:
        logger.info("Fetching rent adjustments from DB")
        result = await db.execute(
            select(RentCycle).where(RentCycle.id == cycle_id, RentCycle.hostel_id == hostel_id)
        )
        if result.scalars().first() is None:
            raise LookupError("Rent cycle not found")
        return await cycle_adjustments(db, cycle_id)
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching rent adjustments: {e}")
        raise Exception(f"Database error while fetching rent adjustments: {e}")


def next_due(start_date: date, duration_days: int = 30) -> date:
    """Return the next rent due date for a resident (Phase 1 helper)."""
    return next_due_date(start_date, duration_days)
