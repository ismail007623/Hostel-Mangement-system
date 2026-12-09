"""Admin + resident payment logic (Phase 2, extended in Phase 7-8).

- A resident submits a rent payment with a screenshot (pending only).
  Submitting does NOT change the rent cycle.
- The admin approves or rejects it. Approving updates the cycle's
  paid amount / remaining; a fully-paid cycle creates the next cycle
  from the previous due date.
- The admin can record a payment by hand (approved at once) for one
  cycle, or allocate it across several open cycles, oldest first.
- An approved payment can be reversed once, with a reason; the
  original row is kept and the rent balance is restored.
- Every payment carries a unique reference (PAY-YYYYMMDD-NNNN) and a
  source ("admin" or "resident"). Only approved money counts as
  collected rent; pending and rejected payments never do.
- Due / paid lists are built from the resident's current cycle.
- WhatsApp reminders are a plain wa.me link only. No WhatsApp API
  call is ever made.
"""

import hashlib
import hmac
import os
import re
import time
import urllib.parse
from datetime import date, datetime, timezone
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.logging_config import get_logger
from app.models.building import Building, Portion
from app.models.hostel import Hostel
from app.models.payment import Payment, PaymentMethod, PaymentReversal, PaymentStatus
from app.models.rent import RentCycle, RentCycleStatus
from app.models.resident import Resident
from app.models.room import Room, Seat
from app.models.user import User
from app.services.resident import rent_service

logger = get_logger(__name__)

ALLOWED_SCREENSHOT_EXTENSIONS = {".jpg", ".jpeg", ".png"}
ALLOWED_SCREENSHOT_TYPES = {"image/jpeg", "image/png"}
MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024

# Signed proof URLs live this long (seconds). The signature is an
# HMAC over the file name + expiry, keyed by the JWT secret, so a
# proof link cannot be forged or used after it expires.
PROOF_URL_TTL_SECONDS = 15 * 60


def _proof_signature(filename: str, expires: int) -> str:
    """HMAC signature for a proof download link."""
    key = settings.jwt_secret_key.encode()
    msg = f"{filename}:{expires}".encode()
    return hmac.new(key, msg, hashlib.sha256).hexdigest()


def signed_proof_url(screenshot_path: str | None) -> str | None:
    """A short-lived signed URL for a payment proof, or None.

    The raw /uploads path is no longer served (see main.py), so the
    signed URL is the only way to view a proof.
    """
    if not screenshot_path:
        return None
    filename = Path(screenshot_path).name
    if not filename:
        return None
    expires = int(time.time()) + PROOF_URL_TTL_SECONDS
    sig = _proof_signature(filename, expires)
    return f"/uploads/payments/{urllib.parse.quote(filename)}?sig={sig}&exp={expires}"


def verify_proof_signature(filename: str, sig: str, expires: int) -> bool:
    """Check a signed proof URL: signature matches and not expired."""
    if not sig or expires < int(time.time()):
        return False
    expected = _proof_signature(filename, expires)
    return hmac.compare_digest(expected, sig)


def _reference_for(payment_id: int, on: date | None = None) -> str:
    """Unique payment reference: PAY-YYYYMMDD-NNNN, NNNN = row id.

    The row id makes it unique by construction, so two payments can
    never collide even when they are recorded at the same moment.
    """
    day = on or date.today()
    return f"PAY-{day:%Y%m%d}-{payment_id:04d}"


def _validate_method(method: str, method_detail: str | None) -> None:
    """Check the payment method; "Other" needs a description."""
    if method not in [m.value for m in PaymentMethod]:
        raise ValueError("Invalid payment method")
    if method == PaymentMethod.OTHER.value and not (method_detail or "").strip():
        raise ValueError("A description is required when the method is Other")


async def _hostel_settings(db: AsyncSession, hostel_id: int) -> tuple[int, int]:
    """Return (rent duration, grace days) for a hostel."""
    try:
        logger.info("Fetching hostel settings from DB")
        duration, grace = await rent_service.get_hostel_settings(db, hostel_id)
        logger.info("Hostel settings fetched successfully.")
        return duration, grace
    except Exception as e:
        logger.error(f"Database error while fetching hostel settings: {e}")
        raise Exception(f"Database error while fetching hostel settings: {e}")


async def _room_info(db: AsyncSession, resident: Resident) -> dict:
    """Return building / portion / room / seat names for a resident."""
    try:
        logger.info("Fetching room info from DB")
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
        logger.info("Room info fetched successfully.")
        return {
            "building_name": building.name if building else None,
            "portion_name": portion_name,
            "room_number": room.room_number if room else None,
            "seat_label": seat.seat_label if seat else None,
        }
    except Exception as e:
        logger.error(f"Database error while fetching room info: {e}")
        raise Exception(f"Database error while fetching room info: {e}")


