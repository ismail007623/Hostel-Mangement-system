"""Resident edit-profile requests (Phase 2, enhanced Phase 9).

Rules (locked from Phase 2, kept):
- A request with ONLY guardian_phone / guardian_name is applied
  immediately — it is low risk.
- A request with full_name / father_name / phone / cnic_number is
  stored as PENDING and is NOT applied until the admin approves it,
  because the phone is the login id and the CNIC is the identity.

Phase 9 additions:
- father_name can be requested too (it is a resident field, not a
  financial or accommodation field).
- A resident cannot open a second pending request for fields that
  are already pending in an earlier request.
- Values that already match the current profile are not requested
  (a no-op submission is refused, and a field the admin already
  changed is flagged stale at review time instead of applied).
- Approve/reject record who decided and when (reviewed_by /
  reviewed_at), lock the request row so two admins cannot decide
  the same request twice, and revalidate phone/CNIC formats and
  uniqueness at approval time.
- The resident's own reason for asking is stored separately from
  the admin's rejection reason.
"""

import re
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.models.building import Building, Portion
from app.models.profile_edit import ProfileEditRequest, ProfileEditStatus
from app.models.resident import Resident
from app.models.room import Room, Seat
from app.models.user import User
from app.schemas.common import CNIC_PATTERN, PHONE_PATTERN
from app.schemas.resident.profile import EditProfileRequest

logger = get_logger(__name__)

GUARDIAN_ONLY_FIELDS = {"guardian_phone", "guardian_name"}
NEEDS_APPROVAL_FIELDS = {"full_name", "father_name", "phone", "cnic_number"}
EDITABLE_FIELDS = NEEDS_APPROVAL_FIELDS | GUARDIAN_ONLY_FIELDS

FIELD_LABELS = {
    "full_name": "Full name",
    "father_name": "Father's name",
    "phone": "Phone",
    "guardian_name": "Guardian name",
    "guardian_phone": "Guardian phone",
    "cnic_number": "CNIC",
}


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


def _current_values(resident: Resident, user: User) -> dict:
    """The resident's current values for every editable field."""
    return {
        "full_name": user.full_name if user else "",
        "father_name": resident.father_name,
        "phone": user.phone if user else "",
        "guardian_name": resident.guardian_name,
        "guardian_phone": resident.guardian_phone,
        "cnic_number": resident.cnic_number,
    }


def _comparison(current: dict, requested: dict) -> list[dict]:
    """Side-by-side current vs requested values, one row per field.

    A row is stale when the requested value already equals the
    current value — the admin (or a direct guardian edit) already
    applied it, so approving it again would change nothing.
    """
    rows = []
    for field, requested_value in requested.items():
        if field not in FIELD_LABELS:
            continue
        rows.append(
            {
                "field": field,
                "label": FIELD_LABELS[field],
                "current": current.get(field),
                "requested": requested_value,
                "stale": current.get(field) == requested_value,
            }
        )
    return rows


async def _reviewer_name(db: AsyncSession, user_id: int | None) -> str | None:
    """Full name of the admin who reviewed, or None."""
    if not user_id:
        return None
    result = await db.execute(select(User).where(User.id == user_id))
    reviewer = result.scalars().first()
    return reviewer.full_name if reviewer else None


async def _accommodation(db: AsyncSession, resident: Resident) -> dict:
    """Building / room / seat for one resident (may all be None)."""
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
        "portion_name": portion_name,
        "room_number": room.room_number if room else None,
        "seat_label": seat.seat_label if seat else None,
    }


def _serialize(request: ProfileEditRequest, reviewed_by_name: str | None = None) -> dict:
    """Serialize one edit request.

    ``reason`` is the admin's rejection reason (empty unless the
    request was rejected); ``request_reason`` is the resident's own
    reason for asking.
    """
    return {
        "id": request.id,
        "resident_id": request.resident_id,
        "requested_changes": request.changes(),
        "status": request.status,
        "reason": request.reason,
        "request_reason": request.request_reason,
        "reviewed_by": request.reviewed_by,
        "reviewed_by_name": reviewed_by_name,
        "reviewed_at": request.reviewed_at.isoformat() if request.reviewed_at else None,
        "created_at": request.created_at.isoformat() if request.created_at else None,
    }


