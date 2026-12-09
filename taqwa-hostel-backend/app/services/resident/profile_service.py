"""Resident profile logic: a resident sees ONLY their own record.

Every query is filtered by the resident's own user id from the JWT.
Any other id passed by the client is ignored.
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.models.building import Building, Portion
from app.models.hostel import Hostel
from app.models.resident import Resident
from app.models.room import ROOM_SEAT_COUNT, Room, Seat
from app.models.transfer import ResidentTransfer
from app.models.user import User
from app.utils.date_utils import next_due_date

logger = get_logger(__name__)


async def _resident_for_user(db: AsyncSession, user: User) -> Resident | None:
    """Return the resident row for this login user, or None."""
    try:
        logger.info("Fetching resident from DB")
        result = await db.execute(select(Resident).where(Resident.user_id == user.id))
        resident = result.scalars().first()
        logger.info("Resident fetched successfully.")
        return resident
    except Exception as e:
        logger.error(f"Database error while fetching resident: {e}")
        raise Exception(f"Database error while fetching resident: {e}")


async def get_me(db: AsyncSession, user: User) -> dict:
    """Return the logged-in resident's own profile (or admin's info)."""
    try:
        logger.info("Fetching profile from DB")
        resident = await _resident_for_user(db, user)
        data = {
            "user_id": user.id,
            "hostel_id": user.hostel_id,
            "role": user.role,
            "full_name": user.full_name,
            "phone": user.phone,
        }
        if resident:
            data["resident_id"] = resident.id
            data["start_date"] = str(resident.start_date)
            data["monthly_rent"] = resident.monthly_rent
            data["security_paid"] = resident.security_paid
            data["father_name"] = resident.father_name
            data["guardian_name"] = resident.guardian_name
            data["guardian_phone"] = resident.guardian_phone
            data["cnic_number"] = resident.cnic_number
            data["status"] = resident.status
            data["notice_date"] = resident.notice_date.isoformat() if resident.notice_date else None
            data["expected_checkout_date"] = (
                resident.expected_checkout_date.isoformat() if resident.expected_checkout_date else None
            )
            data["checkout_date"] = resident.checkout_date.isoformat() if resident.checkout_date else None
        logger.info("Profile fetched successfully.")
        return data
    except Exception as e:
        logger.error(f"Database error while fetching profile: {e}")
        raise Exception(f"Database error while fetching profile: {e}")


async def get_my_room(db: AsyncSession, user: User) -> dict:
    """Return the resident's own room. No other resident is visible."""
    try:
        logger.info("Fetching resident room from DB")
        resident = await _resident_for_user(db, user)
        if resident is None:
            raise LookupError("Resident profile not found")
        result = await db.execute(select(Hostel).where(Hostel.id == user.hostel_id))
        hostel = result.scalars().first()
        duration = hostel.rent_duration_days if hostel else 30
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
        logger.info("Resident viewed own room successfully.")
        from app.services.admin import extra_charge_service

        extras = await extra_charge_service.list_extras(db, user.hostel_id, resident.id)
        extras_total = sum(e["monthly_amount"] for e in extras if e["is_active"])
        seat_count = None
        if room:
            seat_count = room.seat_count or ROOM_SEAT_COUNT.get(room.room_type)
        transfers = await list_transfers(db, resident.id)
        return {
            "full_name": user.full_name,
            "hostel_name": hostel.name if hostel else None,
            "building_name": building.name if building else None,
            "portion_name": portion_name,
            "room_number": room.room_number if room else None,
            "seat_label": seat.seat_label if seat else None,
            "seat_count": seat_count,
            "monthly_rent": resident.monthly_rent,
            "extras": extras,
            "extras_total": extras_total,
            "monthly_total": resident.monthly_rent + extras_total,
            "start_date": resident.start_date.isoformat(),
            "next_due_date": next_due_date(resident.start_date, duration).isoformat(),
            "security_paid": resident.security_paid,
            "status": resident.status,
            "notice_date": resident.notice_date.isoformat() if resident.notice_date else None,
            "expected_checkout_date": (
                resident.expected_checkout_date.isoformat() if resident.expected_checkout_date else None
            ),
            "checkout_date": resident.checkout_date.isoformat() if resident.checkout_date else None,
            "transfers": transfers,
        }
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching resident room: {e}")
        raise Exception(f"Database error while fetching resident room: {e}")


async def list_transfers(db: AsyncSession, resident_id: int) -> list[dict]:
    """Transfer history for one resident, newest first."""
    try:
        logger.info("Fetching transfer history from DB")
        result = await db.execute(
            select(ResidentTransfer)
            .where(ResidentTransfer.resident_id == resident_id)
            .order_by(ResidentTransfer.created_at.desc(), ResidentTransfer.id.desc())
        )
        rows = result.scalars().all()
        logger.info("Transfer history fetched successfully.")
        return [
            {
                "id": r.id,
                "from_building_name": r.from_building_name,
                "from_room_number": r.from_room_number,
                "from_seat_label": r.from_seat_label,
                "to_building_name": r.to_building_name,
                "to_room_number": r.to_room_number,
                "to_seat_label": r.to_seat_label,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    except Exception as e:
        logger.error(f"Database error while fetching transfer history: {e}")
        raise Exception(f"Database error while fetching transfer history: {e}")


async def update_guardian_phone(db: AsyncSession, user: User, guardian_phone: str) -> dict:
    """Update only the resident's own guardian phone (low-risk direct edit)."""
    try:
        logger.info("Fetching resident from DB for guardian phone update")
        resident = await _resident_for_user(db, user)
        if resident is None:
            raise LookupError("Resident profile not found")
        resident.guardian_phone = guardian_phone
        await db.commit()
        logger.info("Resident updated guardian phone successfully.")
        return {"guardian_phone": guardian_phone}
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while updating guardian phone: {e}")
        raise Exception(f"Database error while updating guardian phone: {e}")