def whatsapp_url(phone: str, message: str) -> str:
    """Build a wa.me link for a Pakistani mobile number.

    Args:
        phone: Mobile in local form, e.g. 03004493800.
        message: Plain-text message (URL-encoded).

    Returns:
        A ``https://wa.me/<international-number>?text=...`` link.
    """
    try:
        logger.info("Building WhatsApp URL")
        digits = re.sub(r"\D", "", phone or "")
        if digits.startswith("0"):
            digits = "92" + digits[1:]
        url = f"https://wa.me/{digits}?text={urllib.parse.quote(message)}"
        logger.info("WhatsApp URL built successfully.")
        return url
    except Exception as e:
        logger.error(f"Error building WhatsApp URL: {e}")
        raise Exception(f"Error building WhatsApp URL: {str(e)}")


def validate_screenshot(filename: str | None, content_type: str | None, size: int) -> None:
    """Validate an uploaded rent screenshot.

    Args:
        filename: Uploaded file name.
        content_type: Uploaded content type.
        size: File size in bytes.

    Raises:
        ValueError: When the file is not a png/jpg/jpeg image or is too big.
    """
    try:
        logger.info("Validating screenshot")
        if not filename:
            raise ValueError("Screenshot is required")
        ext = os.path.splitext(filename)[1].lower()
        if ext not in ALLOWED_SCREENSHOT_EXTENSIONS:
            raise ValueError("Screenshot must be a png, jpg or jpeg image")
        if content_type and content_type not in ALLOWED_SCREENSHOT_TYPES:
            raise ValueError("Screenshot must be a png, jpg or jpeg image")
        if size > MAX_SCREENSHOT_BYTES:
            raise ValueError("Screenshot must be smaller than 5MB")
        logger.info("Screenshot validated successfully.")
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Error validating screenshot: {e}")
        raise Exception(f"Error validating screenshot: {str(e)}")


def _safe_filename(filename: str) -> str:
    """Return a filesystem-safe file name (basename, safe chars only)."""
    try:
        logger.info("Building safe filename")
        name = os.path.basename(filename or "screenshot.png")
        name = re.sub(r"[^A-Za-z0-9._-]", "_", name)
        logger.info("Safe filename built successfully.")
        return name or "screenshot.png"
    except Exception as e:
        logger.error(f"Error building safe filename: {e}")
        raise Exception(f"Error building safe filename: {str(e)}")


async def _payment_to_dict(db: AsyncSession, payment: Payment) -> dict:
    """Serialize a payment with resident and cycle details."""
    try:
        logger.info("Fetching payment details from DB")
        result = await db.execute(select(Resident).where(Resident.id == payment.resident_id))
        resident = result.scalars().first()
        user = None
        if resident:
            result = await db.execute(select(User).where(User.id == resident.user_id))
            user = result.scalars().first()
        cycle = None
        if payment.rent_cycle_id:
            result = await db.execute(select(RentCycle).where(RentCycle.id == payment.rent_cycle_id))
            cycle = result.scalars().first()
        reviewer = None
        if payment.reviewed_by:
            result = await db.execute(select(User).where(User.id == payment.reviewed_by))
            reviewer = result.scalars().first()
        reverser = None
        if payment.reversed_by:
            result = await db.execute(select(User).where(User.id == payment.reversed_by))
            reverser = result.scalars().first()
        data = {
            "id": payment.id,
            "resident_id": payment.resident_id,
            "full_name": user.full_name if user else "",
            "phone": user.phone if user else "",
            "rent_cycle_id": payment.rent_cycle_id,
            "amount": payment.amount,
            "method": payment.method,
            "method_detail": payment.method_detail,
            "screenshot_url": signed_proof_url(payment.screenshot_path or payment.screenshot_url),
            "has_proof": bool(payment.screenshot_path or payment.screenshot_url),
            "payment_date": payment.payment_date.isoformat() if payment.payment_date else None,
            "status": payment.status,
            "reject_reason": payment.reject_reason,
            "reference": payment.reference,
            "source": payment.source,
            "transaction_ref": payment.transaction_ref,
            "remarks": payment.remarks,
            "balance_after": payment.balance_after,
            "reviewed_by": reviewer.full_name if reviewer else None,
            "reviewed_at": payment.reviewed_at.isoformat() if payment.reviewed_at else None,
            "reversed_by": reverser.full_name if reverser else None,
            "reversed_at": payment.reversed_at.isoformat() if payment.reversed_at else None,
            "reversal_reason": payment.reversal_reason,
            "created_at": payment.created_at.isoformat() if payment.created_at else None,
        }
        if resident is not None:
            data.update(await _room_info(db, resident))
        if cycle is not None:
            data["cycle"] = await rent_service.serialize_cycle(db, cycle)
        logger.info("Payment details fetched successfully.")
        return data
    except Exception as e:
        logger.error(f"Database error while fetching payment details: {e}")
        raise Exception(f"Database error while fetching payment details: {e}")