async def _load_resident_user(db: AsyncSession, resident_id: int) -> tuple[Resident | None, User | None]:
    """Resident row + login user for one resident id."""
    result = await db.execute(select(Resident).where(Resident.id == resident_id))
    resident = result.scalars().first()
    user = None
    if resident:
        result = await db.execute(select(User).where(User.id == resident.user_id))
        user = result.scalars().first()
    return resident, user


async def submit_edit_request(db: AsyncSession, user: User, payload: EditProfileRequest) -> dict:
    """Submit an edit request for the logged-in resident only.

    Guardian-only changes are applied immediately. Anything else
    creates a PENDING request for the admin.

    Values that already match the current profile are dropped; when
    nothing is left to change the submission is refused. A new
    request cannot repeat fields that are already pending in an
    earlier request from the same resident.

    Returns:
        A dict with ``applied`` (True when applied immediately) and
        either the updated profile or the created request.
    """
    try:
        logger.info("Fetching resident from DB for edit request")
        resident = await _resident_for_user(db, user)
        if resident is None:
            raise LookupError("Resident profile not found")
        changes = payload.model_dump(exclude_none=True)
        request_reason = changes.pop("reason", None)
        if not changes:
            raise ValueError("At least one field is required")
        current = _current_values(resident, user)
        changes = {k: v for k, v in changes.items() if current.get(k) != v}
        if not changes:
            raise ValueError("The requested values already match the current profile")
        keys = set(changes)
        if keys <= GUARDIAN_ONLY_FIELDS:
            if "guardian_phone" in changes:
                resident.guardian_phone = changes["guardian_phone"]
            if "guardian_name" in changes:
                resident.guardian_name = changes["guardian_name"]
            await db.commit()
            await db.refresh(resident)
            logger.info("Guardian details updated successfully.")
            return {"applied": True, "guardian_phone": resident.guardian_phone, "guardian_name": resident.guardian_name}
        pending = await db.execute(
            select(ProfileEditRequest).where(
                ProfileEditRequest.resident_id == resident.id,
                ProfileEditRequest.status == ProfileEditStatus.PENDING.value,
            )
        )
        for existing in pending.scalars().all():
            overlap = keys & set(existing.changes())
            if overlap:
                labels = ", ".join(FIELD_LABELS[f] for f in sorted(overlap))
                raise ValueError(f"You already have a pending request for: {labels}")
        request = ProfileEditRequest(resident_id=resident.id, hostel_id=user.hostel_id)
        request.set_changes(changes)
        request.request_reason = request_reason
        db.add(request)
        await db.commit()
        await db.refresh(request)
        logger.info("Edit request created successfully.")
        return {"applied": False, "request": _serialize(request)}
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while submitting edit request: {e}")
        raise Exception(f"Database error while submitting edit request: {e}")


async def list_own_requests(db: AsyncSession, user: User) -> list[dict]:
    """List the logged-in resident's own edit requests, newest first."""
    try:
        logger.info("Fetching edit requests from DB")
        resident = await _resident_for_user(db, user)
        if resident is None:
            raise LookupError("Resident profile not found")
        result = await db.execute(
            select(ProfileEditRequest)
            .where(ProfileEditRequest.resident_id == resident.id)
            .order_by(ProfileEditRequest.created_at.desc(), ProfileEditRequest.id.desc())
        )
        rows = result.scalars().all()
        out = []
        for request in rows:
            data = _serialize(request, await _reviewer_name(db, request.reviewed_by))
            data["requested_fields"] = [FIELD_LABELS[f] for f in request.changes() if f in FIELD_LABELS]
            out.append(data)
        logger.info("Edit requests fetched successfully.")
        return out
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching edit requests: {e}")
        raise Exception(f"Database error while fetching edit requests: {e}")


