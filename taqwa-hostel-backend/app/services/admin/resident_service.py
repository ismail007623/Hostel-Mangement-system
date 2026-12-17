"""Admin resident logic: manual add, list, person card, applications.

The person card's next due date is start date + rent duration
(30 days by default, from the hostel settings row).
"""

import secrets
from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.core.security import hash_password
from app.models.building import Building, Portion
from app.models.hostel import Hostel
from app.models.resident import Application, ApplicationStatus, Resident
from app.models.room import Room, Seat, SeatStatus
from app.models.transfer import ResidentTransfer
from app.models.user import User, UserRole
from app.schemas.admin.resident import ResidentCreate, ResidentUpdate
from app.schemas.public.apply import InviteCreate, OnboardingRequest
from app.services.resident import rent_service
from app.utils.date_utils import next_due_date

logger = get_logger(__name__)

# An invite link stays usable this long after creation. No column is
# needed: expiry is always created_at + this many days.
INVITE_VALID_DAYS = 7


def _invite_expires_at(created_at) -> datetime | None:
    """Expiry of an invite created at `created_at` (or None)."""
    if created_at is None:
        return None
    if created_at.tzinfo is None:
        created_at = created_at.replace(tzinfo=timezone.utc)
    return created_at + timedelta(days=INVITE_VALID_DAYS)


def _invite_expired(created_at) -> bool:
    """True when an invite created at `created_at` is past its life."""
    expires = _invite_expires_at(created_at)
    return expires is not None and datetime.now(timezone.utc) > expires


async def _due_for(db: AsyncSession, hostel_id: int, start: date) -> date:
    """Return next due date using the hostel's rent duration."""
    try:
        logger.info("Fetching hostel from DB for due date")
        result = await db.execute(select(Hostel).where(Hostel.id == hostel_id))
        hostel = result.scalars().first()
        duration = hostel.rent_duration_days if hostel else 30
        logger.info("Due date calculated successfully.")
        return next_due_date(start, duration)
    except Exception as e:
        logger.error(f"Database error while calculating due date: {e}")
        raise Exception(f"Database error while calculating due date: {e}")


async def _person_card(db: AsyncSession, hostel_id: int, resident: Resident) -> dict:
    """Build the full person card for one resident."""
    try:
        logger.info("Fetching person card data from DB")
        result = await db.execute(select(User).where(User.id == resident.user_id))
        user = result.scalars().first()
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
        logger.info("Person card fetched successfully.")
        from app.services.admin import extra_charge_service

        extras = await extra_charge_service.list_extras(db, hostel_id, resident.id)
        extras_total = sum(e["monthly_amount"] for e in extras if e["is_active"])
        return {
            "id": resident.id,
            "full_name": user.full_name if user else "",
            "father_name": resident.father_name,
            "phone": user.phone if user else "",
            "guardian_phone": resident.guardian_phone,
            "cnic_number": resident.cnic_number,
            "start_date": resident.start_date.isoformat(),
            "next_due_date": (await _due_for(db, hostel_id, resident.start_date)).isoformat(),
            "monthly_rent": resident.monthly_rent,
            "extras": extras,
            "extras_total": extras_total,
            "monthly_total": resident.monthly_rent + extras_total,
            "security_paid": resident.security_paid,
            "status": resident.status,
            "seat_id": resident.seat_id,
            "building_name": building.name if building else None,
            "portion_name": portion_name,
            "room_number": room.room_number if room else None,
            "seat_label": seat.seat_label if seat else None,
        }
    except Exception as e:
        logger.error(f"Database error while fetching person card: {e}")
        raise Exception(f"Database error while fetching person card: {e}")


async def _seat_location(db: AsyncSession, seat_id: int) -> tuple[str | None, str | None, str | None]:
    """(building name, room number, seat label) for a seat id."""
    try:
        result = await db.execute(select(Seat).where(Seat.id == seat_id))
        seat = result.scalars().first()
        if seat is None:
            return (None, None, None)
        result = await db.execute(select(Room).where(Room.id == seat.room_id))
        room = result.scalars().first()
        if room is None:
            return (None, None, seat.seat_label)
        result = await db.execute(select(Building).where(Building.id == room.building_id))
        building = result.scalars().first()
        return (
            building.name if building else None,
            room.room_number,
            seat.seat_label,
        )
    except Exception as e:
        logger.error(f"Database error while fetching seat location: {e}")
        raise Exception(f"Database error while fetching seat location: {e}")