async def submit_payment(
    db: AsyncSession,
    user: User,
    rent_cycle_id: int,
    amount: int,
    method: str,
    filename: str,
    content_type: str | None,
    file_bytes: bytes,
    transaction_ref: str | None = None,
    method_detail: str | None = None,
    remarks: str | None = None,
    payment_date: date | None = None,
) -> dict:
    """Submit a rent payment for the logged-in resident only.

    The cycle must belong to this resident, must not be fully paid,
    and the amount must not exceed the remaining rent. The cycle is
    NOT updated here; it changes only when the admin approves.

    Args:
        db: Async database session.
        user: The logged-in resident user (from JWT).
        rent_cycle_id: Cycle being paid.
        amount: Amount paid (must be > 0 and <= remaining).
        method: Payment method (JazzCash / Easypaisa / Bank / Cash / Other).
        filename: Screenshot file name.
        content_type: Screenshot content type.
        file_bytes: Screenshot file bytes.
        transaction_ref: Bank / mobile transaction id, when there is one.
        method_detail: Description when the method is Other.
        remarks: Optional note from the resident.

    Returns:
        The created pending payment.

    Raises:
        LookupError: When the resident or cycle is not found.
        PermissionError: When the cycle belongs to another resident.
        ValueError: When the amount or screenshot is invalid.
    """
    try:
        logger.info("Fetching resident from DB for payment")
        result = await db.execute(select(Resident).where(Resident.user_id == user.id))
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident profile not found")
        result = await db.execute(select(RentCycle).where(RentCycle.id == rent_cycle_id))
        cycle = result.scalars().first()
        if cycle is None:
            raise LookupError("Rent cycle not found")
        if cycle.resident_id != resident.id:
            raise PermissionError("This rent cycle belongs to another resident")
        if cycle.hostel_id != user.hostel_id:
            raise PermissionError("This rent cycle belongs to another hostel")
        if amount <= 0:
            raise ValueError("Amount must be more than zero")
        adj_total = await rent_service.adjustments_total(db, cycle.id)
        remaining = rent_service.remaining_amount(cycle, adj_total)
        if remaining <= 0:
            raise ValueError("This rent cycle is already fully paid")
        if amount > remaining:
            raise ValueError("Amount is more than the remaining rent")
        _validate_method(method, method_detail)
        validate_screenshot(filename, content_type, len(file_bytes))
        if payment_date is None:
            payment_date = date.today()
        if payment_date > date.today():
            raise ValueError("Payment date cannot be in the future")

        payment = Payment(
            resident_id=resident.id,
            rent_cycle_id=cycle.id,
            hostel_id=user.hostel_id,
            amount=amount,
            method=method,
            method_detail=(method_detail or "").strip() or None,
            transaction_ref=(transaction_ref or "").strip() or None,
            remarks=(remarks or "").strip() or None,
            source="resident",
            payment_date=payment_date,
            status=PaymentStatus.PENDING.value,
        )
        db.add(payment)
        await db.flush()
        payment.reference = _reference_for(payment.id)
        upload_dir = Path(settings.upload_dir) / "payments"
        upload_dir.mkdir(parents=True, exist_ok=True)
        safe_name = _safe_filename(filename) or "screenshot.png"
        stored_name = f"{payment.id}_{safe_name}"
        stored_path = upload_dir / stored_name
        stored_path.write_bytes(file_bytes)
        payment.screenshot_path = str(stored_path)
        payment.screenshot_url = str(stored_path)
        await db.commit()
        await db.refresh(payment)
        logger.info("Rent payment submitted successfully.")
        return await _payment_to_dict(db, payment)
    except (LookupError, PermissionError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while submitting payment: {e}")
        raise Exception(f"Database error while submitting payment: {e}")


async def list_payments_for_resident(db: AsyncSession, resident_id: int) -> list[dict]:
    """List one resident's own payments, newest first."""
    try:
        logger.info("Fetching payments from DB")
        result = await db.execute(
            select(Payment)
            .where(Payment.resident_id == resident_id)
            .order_by(Payment.created_at.desc(), Payment.id.desc())
        )
        rows = result.scalars().all()
        out = []
        for p in rows:
            out.append(await _payment_to_dict(db, p))
        logger.info("Payments fetched successfully.")
        return out
    except Exception as e:
        logger.error(f"Database error while fetching payments: {e}")
        raise Exception(f"Database error while fetching payments: {e}")


async def list_payments(db: AsyncSession, hostel_id: int, status: str | None = None) -> list[dict]:
    """List payments in the admin's hostel, newest first."""
    try:
        logger.info("Fetching payments from DB")
        stmt = select(Payment).where(Payment.hostel_id == hostel_id)
        if status:
            if status not in [s.value for s in PaymentStatus]:
                raise ValueError("Invalid payment status")
            stmt = stmt.where(Payment.status == status)
        result = await db.execute(stmt.order_by(Payment.created_at.desc(), Payment.id.desc()))
        rows = result.scalars().all()
        out = []
        for p in rows:
            out.append(await _payment_to_dict(db, p))
        logger.info("Payments fetched successfully.")
        return out
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching payments: {e}")
        raise Exception(f"Database error while fetching payments: {e}")


async def get_payment(db: AsyncSession, hostel_id: int, payment_id: int) -> dict:
    """Return one payment in the admin's hostel."""
    try:
        logger.info("Fetching payment from DB")
        result = await db.execute(
            select(Payment).where(Payment.id == payment_id, Payment.hostel_id == hostel_id)
        )
        payment = result.scalars().first()
        if payment is None:
            raise LookupError("Payment not found")
        logger.info("Payment fetched successfully.")
        return await _payment_to_dict(db, payment)
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching payment: {e}")
        raise Exception(f"Database error while fetching payment: {e}")


async def approve_payment(db: AsyncSession, hostel_id: int, payment_id: int, admin_id: int) -> dict:
    """Approve a pending payment and update its rent cycle.

    Args:
        db: Async database session.
        hostel_id: Admin's hostel (from token).
        payment_id: Payment to approve.
        admin_id: Admin user id (recorded as reviewer).

    Returns:
        The approved payment, including the updated cycle and,
        when the cycle is fully paid, the newly created next cycle.
    """
    try:
        logger.info("Fetching payment from DB")
        # Row lock: two admins approving the same payment at once
        # cannot both succeed — the second sees it is no longer pending.
        result = await db.execute(
            select(Payment)
            .where(Payment.id == payment_id, Payment.hostel_id == hostel_id)
            .with_for_update()
        )
        payment = result.scalars().first()
        if payment is None:
            raise LookupError("Payment not found")
        if payment.status != PaymentStatus.PENDING.value:
            raise ValueError("Payment is not pending")
        result = await db.execute(select(RentCycle).where(RentCycle.id == payment.rent_cycle_id))
        cycle = result.scalars().first()
        if cycle is None:
            raise LookupError("Rent cycle not found")
        # Remaining counts adjustments: a discount lowers what is owed,
        # a charge raises it. Only approved money counts as paid.
        adj_total = await rent_service.adjustments_total(db, cycle.id)
        remaining = rent_service.remaining_amount(cycle, adj_total)
        if payment.amount > remaining:
            raise ValueError("Payment amount is more than the remaining rent")
        cycle.paid_amount += payment.amount
        payment.status = PaymentStatus.APPROVED.value
        payment.reviewed_by = admin_id
        payment.reviewed_at = datetime.now(timezone.utc)
        # Remaining balance right after this payment — printed on the receipt.
        payment.balance_after = rent_service.remaining_amount(cycle, adj_total)
        next_cycle = None
        if cycle.paid_amount >= rent_service.adjusted_total(cycle, adj_total):
            cycle.status = RentCycleStatus.PAID.value
            await db.commit()
            await db.refresh(cycle)
            next_cycle = await rent_service.create_next_cycle(db, cycle)
        else:
            cycle.status = RentCycleStatus.PARTIAL.value
            await db.commit()
            await db.refresh(cycle)
        await db.refresh(payment)
        logger.info("Payment approved successfully.")
        data = await _payment_to_dict(db, payment)
        if next_cycle is not None:
            data["next_cycle"] = await rent_service.serialize_cycle(db, next_cycle)
        return data
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while approving payment: {e}")
        raise Exception(f"Database error while approving payment: {e}")


async def reject_payment(db: AsyncSession, hostel_id: int, payment_id: int, admin_id: int, reason: str) -> dict:
    """Reject a pending payment. The rent cycle is unchanged."""
    try:
        logger.info("Fetching payment from DB")
        result = await db.execute(
            select(Payment)
            .where(Payment.id == payment_id, Payment.hostel_id == hostel_id)
            .with_for_update()
        )
        payment = result.scalars().first()
        if payment is None:
            raise LookupError("Payment not found")
        if payment.status != PaymentStatus.PENDING.value:
            raise ValueError("Payment is not pending")
        payment.status = PaymentStatus.REJECTED.value
        payment.reject_reason = reason
        payment.reviewed_by = admin_id
        payment.reviewed_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(payment)
        logger.info("Payment rejected successfully.")
        return await _payment_to_dict(db, payment)
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while rejecting payment: {e}")
        raise Exception(f"Database error while rejecting payment: {e}")


async def reverse_payment(db: AsyncSession, hostel_id: int, payment_id: int,
                         admin_id: int, reason: str) -> dict:
    """Reverse an approved payment, with a mandatory reason.

    The original payment row is kept (status becomes "reversed") and
    a reversal record links to it. The cycle's paid amount is
    reduced by the payment, so the outstanding balance and the
    dashboard totals come back. One payment can be reversed at most
    once. A next cycle created by the payment is left in place — it
    is a real billing period that has already started.
    """
    try:
        logger.info("Reversing payment")
        if not reason or len(reason.strip()) < 3:
            raise ValueError("A reason is required to reverse a payment")
        result = await db.execute(
            select(Payment)
            .where(Payment.id == payment_id, Payment.hostel_id == hostel_id)
            .with_for_update()
        )
        payment = result.scalars().first()
        if payment is None:
            raise LookupError("Payment not found")
        if payment.status != PaymentStatus.APPROVED.value:
            raise ValueError("Only an approved payment can be reversed")
        result = await db.execute(
            select(PaymentReversal).where(PaymentReversal.payment_id == payment.id)
        )
        if result.scalars().first() is not None:
            raise ValueError("This payment has already been reversed")
        result = await db.execute(select(RentCycle).where(RentCycle.id == payment.rent_cycle_id))
        cycle = result.scalars().first()
        if cycle is None:
            raise LookupError("Rent cycle not found")
        reversal = PaymentReversal(
            payment_id=payment.id,
            hostel_id=hostel_id,
            amount=payment.amount,
            reason=reason.strip(),
            reversed_by=admin_id,
        )
        db.add(reversal)
        payment.status = PaymentStatus.REVERSED.value
        payment.reversed_by = admin_id
        payment.reversed_at = datetime.now(timezone.utc)
        payment.reversal_reason = reason.strip()
        cycle.paid_amount = max(0, cycle.paid_amount - payment.amount)
        adj_total = await rent_service.adjustments_total(db, cycle.id)
        if cycle.paid_amount >= rent_service.adjusted_total(cycle, adj_total):
            cycle.status = RentCycleStatus.PAID.value
        elif cycle.paid_amount > 0:
            cycle.status = RentCycleStatus.PARTIAL.value
        else:
            cycle.status = RentCycleStatus.DUE.value
        await db.commit()
        await db.refresh(payment)
        logger.info("Payment reversed successfully.")
        data = await _payment_to_dict(db, payment)
        data["reversal"] = {
            "id": reversal.id,
            "amount": reversal.amount,
            "reason": reversal.reason,
            "created_at": reversal.created_at.isoformat() if reversal.created_at else None,
        }
        return data
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while reversing payment: {e}")
        raise Exception(f"Database error while reversing payment: {e}")


async def record_payment_by_admin(db: AsyncSession, hostel_id: int, admin_id: int,
                                  resident_id: int, rent_cycle_id: int | None, amount: int,
                                  method: str, payment_date: date | None = None,
                                  transaction_ref: str | None = None,
                                  method_detail: str | None = None,
                                  remarks: str | None = None) -> dict:
    """Record a payment on a resident's behalf (e.g. cash handed over).

    Unlike a resident submission this is created already approved —
    the recording admin is the reviewer. The same guards apply: the
    amount must not exceed the remaining rent (adjustments included),
    and each cycle is updated exactly once in the same transaction,
    so the money can never be counted twice.

    With a rent_cycle_id the whole amount goes to that one cycle.
    Without one the amount is allocated across the resident's open
    cycles, oldest first, one payment row per cycle — so a single
    Rs 20,000 can clear two Rs 8,000 cycles and part-pay a third.
    Any amount above the total outstanding is rejected: advance
    credit is not supported, so overpayment is never allowed.
    """
    try:
        logger.info("Recording payment by admin")
        result = await db.execute(
            select(Resident).where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        if amount <= 0:
            raise ValueError("Amount must be more than zero")
        _validate_method(method, method_detail)
        paid_on = payment_date or date.today()
        targets: list[tuple[RentCycle, int]] = []
        if rent_cycle_id is not None:
            result = await db.execute(
                select(RentCycle).where(RentCycle.id == rent_cycle_id, RentCycle.hostel_id == hostel_id)
            )
            cycle = result.scalars().first()
            if cycle is None:
                raise LookupError("Rent cycle not found")
            if cycle.resident_id != resident.id:
                raise ValueError("This rent cycle belongs to another resident")
            adj_total = await rent_service.adjustments_total(db, cycle.id)
            remaining = rent_service.remaining_amount(cycle, adj_total)
            if remaining <= 0:
                raise ValueError("This rent cycle is already fully paid")
            if amount > remaining:
                raise ValueError("Amount is more than the remaining rent")
            targets.append((cycle, amount))
        else:
            result = await db.execute(
                select(RentCycle)
                .where(RentCycle.resident_id == resident.id)
                .order_by(RentCycle.start_date.asc(), RentCycle.id.asc())
            )
            cycles = result.scalars().all()
            left = amount
            for cycle in cycles:
                if left <= 0:
                    break
                adj_total = await rent_service.adjustments_total(db, cycle.id)
                remaining = rent_service.remaining_amount(cycle, adj_total)
                if remaining <= 0:
                    continue
                take = min(left, remaining)
                targets.append((cycle, take))
                left -= take
            if left > 0:
                raise ValueError("Amount is more than the total outstanding rent")
        payments: list[Payment] = []
        next_cycles = []
        for cycle, part in targets:
            adj_total = await rent_service.adjustments_total(db, cycle.id)
            payment = Payment(
                resident_id=resident.id,
                rent_cycle_id=cycle.id,
                hostel_id=hostel_id,
                amount=part,
                method=method,
                method_detail=(method_detail or "").strip() or None,
                transaction_ref=(transaction_ref or "").strip() or None,
                remarks=(remarks or "").strip() or None,
                source="admin",
                payment_date=paid_on,
                status=PaymentStatus.APPROVED.value,
                reviewed_by=admin_id,
                reviewed_at=datetime.now(timezone.utc),
            )
            db.add(payment)
            await db.flush()
            payment.reference = _reference_for(payment.id, paid_on)
            cycle.paid_amount += part
            payment.balance_after = rent_service.remaining_amount(cycle, adj_total)
            if cycle.paid_amount >= rent_service.adjusted_total(cycle, adj_total):
                cycle.status = RentCycleStatus.PAID.value
            else:
                cycle.status = RentCycleStatus.PARTIAL.value
            payments.append(payment)
        await db.commit()
        for payment in payments:
            await db.refresh(payment)
        # A fully-paid cycle starts its next cycle (after the commit,
        # so the new cycle sees the settled state).
        for cycle, _part in targets:
            if cycle.status == RentCycleStatus.PAID.value:
                nxt = await rent_service.create_next_cycle(db, cycle)
                if nxt is not None:
                    next_cycles.append(await rent_service.serialize_cycle(db, nxt))
        logger.info("Payment recorded by admin successfully.")
        data = {
            "payments": [await _payment_to_dict(db, p) for p in payments],
            "allocated_total": sum(p.amount for p in payments),
        }
        if next_cycles:
            data["next_cycles"] = next_cycles
            if len(next_cycles) == 1:
                # Back-compat with the Phase 7 shape (single cycle).
                data["next_cycle"] = next_cycles[0]
        if len(payments) == 1:
            data.update(data["payments"][0])
        return data
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while recording payment: {e}")
        raise Exception(f"Database error while recording payment: {e}")


async def _current_cycle_row(db: AsyncSession, hostel_id: int, resident: Resident) -> dict | None:
    """Build one due-list row for a resident's open cycles.

    A resident can have several unpaid cycles (continuous-stay
    billing), so the row aggregates all of them: the total remaining
    is the sum, the due date is the earliest open one, and the status
    reflects the worst open cycle — an overdue cycle is never hidden
    behind a newer one that is still upcoming.
    """
    try:
        logger.info("Fetching current cycle from DB for due list")
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.resident_id == resident.id)
            .order_by(RentCycle.start_date.asc(), RentCycle.id.asc())
        )
        cycles = result.scalars().all()
        if not cycles:
            return None
        duration, grace = await _hostel_settings(db, hostel_id)
        serialized = [await rent_service.serialize_cycle(db, c) for c in cycles]
        open_cycles = [s for s in serialized if s["remaining"] > 0]
        if not open_cycles:
            return None
        oldest = open_cycles[0]
        total_remaining = sum(s["remaining"] for s in open_cycles)
        total_payable = sum(s["adjusted_total"] for s in open_cycles)
        total_paid = sum(s["paid_amount"] for s in open_cycles)
        any_overdue = any(s["is_overdue"] for s in open_cycles)
        any_partial = any(s["is_partial"] for s in open_cycles)
        today = date.today()
        due_soon = (
            not any_overdue
            and any(
                (date.fromisoformat(s["due_date"]) - today).days <= rent_service.DUE_SOON_DAYS
                for s in open_cycles
            )
        )
        if any_overdue:
            status = RentCycleStatus.OVERDUE.value
        elif due_soon:
            status = "due_soon"
        elif any_partial:
            status = RentCycleStatus.PARTIAL.value
        else:
            status = oldest["status"]
        result = await db.execute(select(User).where(User.id == resident.user_id))
        user = result.scalars().first()
        message = (
            f"Assalam-o-Alaikum {user.full_name if user else ''}, "
            f"aapka hostel rent Rs {total_remaining} due hai, "
            f"due date {oldest['due_date']} hai. "
            "Please jald pay kar dein."
        )
        row = {
            "resident_id": resident.id,
            "full_name": user.full_name if user else "",
            "phone": user.phone if user else "",
            "guardian_phone": resident.guardian_phone,
            "monthly_rent": resident.monthly_rent,
            "extras_total": 0,
            "monthly_total": resident.monthly_rent,
            "extras": [],
            "cycle": oldest,
            "remaining": total_remaining,
            "total_payable": total_payable,
            "total_paid": total_paid,
            "open_cycles_count": len(open_cycles),
            "has_partial": any_partial,
            "status": status,
            "whatsapp_url": whatsapp_url(user.phone if user else "", message),
        }
        from app.services.admin import extra_charge_service

        _extras = await extra_charge_service.list_extras(db, hostel_id, resident.id)
        row["extras"] = _extras
        row["extras_total"] = sum(e["monthly_amount"] for e in _extras if e["is_active"])
        row["monthly_total"] = resident.monthly_rent + row["extras_total"]
        row.update(await _room_info(db, resident))
        logger.info("Due list row built successfully.")
        return row
    except Exception as e:
        logger.error(f"Database error while building due list row: {e}")
        raise Exception(f"Database error while building due list row: {e}")