async def list_requests(db: AsyncSession, hostel_id: int, status: str | None = None) -> list[dict]:
    """List edit requests in the admin's hostel, newest first."""
    try:
        logger.info("Fetching edit requests from DB")
        stmt = select(ProfileEditRequest).where(ProfileEditRequest.hostel_id == hostel_id)
        if status:
            if status not in [s.value for s in ProfileEditStatus]:
                raise ValueError("Invalid status filter")
            stmt = stmt.where(ProfileEditRequest.status == status)
        result = await db.execute(
            stmt.order_by(ProfileEditRequest.created_at.desc(), ProfileEditRequest.id.desc())
        )
        rows = result.scalars().all()
        out = []
        for request in rows:
            resident, user = await _load_resident_user(db, request.resident_id)
            data = _serialize(request, await _reviewer_name(db, request.reviewed_by))
            data["full_name"] = user.full_name if user else ""
            data["phone"] = user.phone if user else ""
            data["requested_fields"] = [FIELD_LABELS[f] for f in request.changes() if f in FIELD_LABELS]
            data.update(await _accommodation(db, resident) if resident else {
                "building_name": None, "portion_name": None, "room_number": None, "seat_label": None,
            })
            if resident and user:
                current = _current_values(resident, user)
                data["stale"] = all(current.get(f) == v for f, v in request.changes().items())
            else:
                data["stale"] = False
            out.append(data)
        logger.info("Edit requests fetched successfully.")
        return out
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching edit requests: {e}")
        raise Exception(f"Database error while fetching edit requests: {e}")


async def get_request_detail(db: AsyncSession, hostel_id: int, request_id: int) -> dict:
    """Full detail for one request: resident, accommodation, and the
    side-by-side current vs requested comparison."""
    try:
        logger.info("Fetching edit request detail from DB")
        result = await db.execute(
            select(ProfileEditRequest).where(
                ProfileEditRequest.id == request_id, ProfileEditRequest.hostel_id == hostel_id
            )
        )
        request = result.scalars().first()
        if request is None:
            raise LookupError("Edit request not found")
        resident, user = await _load_resident_user(db, request.resident_id)
        if resident is None or user is None:
            raise LookupError("Resident not found")
        current = _current_values(resident, user)
        data = _serialize(request, await _reviewer_name(db, request.reviewed_by))
        data["full_name"] = user.full_name
        data["phone"] = user.phone
        data["father_name"] = resident.father_name
        data["guardian_name"] = resident.guardian_name
        data["guardian_phone"] = resident.guardian_phone
        data["cnic_number"] = resident.cnic_number
        data.update(await _accommodation(db, resident))
        data["comparison"] = _comparison(current, request.changes())
        data["stale"] = all(row["stale"] for row in data["comparison"]) if data["comparison"] else False
        logger.info("Edit request detail fetched successfully.")
        return data
    except LookupError:
        raise
    except Exception as e:
        logger.error(f"Database error while fetching edit request detail: {e}")
        raise Exception(f"Database error while fetching edit request detail: {e}")


async def _apply_changes(db: AsyncSession, resident: Resident, user: User, fresh: list[dict]) -> None:
    """Apply the non-stale requested fields to the profile.

    ``fresh`` is the comparison rows that are not stale. Only the
    approved profile fields change; room, seat, rent, charges,
    security and role are never touched here.
    """
    values = {row["field"]: row["requested"] for row in fresh}
    if "full_name" in values:
        user.full_name = values["full_name"]
    if "father_name" in values:
        resident.father_name = values["father_name"]
    if "phone" in values:
        user.phone = values["phone"]
    if "guardian_name" in values:
        resident.guardian_name = values["guardian_name"]
    if "guardian_phone" in values:
        resident.guardian_phone = values["guardian_phone"]
    if "cnic_number" in values:
        resident.cnic_number = values["cnic_number"]