async def _summary(db: AsyncSession, hostel_id: int, resident: Resident) -> dict:
    """Build the short resident row for list views."""
    try:
        logger.info("Fetching resident summary from DB")
        result = await db.execute(select(User).where(User.id == resident.user_id))
        user = result.scalars().first()
        logger.info("Resident summary fetched successfully.")
        from app.services.admin import extra_charge_service

        extras_total = await extra_charge_service.active_extras_total(db, resident.id)
        return {
            "id": resident.id,
            "full_name": user.full_name if user else "",
            "phone": user.phone if user else "",
            "cnic_number": resident.cnic_number,
            "monthly_rent": resident.monthly_rent,
            "extras_total": extras_total,
            "monthly_total": resident.monthly_rent + extras_total,
            "security_paid": resident.security_paid,
            "start_date": resident.start_date.isoformat(),
            "next_due_date": (await _due_for(db, hostel_id, resident.start_date)).isoformat(),
            "status": resident.status,
            "seat_id": resident.seat_id,
        }
    except Exception as e:
        logger.error(f"Database error while fetching resident summary: {e}")
        raise Exception(f"Database error while fetching resident summary: {e}")


async def _get_vacant_seat_in_hostel(db: AsyncSession, hostel_id: int, seat_id: int) -> tuple[Seat, Room, Building]:
    """Return (seat, room, building) when the seat is vacant in this hostel.

    Raises:
        ValueError: When the seat is missing, taken, or in another hostel.
    """
    try:
        logger.info("Fetching seat from DB")
        # Row lock: on Postgres this blocks a second assignment to the
        # same seat until this transaction commits, so two admins can
        # never book one seat twice. (SQLite ignores FOR UPDATE, and
        # serialises writers anyway, so this stays safe in tests.)
        result = await db.execute(select(Seat).where(Seat.id == seat_id).with_for_update())
        seat = result.scalars().first()
        if seat is None or seat.status != SeatStatus.VACANT.value:
            raise ValueError("Seat is not vacant")
        result = await db.execute(select(Room).where(Room.id == seat.room_id))
        room = result.scalars().first()
        result = await db.execute(select(Building).where(Building.id == room.building_id)) if room else None
        building = result.scalars().first() if result is not None else None
        if building is None or building.hostel_id != hostel_id:
            raise ValueError("Seat is not in this hostel")
        logger.info("Seat fetched successfully.")
        return seat, room, building
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching seat: {e}")
        raise Exception(f"Database error while fetching seat: {e}")


async def create_resident_manual(db: AsyncSession, hostel_id: int, payload: ResidentCreate) -> dict:
    """Create an active resident directly (admin walk-in add).

    Validates that the phone and CNIC are not already used and that
    the chosen seat is vacant, then marks it occupied.
    """
    try:
        logger.info("Fetching user from DB for manual resident")
        result = await db.execute(select(User).where(User.phone == payload.phone))
        if result.scalars().first():
            raise ValueError("Phone already registered")
        result = await db.execute(select(Resident).where(Resident.cnic_number == payload.cnic_number))
        if result.scalars().first():
            raise ValueError("CNIC already registered")
        result = await db.execute(select(Application).where(Application.cnic_number == payload.cnic_number))
        if result.scalars().first():
            raise ValueError("CNIC already registered")
        seat, room, building = await _get_vacant_seat_in_hostel(db, hostel_id, payload.seat_id)
        user = User(
            hostel_id=hostel_id,
            role=UserRole.RESIDENT.value,
            full_name=payload.full_name,
            phone=payload.phone,
            password_hash=hash_password(payload.password),
            is_active=True,
        )
        db.add(user)
        await db.flush()
        resident = Resident(
            user_id=user.id,
            hostel_id=hostel_id,
            seat_id=seat.id,
            father_name=payload.father_name,
            guardian_phone=payload.guardian_phone,
            cnic_number=payload.cnic_number,
            start_date=payload.start_date,
            monthly_rent=payload.monthly_rent,
            security_paid=payload.security_paid,
            status="active",
        )
        db.add(resident)
        seat.status = SeatStatus.OCCUPIED.value
        await db.commit()
        await db.refresh(resident)
        from app.services.admin import extra_charge_service

        # Extras BEFORE the first cycle, so its total includes them.
        await extra_charge_service.create_extras_for_resident(db, resident.id, payload.extras)
        await db.commit()
        await rent_service.create_first_cycle(db, resident)
        logger.info("Resident created successfully.")
        return await _summary(db, hostel_id, resident)
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while creating resident: {e}")
        raise Exception(f"Database error while creating resident: {e}")