async def get_due_list(db: AsyncSession, hostel_id: int, status_filter: str = "all") -> list[dict]:
    """Return residents with an open rent cycle.

    Args:
        db: Async database session.
        hostel_id: Admin's hostel.
        status_filter: "due", "overdue", "due_soon", "partial",
            "upcoming", "paid" or "all". Overdue matches any unpaid
            cycle past its deadline — including partially paid ones,
            so a partial payment never hides overdue.

    Returns:
        One row per resident with an unpaid cycle, filtered by status.
    """
    try:
        logger.info("Fetching due list from DB")
        if status_filter not in ("due", "overdue", "due_soon", "partial", "upcoming", "paid", "all"):
            raise ValueError("Invalid status filter")
        # Catch-up first, so a resident whose next cycle started while
        # the server was down shows up here with the right balance.
        await rent_service.ensure_cycles(db, hostel_id)
        result = await db.execute(
            select(Resident).where(Resident.hostel_id == hostel_id, Resident.status == "active")
        )
        residents = result.scalars().all()
        rows: list[dict] = []
        for resident in residents:
            row = await _current_cycle_row(db, hostel_id, resident)
            if row is None:
                continue
            if row["remaining"] <= 0:
                continue
            cycle = row["cycle"]
            if status_filter == "overdue" and row["status"] != RentCycleStatus.OVERDUE.value:
                continue
            if status_filter == "due_soon" and row["status"] != "due_soon":
                continue
            if status_filter == "due" and row["status"] == RentCycleStatus.OVERDUE.value:
                continue
            if status_filter == "partial" and not row["has_partial"]:
                continue
            if status_filter == "upcoming" and cycle["timing_status"] != "upcoming":
                continue
            if status_filter == "paid":
                continue
            rows.append(row)
        rows.sort(key=lambda r: r["cycle"]["due_date"])
        logger.info("Due list fetched successfully.")
        return rows
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching due list: {e}")
        raise Exception(f"Database error while fetching due list: {e}")