async def approve_request(db: AsyncSession, hostel_id: int, request_id: int, admin_id: int) -> dict:
    """Approve a pending edit request and apply the changes.

    The request row is locked so two admins cannot approve it at
    once. Phone / CNIC formats are revalidated and uniqueness is
    checked again at approval time, so a change can never create a
    duplicate login or identity. Fields the admin already changed
    (stale rows) are skipped; when every field is stale the request
    is left pending so the admin can reject it as already applied.
    """
    try:
        logger.info("Fetching edit request from DB")
        result = await db.execute(
            select(ProfileEditRequest)
            .where(ProfileEditRequest.id == request_id, ProfileEditRequest.hostel_id == hostel_id)
            .with_for_update()
        )
        request = result.scalars().first()
        if request is None:
            raise LookupError("Edit request not found")
        if request.status != ProfileEditStatus.PENDING.value:
            raise ValueError("Edit request is not pending")
        resident, user = await _load_resident_user(db, request.resident_id)
        if resident is None or user is None:
            raise LookupError("Resident not found")
        if resident.hostel_id != hostel_id:
            raise LookupError("Resident not found")
        changes = request.changes()
        for field in changes:
            if field not in EDITABLE_FIELDS:
                raise ValueError(f"Field is not editable: {field}")
        if "phone" in changes and not re.fullmatch(PHONE_PATTERN, changes["phone"] or ""):
            raise ValueError("Requested phone number is not valid")
        if "cnic_number" in changes and not re.fullmatch(CNIC_PATTERN, changes["cnic_number"] or ""):
            raise ValueError("Requested CNIC is not valid")
        current = _current_values(resident, user)
        fresh = [row for row in _comparison(current, changes) if not row["stale"]]
        if not fresh:
            raise ValueError("All requested changes are already applied to the profile")
        if "phone" in changes and changes["phone"] != user.phone:
            result = await db.execute(select(User).where(User.phone == changes["phone"], User.id != user.id))
            if result.scalars().first():
                raise ValueError("Phone already registered")
        if "cnic_number" in changes and changes["cnic_number"] != resident.cnic_number:
            result = await db.execute(
                select(Resident).where(Resident.cnic_number == changes["cnic_number"], Resident.id != resident.id)
            )
            if result.scalars().first():
                raise ValueError("CNIC already registered")
        await _apply_changes(db, resident, user, fresh)
        request.status = ProfileEditStatus.APPROVED.value
        request.reviewed_by = admin_id
        request.reviewed_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(request)
        logger.info("Edit request approved successfully.")
        data = _serialize(request, await _reviewer_name(db, admin_id))
        data["applied_fields"] = [row["label"] for row in fresh]
        data["skipped_fields"] = [row["label"] for row in _comparison(current, changes) if row["stale"]]
        return data
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while approving edit request: {e}")
        raise Exception(f"Database error while approving edit request: {e}")


async def reject_request(db: AsyncSession, hostel_id: int, request_id: int, admin_id: int, reason: str) -> dict:
    """Reject a pending edit request. Nothing is changed."""
    try:
        logger.info("Fetching edit request from DB")
        result = await db.execute(
            select(ProfileEditRequest)
            .where(ProfileEditRequest.id == request_id, ProfileEditRequest.hostel_id == hostel_id)
            .with_for_update()
        )
        request = result.scalars().first()
        if request is None:
            raise LookupError("Edit request not found")
        if request.status != ProfileEditStatus.PENDING.value:
            raise ValueError("Edit request is not pending")
        if not reason or not reason.strip():
            raise ValueError("A rejection reason is required")
        request.status = ProfileEditStatus.REJECTED.value
        request.reason = reason.strip()
        request.reviewed_by = admin_id
        request.reviewed_at = datetime.now(timezone.utc)
        await db.commit()
        await db.refresh(request)
        logger.info("Edit request rejected successfully.")
        return _serialize(request, await _reviewer_name(db, admin_id))
    except (LookupError, ValueError):
        raise
    except Exception as e:
        logger.error(f"Database error while rejecting edit request: {e}")
        raise Exception(f"Database error while rejecting edit request: {e}")
