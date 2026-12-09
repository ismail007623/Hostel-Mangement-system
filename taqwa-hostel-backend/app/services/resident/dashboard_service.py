"""Resident dashboard: one call for the portal home page.

Everything comes from the backend — the frontend never sums cycles
or payments itself. The resident id is always taken from the JWT.
"""

from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.models.hostel import Hostel
from app.models.resident import Resident
from app.models.user import User
from app.services.admin import payment_service
from app.services.resident import profile_service, rent_service

logger = get_logger(__name__)


async def get_dashboard(db: AsyncSession, user: User) -> dict:
    """Return the resident's dashboard: room, rent totals, status,
    pending payments, and the hostel contact for the WhatsApp action.
    """
    try:
        logger.info("Fetching resident dashboard from DB")
        result = await db.execute(select(Resident).where(Resident.user_id == user.id))
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident profile not found")
        # Continuous billing: create any cycles that started while
        # the server was down before reading the totals.
        await rent_service.ensure_cycles_for_resident(db, resident)
        room = await profile_service.get_my_room(db, user)
        ledger = await rent_service.get_resident_ledger(db, user.hostel_id, resident.id)
        payments = await payment_service.list_payments_for_resident(db, resident.id)
        pending = [p for p in payments if p["status"] == "pending"]
        approved = [p for p in payments if p["status"] == "approved"]
        open_cycles = [c for c in ledger["cycles"] if c["remaining"] > 0]
        next_due = None
        if open_cycles:
            next_due = min(c["due_date"] for c in open_cycles)
        result = await db.execute(select(Hostel).where(Hostel.id == user.hostel_id))
        hostel = result.scalars().first()
        notice_remaining_days = None
        if resident.status == "on_notice" and resident.expected_checkout_date:
            notice_remaining_days = (resident.expected_checkout_date - date.today()).days
        logger.info("Resident dashboard fetched successfully.")
        return {
            "full_name": user.full_name,
            "phone": user.phone,
            "status": resident.status,
            "notice_date": resident.notice_date.isoformat() if resident.notice_date else None,
            "expected_checkout_date": (
                resident.expected_checkout_date.isoformat() if resident.expected_checkout_date else None
            ),
            "notice_remaining_days": notice_remaining_days,
            "checkout_date": resident.checkout_date.isoformat() if resident.checkout_date else None,
            "room": {
                "hostel_name": room.get("hostel_name"),
                "building_name": room.get("building_name"),
                "room_number": room.get("room_number"),
                "seat_label": room.get("seat_label"),
                "seat_count": room.get("seat_count"),
            },
            "monthly_total": room.get("monthly_total") or resident.monthly_rent,
            "monthly_rent": resident.monthly_rent,
            "outstanding": ledger["total_outstanding"],
            "total_paid": ledger["total_paid"],
            "total_expected": ledger["total_expected"],
            "previous_unpaid": ledger["previous_unpaid"],
            "open_cycles_count": ledger["open_cycles_count"],
            "next_due_date": next_due,
            "security_paid": resident.security_paid,
            "pending_payments_count": len(pending),
            "pending_payments_amount": sum(p["amount"] for p in pending),
            "latest_approved_payment": (
                {"id": approved[0]["id"], "reference": approved[0].get("reference")}
                if approved
                else None
            ),
            "hostel": {
                "name": hostel.name if hostel else None,
                "contact_phone": hostel.contact_phone if hostel else None,
                "whatsapp_number": hostel.whatsapp_number if hostel else None,
            },
        }
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching resident dashboard: {e}")
        raise Exception(f"Database error while fetching resident dashboard: {e}")