async def get_paid_list(db: AsyncSession, hostel_id: int) -> list[dict]:
    """Return fully-paid cycles in the admin's hostel, newest first."""
    try:
        logger.info("Fetching paid list from DB")
        result = await db.execute(
            select(RentCycle)
            .where(RentCycle.hostel_id == hostel_id)
            .order_by(RentCycle.due_date.desc(), RentCycle.id.desc())
        )
        cycles = result.scalars().all()
        rows: list[dict] = []
        for cycle in cycles:
            adj_total = await rent_service.adjustments_total(db, cycle.id)
            if cycle.paid_amount < rent_service.adjusted_total(cycle, adj_total):
                continue
            result = await db.execute(select(Resident).where(Resident.id == cycle.resident_id))
            resident = result.scalars().first()
            if resident is None:
                continue
            result = await db.execute(select(User).where(User.id == resident.user_id))
            user = result.scalars().first()
            row = {
                "resident_id": resident.id,
                "full_name": user.full_name if user else "",
                "phone": user.phone if user else "",
                "monthly_rent": resident.monthly_rent,
                "extras_total": max(0, cycle.total_amount - resident.monthly_rent),
                "monthly_total": cycle.total_amount,
                "cycle": await rent_service.serialize_cycle(db, cycle),
            }
            row.update(await _room_info(db, resident))
            rows.append(row)
        logger.info("Paid list fetched successfully.")
        return rows
    except Exception as e:
        logger.error(f"Database error while fetching paid list: {e}")
        raise Exception(f"Database error while fetching paid list: {e}")