async def transfer_resident(db: AsyncSession, hostel_id: int, resident_id: int, seat_id: int, admin_id: int | None = None) -> dict:
    """Move an active resident to another seat, in one transaction.

    The target seat is locked and must be vacant; the old seat becomes
    vacant. Rent cycles and payments belong to the resident, so their
    history is untouched — only the seat changes. The resident row is
    locked too, so two transfers of the same resident cannot race.
    """
    try:
        logger.info("Fetching resident from DB for transfer")
        result = await db.execute(
            select(Resident)
            .where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
            .with_for_update()
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        if resident.status != "active":
            raise ValueError("Only an active resident can be moved")
        if resident.seat_id == seat_id:
            raise ValueError("Resident is already on this seat")
        seat, room, building = await _get_vacant_seat_in_hostel(db, hostel_id, seat_id)
        # Capture the old seat's labels before moving, for the
        # transfer history the resident portal shows.
        old_location = (None, None, None)
        if resident.seat_id is not None:
            old_location = await _seat_location(db, resident.seat_id)
        if resident.seat_id is not None:
            result = await db.execute(
                select(Seat).where(Seat.id == resident.seat_id).with_for_update()
            )
            old = result.scalars().first()
            if old is not None and old.status == SeatStatus.OCCUPIED.value:
                old.status = SeatStatus.VACANT.value
        resident.seat_id = seat.id
        seat.status = SeatStatus.OCCUPIED.value
        db.add(
            ResidentTransfer(
                resident_id=resident.id,
                hostel_id=hostel_id,
                from_building_name=old_location[0],
                from_room_number=old_location[1],
                from_seat_label=old_location[2],
                to_building_name=building.name if building else None,
                to_room_number=room.room_number if room else None,
                to_seat_label=seat.seat_label,
                transferred_by=admin_id,
            )
        )
        await db.commit()
        logger.info("Resident transferred successfully.")
        return await _person_card(db, hostel_id, resident)
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while transferring resident: {e}")
        raise Exception(f"Database error while transferring resident: {e}")


async def list_residents(
    db: AsyncSession, hostel_id: int, page: int = 1, page_size: int = 20, search: str | None = None
) -> dict:
    """List residents in the admin's hostel, paginated.

    ``search`` matches name, phone AND CNIC (case-insensitive,
    partial match). Returns items + total / page / page_size / pages.
    """
    try:
        logger.info("Fetching residents from DB")
        from sqlalchemy import func, or_

        from app.services.admin import extra_charge_service  # noqa: F401  (kept for symmetry)

        page = max(1, page)
        page_size = min(100, max(1, page_size))
        stmt = select(Resident).where(Resident.hostel_id == hostel_id)
        count_stmt = select(func.count()).select_from(Resident).where(Resident.hostel_id == hostel_id)
        if search:
            term = f"%{search.strip().lower()}%"
            # Name lives on User, phone on User, CNIC on Resident.
            user_ids = (
                await db.execute(
                    select(User.id).where(
                        or_(
                            func.lower(User.full_name).like(term),
                            func.lower(User.phone).like(term),
                        )
                    )
                )
            ).scalars().all()
            stmt = stmt.where(
                or_(
                    Resident.user_id.in_(user_ids) if user_ids else False,
                    func.lower(Resident.cnic_number).like(term),
                )
            )
            count_stmt = select(func.count()).select_from(Resident).where(
                Resident.hostel_id == hostel_id,
                or_(
                    Resident.user_id.in_(user_ids) if user_ids else False,
                    func.lower(Resident.cnic_number).like(term),
                ),
            )
        total = (await db.execute(count_stmt)).scalar() or 0
        result = await db.execute(
            stmt.order_by(Resident.id.asc()).offset((page - 1) * page_size).limit(page_size)
        )
        rows = result.scalars().all()
        out = []
        for r in rows:
            out.append(await _summary(db, hostel_id, r))
        pages = (total + page_size - 1) // page_size if total else 0
        logger.info("Residents fetched successfully.")
        return {"items": out, "total": total, "page": page, "page_size": page_size, "pages": pages}
    except Exception as e:
        logger.error(f"Database error while fetching residents: {e}")
        raise Exception(f"Database error while fetching residents: {e}")


async def export_residents_csv(db: AsyncSession, hostel_id: int, search: str | None = None) -> str:
    """Build the residents CSV export (same search filter as the list).

    Columns: name, father name, phone, CNIC, room, seat, base rent,
    extras, total, due date, status.
    """
    import csv
    import io

    try:
        logger.info("Building residents CSV export")
        page_data = await list_residents(db, hostel_id, page=1, page_size=10000, search=search)
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(
            ["name", "father_name", "phone", "cnic", "room", "seat", "base_rent", "extras", "total", "due_date", "status"]
        )
        for row in page_data["items"]:
            card = await get_resident(db, hostel_id, row["id"])
            extras_text = "; ".join(
                f"{e['name']} {e['monthly_amount']}" for e in card.get("extras", []) if e["is_active"]
            )
            writer.writerow(
                [
                    card["full_name"],
                    card["father_name"],
                    card["phone"],
                    card["cnic_number"],
                    card.get("room_number") or "",
                    card.get("seat_label") or "",
                    card["monthly_rent"],
                    extras_text,
                    card["monthly_total"],
                    card["next_due_date"],
                    card["status"],
                ]
            )
        logger.info("Residents CSV export built successfully.")
        return out.getvalue()
    except Exception as e:
        logger.error(f"Database error while building residents export: {e}")
        raise Exception(f"Database error while building residents export: {e}")


async def get_resident(db: AsyncSession, hostel_id: int, resident_id: int) -> dict:
    """Return the person card for one resident (admin only)."""
    try:
        logger.info("Fetching resident from DB")
        result = await db.execute(
            select(Resident).where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        logger.info("Resident fetched successfully.")
        return await _person_card(db, hostel_id, resident)
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching resident: {e}")
        raise Exception(f"Database error while fetching resident: {e}")


async def update_resident(
    db: AsyncSession,
    hostel_id: int,
    resident_id: int,
    payload: ResidentUpdate,
    admin_id: int | None = None,
) -> dict:
    """Update resident profile fields; optionally change seat or password."""
    try:
        logger.info("Updating resident in DB")
        result = await db.execute(
            select(Resident)
            .where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
            .with_for_update()
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        if resident.status == "checked_out":
            raise ValueError("Checked-out residents cannot be edited")

        result = await db.execute(select(User).where(User.id == resident.user_id).with_for_update())
        user = result.scalars().first()
        if user is None:
            raise LookupError("Resident user not found")

        # Phone uniqueness (exclude this user).
        result = await db.execute(select(User).where(User.phone == payload.phone, User.id != user.id))
        if result.scalars().first():
            raise ValueError("Phone already registered")

        # CNIC uniqueness (exclude this resident).
        result = await db.execute(
            select(Resident).where(
                Resident.cnic_number == payload.cnic_number,
                Resident.id != resident.id,
            )
        )
        if result.scalars().first():
            raise ValueError("CNIC already registered")

        user.full_name = payload.full_name
        user.phone = payload.phone
        if payload.password:
            user.password_hash = hash_password(payload.password)

        resident.father_name = payload.father_name
        resident.guardian_phone = payload.guardian_phone
        resident.cnic_number = payload.cnic_number
        resident.start_date = payload.start_date
        resident.monthly_rent = payload.monthly_rent
        resident.security_paid = payload.security_paid

        # Seat change = same rules as transfer (only when different + vacant).
        if payload.seat_id is not None and payload.seat_id != resident.seat_id:
            if resident.status != "active":
                raise ValueError("Only an active resident can be moved")
            seat, room, building = await _get_vacant_seat_in_hostel(db, hostel_id, payload.seat_id)
            old_location = (None, None, None)
            if resident.seat_id is not None:
                old_location = await _seat_location(db, resident.seat_id)
                result = await db.execute(
                    select(Seat).where(Seat.id == resident.seat_id).with_for_update()
                )
                old = result.scalars().first()
                if old is not None and old.status == SeatStatus.OCCUPIED.value:
                    old.status = SeatStatus.VACANT.value
            resident.seat_id = seat.id
            seat.status = SeatStatus.OCCUPIED.value
            db.add(
                ResidentTransfer(
                    resident_id=resident.id,
                    hostel_id=hostel_id,
                    from_building_name=old_location[0],
                    from_room_number=old_location[1],
                    from_seat_label=old_location[2],
                    to_building_name=building.name if building else None,
                    to_room_number=room.room_number if room else None,
                    to_seat_label=seat.seat_label,
                    transferred_by=admin_id,
                )
            )

        await db.commit()
        await db.refresh(resident)
        logger.info("Resident updated successfully.")
        return await _person_card(db, hostel_id, resident)
    except (LookupError, ValueError):
        await db.rollback()
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Database error while updating resident: {e}")
        raise Exception(f"Database error while updating resident: {e}")


async def delete_resident(db: AsyncSession, hostel_id: int, resident_id: int) -> dict:
    """Check out a resident: free the seat, keep rent/payment history.

    Soft-delete style — status becomes checked_out, checkout_date is
    today, seat is vacated, and the login user is deactivated.
    """
    try:
        logger.info("Checking out resident in DB")
        result = await db.execute(
            select(Resident)
            .where(Resident.id == resident_id, Resident.hostel_id == hostel_id)
            .with_for_update()
        )
        resident = result.scalars().first()
        if resident is None:
            raise LookupError("Resident not found")
        if resident.status == "checked_out":
            raise ValueError("Resident is already checked out")

        if resident.seat_id is not None:
            result = await db.execute(
                select(Seat).where(Seat.id == resident.seat_id).with_for_update()
            )
            seat = result.scalars().first()
            if seat is not None and seat.status == SeatStatus.OCCUPIED.value:
                seat.status = SeatStatus.VACANT.value
            resident.seat_id = None

        resident.status = "checked_out"
        resident.checkout_date = date.today()

        result = await db.execute(select(User).where(User.id == resident.user_id).with_for_update())
        user = result.scalars().first()
        if user is not None:
            user.is_active = False

        await db.commit()
        logger.info("Resident checked out successfully.")
        return {"id": resident_id, "status": "checked_out"}
    except (LookupError, ValueError):
        await db.rollback()
        raise
    except Exception as e:
        await db.rollback()
        logger.error(f"Database error while deleting resident: {e}")
        raise Exception(f"Database error while deleting resident: {e}")


async def create_invite(db: AsyncSession, hostel_id: int, payload: InviteCreate) -> dict:
    """Create an invite application with a one-time token link.

    The link is returned to the admin (Qari sends it on WhatsApp).
    The token itself is stored; the link is ``/apply?token=...``.
    One active invite per phone: a second invite for the same phone
    is rejected until the first is used, expired or revoked.
    """
    try:
        logger.info("Fetching user from DB for invite")
        result = await db.execute(select(User).where(User.phone == payload.phone))
        if result.scalars().first():
            raise ValueError("Phone already registered")
        result = await db.execute(
            select(Application).where(
                Application.hostel_id == hostel_id,
                Application.phone == payload.phone,
                Application.cnic_number == "",
                Application.status == ApplicationStatus.PENDING.value,
            )
        )
        existing = result.scalars().first()
        if existing is not None and not _invite_expired(existing.created_at):
            raise ValueError("An invite for this phone already exists")
        if existing is not None:
            # The old one expired — clear it so the new one is the only one.
            await db.delete(existing)
            await db.flush()
        token = secrets.token_urlsafe(24)
        application = Application(
            hostel_id=hostel_id,
            invite_token=token,
            full_name=payload.full_name or "",
            father_name="",
            phone=payload.phone,
            guardian_phone=payload.phone,
            cnic_number="",
            password_hash=hash_password("temporary"),
            start_date=date.today(),
            monthly_rent=0,
            security_paid=0,
            status=ApplicationStatus.PENDING.value,
        )
        db.add(application)
        await db.commit()
        await db.refresh(application)
        logger.info("Invite created successfully.")
        expires = _invite_expires_at(application.created_at)
        return {
            "application_id": application.id,
            "invite_token": token,
            "invite_link": f"/apply?token={token}",
            "phone": application.phone,
            "created_at": application.created_at.isoformat() if application.created_at else None,
            "expires_at": expires.isoformat() if expires else None,
        }
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while creating invite: {e}")
        raise Exception(f"Database error while creating invite: {e}")


async def _get_unused_invite(db: AsyncSession, hostel_id: int, invite_id: int) -> Application | None:
    """Return an unused invite placeholder row (no real application)."""
    result = await db.execute(
        select(Application).where(
            Application.id == invite_id,
            Application.hostel_id == hostel_id,
            Application.cnic_number == "",
            Application.status == ApplicationStatus.PENDING.value,
        )
    )
    return result.scalars().first()


def _invite_dict(a: Application) -> dict:
    expires = _invite_expires_at(a.created_at)
    return {
        "id": a.id,
        "phone": a.phone,
        "full_name": a.full_name or None,
        "created_at": a.created_at.isoformat() if a.created_at else None,
        "expires_at": expires.isoformat() if expires else None,
        "expired": _invite_expired(a.created_at),
    }


async def list_invites(db: AsyncSession, hostel_id: int) -> list[dict]:
    """List still-unused invite links (expired ones are dropped)."""
    try:
        logger.info("Fetching invites from DB")
        result = await db.execute(
            select(Application)
            .where(
                Application.hostel_id == hostel_id,
                Application.cnic_number == "",
                Application.status == ApplicationStatus.PENDING.value,
            )
            .order_by(Application.created_at.desc())
        )
        rows = result.scalars().all()
        out = []
        for a in rows:
            if _invite_expired(a.created_at):
                await db.delete(a)
                continue
            out.append(_invite_dict(a))
        await db.commit()
        logger.info("Invites fetched successfully.")
        return out
    except Exception as e:
        logger.error(f"Database error while fetching invites: {e}")
        raise Exception(f"Database error while fetching invites: {e}")


async def regenerate_invite(db: AsyncSession, hostel_id: int, invite_id: int) -> dict:
    """Give an unused invite a fresh token (and a fresh 7-day life).
    The old link stops working the moment the new one is created."""
    try:
        logger.info("Fetching invite from DB to regenerate")
        invite = await _get_unused_invite(db, hostel_id, invite_id)
        if invite is None:
            raise LookupError("Invite not found")
        invite.invite_token = secrets.token_urlsafe(24)
        invite.created_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(invite)
        logger.info("Invite regenerated successfully.")
        return {
            **_invite_dict(invite),
            "invite_token": invite.invite_token,
            "invite_link": f"/apply?token={invite.invite_token}",
        }
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while regenerating invite: {e}")
        raise Exception(f"Database error while regenerating invite: {e}")


async def revoke_invite(db: AsyncSession, hostel_id: int, invite_id: int) -> dict:
    """Revoke an unused invite link. The link stops working at once;
    nothing else is touched (no application was ever filed on it)."""
    try:
        logger.info("Fetching invite from DB to revoke")
        invite = await _get_unused_invite(db, hostel_id, invite_id)
        if invite is None:
            raise LookupError("Invite not found")
        await db.delete(invite)
        await db.commit()
        logger.info("Invite revoked successfully.")
        return {"id": invite_id, "deleted": True}
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while revoking invite: {e}")
        raise Exception(f"Database error while revoking invite: {e}")


async def create_application(db: AsyncSession, hostel_id: int, payload: OnboardingRequest, token: str | None = None) -> dict:
    """Create a pending onboarding application from the public form.

    When the form came from an invite link, the token is validated:
    it must belong to a still-unused invite, and it must not be
    expired (7 days). The invite is consumed at once — the same link
    can never file a second application. The used token is kept on
    the real application so its source stays "Invite link".
    """
    try:
        logger.info("Fetching user from DB for application")
        result = await db.execute(select(User).where(User.phone == payload.phone))
        if result.scalars().first():
            raise ValueError("Phone already registered")
        result = await db.execute(select(Resident).where(Resident.cnic_number == payload.cnic_number))
        if result.scalars().first():
            raise ValueError("CNIC already registered")
        result = await db.execute(
            select(Application).where(
                Application.cnic_number == payload.cnic_number,
                Application.status == ApplicationStatus.PENDING.value,
            )
        )
        if result.scalars().first():
            raise ValueError("An application with this CNIC is already pending")
        stored_token = None
        if token:
            result = await db.execute(
                select(Application).where(
                    Application.hostel_id == hostel_id,
                    Application.invite_token == token,
                    Application.cnic_number == "",
                    Application.status == ApplicationStatus.PENDING.value,
                )
            )
            invite = result.scalars().first()
            if invite is None:
                raise ValueError("This invite link is invalid or has already been used")
            if _invite_expired(invite.created_at):
                await db.delete(invite)
                await db.flush()
                raise ValueError("This invite link has expired")
            # One-time use: the placeholder is gone once the real
            # application exists, so the link can never be reused.
            await db.delete(invite)
            await db.flush()
            stored_token = token
        application = Application(
            hostel_id=hostel_id,
            invite_token=stored_token,
            full_name=payload.full_name,
            father_name=payload.father_name,
            phone=payload.phone,
            guardian_phone=payload.guardian_phone,
            cnic_number=payload.cnic_number,
            password_hash=hash_password(payload.password),
            start_date=payload.start_date,
            monthly_rent=payload.monthly_rent,
            security_paid=payload.security_paid,
            preferred_room_type=payload.preferred_room_type,
            status=ApplicationStatus.PENDING.value,
        )
        db.add(application)
        await db.commit()
        await db.refresh(application)
        logger.info("Application submitted successfully.")
        return {
            "id": application.id,
            "full_name": application.full_name,
            "phone": application.phone,
            "cnic_number": application.cnic_number,
            "start_date": application.start_date.isoformat(),
            "monthly_rent": application.monthly_rent,
            "security_paid": application.security_paid,
            "status": application.status,
        }
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while creating application: {e}")
        raise Exception(f"Database error while creating application: {e}")


async def _resident_id_for_application(db: AsyncSession, hostel_id: int, a: Application) -> int | None:
    """Resident id for an approved application (None otherwise).

    Residents are linked by phone: the approved application's phone
    is the resident login phone.
    """
    if a.status != ApplicationStatus.APPROVED.value:
        return None
    result = await db.execute(
        select(User).where(User.phone == a.phone, User.hostel_id == hostel_id)
    )
    user = result.scalars().first()
    if user is None:
        return None
    result = await db.execute(
        select(Resident).where(Resident.user_id == user.id, Resident.hostel_id == hostel_id)
    )
    resident = result.scalars().first()
    return resident.id if resident else None


def _application_dict(a: Application, resident_id: int | None = None) -> dict:
    """Full application row for list and detail views."""
    return {
        "id": a.id,
        "full_name": a.full_name,
        "father_name": a.father_name,
        "phone": a.phone,
        "guardian_phone": a.guardian_phone,
        "cnic_number": a.cnic_number,
        "start_date": a.start_date.isoformat(),
        "monthly_rent": a.monthly_rent,
        "security_paid": a.security_paid,
        "preferred_room_type": a.preferred_room_type,
        "status": a.status,
        "reject_reason": a.reject_reason,
        "source": "Invite link" if a.invite_token else "Website",
        "created_at": a.created_at.isoformat() if a.created_at else None,
        "reviewed_at": a.reviewed_at.isoformat() if a.reviewed_at else None,
        "resident_id": resident_id,
    }


async def list_applications(db: AsyncSession, hostel_id: int) -> list[dict]:
    """List applications in the admin's hostel (newest first)."""
    try:
        logger.info("Fetching applications from DB")
        result = await db.execute(
            select(Application)
            .where(Application.hostel_id == hostel_id)
            .order_by(Application.created_at.desc())
        )
        rows = result.scalars().all()
        out = []
        for a in rows:
            # Skip placeholder invite rows that have no real application data.
            if not a.cnic_number:
                continue
            out.append(_application_dict(a, await _resident_id_for_application(db, hostel_id, a)))
        logger.info("Applications fetched successfully.")
        return out
    except Exception as e:
        logger.error(f"Database error while fetching applications: {e}")
        raise Exception(f"Database error while fetching applications: {e}")


async def get_application(db: AsyncSession, hostel_id: int, application_id: int) -> dict:
    """Return one full application row (details view)."""
    try:
        logger.info("Fetching application from DB")
        result = await db.execute(
            select(Application).where(
                Application.id == application_id, Application.hostel_id == hostel_id
            )
        )
        application = result.scalars().first()
        if application is None or not application.cnic_number:
            raise LookupError("Application not found")
        logger.info("Application fetched successfully.")
        return _application_dict(
            application, await _resident_id_for_application(db, hostel_id, application)
        )
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching application: {e}")
        raise Exception(f"Database error while fetching application: {e}")


async def approve_application(
    db: AsyncSession,
    hostel_id: int,
    application_id: int,
    seat_id: int,
    extras: list | None = None,
    monthly_rent: int | None = None,
    security_paid: int | None = None,
    start_date: date | None = None,
) -> dict:
    """Approve an application: create User + Resident, occupy the seat.

    The application row is locked first, so two admins approving the
    same application at once cannot both succeed. Phone and CNIC are
    revalidated right before the resident is created, and the seat is
    revalidated vacant (locked) by _get_vacant_seat_in_hostel.
    Rent, security and joining date may be corrected at approval time;
    when omitted the application's own values are used. Extras are
    created BEFORE the first cycle, so its total includes them.
    """
    try:
        logger.info("Fetching application from DB")
        result = await db.execute(
            select(Application)
            .where(Application.id == application_id, Application.hostel_id == hostel_id)
            .with_for_update()
        )
        application = result.scalars().first()
        if application is None:
            raise LookupError("Application not found")
        if application.status != ApplicationStatus.PENDING.value:
            raise ValueError("Application is not pending")
        result = await db.execute(select(User).where(User.phone == application.phone))
        if result.scalars().first():
            raise ValueError("Phone already registered")
        result = await db.execute(select(Resident).where(Resident.cnic_number == application.cnic_number))
        if result.scalars().first():
            raise ValueError("CNIC already registered")
        seat, room, building = await _get_vacant_seat_in_hostel(db, hostel_id, seat_id)
        user = User(
            hostel_id=hostel_id,
            role=UserRole.RESIDENT.value,
            full_name=application.full_name,
            phone=application.phone,
            password_hash=application.password_hash,
            is_active=True,
        )
        db.add(user)
        await db.flush()
        resident = Resident(
            user_id=user.id,
            hostel_id=hostel_id,
            seat_id=seat.id,
            father_name=application.father_name,
            guardian_phone=application.guardian_phone,
            cnic_number=application.cnic_number,
            start_date=start_date or application.start_date,
            monthly_rent=monthly_rent if monthly_rent is not None else application.monthly_rent,
            security_paid=security_paid if security_paid is not None else application.security_paid,
            status="active",
        )
        db.add(resident)
        seat.status = SeatStatus.OCCUPIED.value
        application.status = ApplicationStatus.APPROVED.value
        application.reviewed_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(resident)
        from app.services.admin import extra_charge_service

        # Extras BEFORE the first cycle, so its total includes them.
        await extra_charge_service.create_extras_for_resident(db, resident.id, extras)
        await db.commit()
        await rent_service.create_first_cycle(db, resident)
        logger.info("Application approved successfully.")
        return await _summary(db, hostel_id, resident)
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while approving application: {e}")
        raise Exception(f"Database error while approving application: {e}")


async def reject_application(db: AsyncSession, hostel_id: int, application_id: int, reason: str | None = None) -> dict:
    """Reject a pending application. The reason and review time are
    kept on the application; no resident or login is created, and no
    seat is touched."""
    try:
        logger.info("Fetching application from DB")
        result = await db.execute(
            select(Application)
            .where(Application.id == application_id, Application.hostel_id == hostel_id)
            .with_for_update()
        )
        application = result.scalars().first()
        if application is None:
            raise LookupError("Application not found")
        if application.status != ApplicationStatus.PENDING.value:
            raise ValueError("Application is not pending")
        application.status = ApplicationStatus.REJECTED.value
        application.reject_reason = reason
        application.reviewed_at = datetime.now(timezone.utc)
        await db.commit()
        logger.info("Application rejected successfully.")
        return {"id": application.id, "status": application.status}
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while rejecting application: {e}")
        raise Exception(f"Database error while rejecting application: {e}")