async def get_payments_summary(db: AsyncSession, hostel_id: int,
                               date_from: date, date_to: date) -> dict:
    """Period totals for the Payments KPI cards.

    The period is defined by payment date (money received in the
    period). Collected counts approved payments only — pending and
    rejected money never appears as collected.
    """
    try:
        logger.info("Fetching payments summary from DB")
        result = await db.execute(
            select(Payment).where(
                Payment.hostel_id == hostel_id,
                Payment.payment_date >= date_from,
                Payment.payment_date <= date_to,
            )
        )
        payments = result.scalars().all()
        total_collected = 0
        approved_count = 0
        approved_amount = 0
        pending_count = 0
        pending_amount = 0
        rejected_count = 0
        rejected_amount = 0
        reversed_count = 0
        reversed_amount = 0
        for p in payments:
            if p.status == PaymentStatus.APPROVED.value:
                total_collected += p.amount
                approved_count += 1
                approved_amount += p.amount
            elif p.status == PaymentStatus.PENDING.value:
                pending_count += 1
                pending_amount += p.amount
            elif p.status == PaymentStatus.REJECTED.value:
                rejected_count += 1
                rejected_amount += p.amount
            elif p.status == PaymentStatus.REVERSED.value:
                reversed_count += 1
                reversed_amount += p.amount
        logger.info("Payments summary fetched successfully.")
        return {
            "period": {"from": date_from.isoformat(), "to": date_to.isoformat()},
            "total_collected": total_collected,
            "approved_count": approved_count,
            "approved_amount": approved_amount,
            "pending_count": pending_count,
            "pending_amount": pending_amount,
            "rejected_count": rejected_count,
            "rejected_amount": rejected_amount,
            "reversed_count": reversed_count,
            "reversed_amount": reversed_amount,
            "payments_count": len(payments),
        }
    except Exception as e:
        logger.error(f"Database error while fetching payments summary: {e}")
        raise Exception(f"Database error while fetching payments summary: {e}")


async def get_receipt_data(db: AsyncSession, hostel_id: int, payment_id: int) -> dict:
    """Everything a receipt needs for one payment."""
    try:
        logger.info("Fetching receipt data from DB")
        result = await db.execute(
            select(Payment).where(Payment.id == payment_id, Payment.hostel_id == hostel_id)
        )
        payment = result.scalars().first()
        if payment is None:
            raise LookupError("Payment not found")
        result = await db.execute(select(Hostel).where(Hostel.id == hostel_id))
        hostel = result.scalars().first()
        result = await db.execute(select(Resident).where(Resident.id == payment.resident_id))
        resident = result.scalars().first()
        user = None
        if resident:
            result = await db.execute(select(User).where(User.id == resident.user_id))
            user = result.scalars().first()
        cycle = None
        if payment.rent_cycle_id:
            result = await db.execute(select(RentCycle).where(RentCycle.id == payment.rent_cycle_id))
            cycle = result.scalars().first()
        recorder = None
        if payment.reviewed_by:
            result = await db.execute(select(User).where(User.id == payment.reviewed_by))
            recorder = result.scalars().first()
        accommodation = await _room_info(db, resident) if resident is not None else {}
        # Remaining balance at the time of payment: the figure stored
        # when the payment was approved; for older rows (before this
        # field existed) fall back to the cycle's current remaining.
        remaining = payment.balance_after
        if remaining is None and cycle is not None:
            adj_total = await rent_service.adjustments_total(db, cycle.id)
            remaining = rent_service.remaining_amount(cycle, adj_total)
        logger.info("Receipt data fetched successfully.")
        return {
            "reference": payment.reference or f"PAY-{payment.id:06d}",
            "status": payment.status,
            "hostel_name": hostel.name if hostel else "Taqwa Boys Hostel",
            "hostel_address": hostel.address if hostel else None,
            "hostel_phone": hostel.contact_phone if hostel else None,
            "resident_name": user.full_name if user else "",
            "resident_phone": user.phone if user else "",
            "building_name": accommodation.get("building_name"),
            "room_number": accommodation.get("room_number"),
            "seat_label": accommodation.get("seat_label"),
            "payment_date": payment.payment_date.isoformat() if payment.payment_date else None,
            "method": payment.method,
            "method_detail": payment.method_detail,
            "transaction_ref": payment.transaction_ref,
            "amount": payment.amount,
            "cycle_start": cycle.start_date.isoformat() if cycle else None,
            "cycle_due": cycle.due_date.isoformat() if cycle else None,
            "remaining_balance": remaining,
            "recorded_by": recorder.full_name if recorder else None,
            "source": payment.source,
            "reversal_reason": payment.reversal_reason,
        }
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching receipt data: {e}")
        raise Exception(f"Database error while fetching receipt data: {e}")


async def get_rent_counts(db: AsyncSession, hostel_id: int) -> dict:
    """Return paid-this-month, due and overdue counts for the dashboard."""
    try:
        logger.info("Fetching rent counts from DB")
        today = date.today()
        duration, grace = await _hostel_settings(db, hostel_id)
        result = await db.execute(select(RentCycle).where(RentCycle.hostel_id == hostel_id))
        cycles = result.scalars().all()
        due_count = 0
        overdue_count = 0
        for cycle in cycles:
            adj_total = await rent_service.adjustments_total(db, cycle.id)
            status = rent_service.effective_status(cycle, grace, today, adj_total)
            if cycle.paid_amount >= rent_service.adjusted_total(cycle, adj_total):
                continue
            if status == RentCycleStatus.OVERDUE.value:
                overdue_count += 1
            else:
                due_count += 1
        month_start = today.replace(day=1)
        result = await db.execute(
            select(Payment).where(
                Payment.hostel_id == hostel_id,
                Payment.status == PaymentStatus.APPROVED.value,
            )
        )
        approved = result.scalars().all()
        paid_this_month = 0
        paid_amount_this_month = 0
        for payment in approved:
            paid_on = payment.payment_date or (payment.created_at.date() if payment.created_at else None)
            if paid_on is not None and paid_on >= month_start:
                paid_this_month += 1
                paid_amount_this_month += payment.amount
        logger.info("Rent counts fetched successfully.")
        return {
            "paid_this_month": paid_this_month,
            "paid_amount_this_month": paid_amount_this_month,
            "due_count": due_count,
            "overdue_count": overdue_count,
        }
    except Exception as e:
        logger.error(f"Database error while fetching rent counts: {e}")
        raise Exception(f"Database error while fetching rent counts: {e}")
