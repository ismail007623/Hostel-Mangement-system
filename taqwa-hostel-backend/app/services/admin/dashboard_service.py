"""Admin dashboard aggregation: KPIs, monthly series, recent activity."""

from calendar import monthrange
from datetime import date, datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.models.building import Building
from app.models.payment import Payment, PaymentStatus
from app.models.profile_edit import ProfileEditRequest, ProfileEditStatus
from app.models.resident import Application, ApplicationStatus, Resident
from app.models.room import Room, Seat, SeatStatus
from app.models.user import User

logger = get_logger(__name__)

_MONTH_LABELS = ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")


def _month_bounds(today: date | None = None) -> tuple[date, date]:
    """Return first and last day of the current calendar month."""
    today = today or date.today()
    start = today.replace(day=1)
    end = today.replace(day=monthrange(today.year, today.month)[1])
    return start, end


def _period_label(start: date) -> str:
    """Human label like 'December 2025'."""
    return f"{_MONTH_LABELS[start.month - 1]} {start.year}"


def _month_keys(months: int, today: date | None = None) -> list[tuple[str, str, date, date]]:
    """Oldest→newest list of (key, label, start, end) for the last N months."""
    today = today or date.today()
    keys: list[tuple[str, str, date, date]] = []
    year, month = today.year, today.month
    for _ in range(months):
        start = date(year, month, 1)
        end = date(year, month, monthrange(year, month)[1])
        key = f"{year:04d}-{month:02d}"
        label = _MONTH_LABELS[month - 1]
        keys.append((key, label, start, end))
        month -= 1
        if month == 0:
            month = 12
            year -= 1
    keys.reverse()
    return keys


async def get_dashboard(db: AsyncSession, hostel_id: int) -> dict:
    """Return full dashboard counts, finance KPIs, and pending attention."""
    try:
        logger.info("Fetching dashboard snapshot from DB")
        today = date.today()
        month_start, month_end = _month_bounds(today)

        result = await db.execute(
            select(func.count()).select_from(Resident).where(
                Resident.hostel_id == hostel_id, Resident.status == "active"
            )
        )
        total_residents = result.scalar() or 0

        result = await db.execute(
            select(func.count()).select_from(Building).where(Building.hostel_id == hostel_id)
        )
        total_buildings = result.scalar() or 0

        result = await db.execute(select(Building.id).where(Building.hostel_id == hostel_id))
        building_ids = list(result.scalars().all())
        if building_ids:
            result = await db.execute(
                select(func.count()).select_from(Room).where(Room.building_id.in_(building_ids))
            )
            total_rooms = result.scalar() or 0
            result = await db.execute(select(Room.id).where(Room.building_id.in_(building_ids)))
            room_ids = list(result.scalars().all())
        else:
            total_rooms = 0
            room_ids = []

        if room_ids:
            result = await db.execute(select(Seat).where(Seat.room_id.in_(room_ids)))
            seats = result.scalars().all()
        else:
            seats = []
        total_seats = len(seats)
        vacant = sum(1 for s in seats if s.status == SeatStatus.VACANT.value)
        occupied = sum(1 for s in seats if s.status == SeatStatus.OCCUPIED.value)
        occupancy_rate = round(occupied / total_seats * 100) if total_seats else None

        result = await db.execute(
            select(func.count()).select_from(Resident).where(
                Resident.hostel_id == hostel_id,
                Resident.start_date >= month_start,
                Resident.start_date <= month_end,
            )
        )
        new_residents_this_month = result.scalar() or 0

        result = await db.execute(
            select(func.count()).select_from(Resident).where(
                Resident.hostel_id == hostel_id,
                Resident.status == "checked_out",
                Resident.checkout_date >= month_start,
                Resident.checkout_date <= month_end,
            )
        )
        departed_residents_this_month = result.scalar() or 0

        from app.services.admin.payment_service import get_rent_counts
        from app.services.resident.rent_service import get_rent_summary

        rent_counts = await get_rent_counts(db, hostel_id)
        rent_summary = await get_rent_summary(db, hostel_id, month_start, month_end)
        outstanding = int(rent_summary.get("outstanding") or 0)
        overdue = int(rent_summary.get("overdue") or 0)
        pending = max(0, outstanding - overdue)

        result = await db.execute(
            select(func.count()).select_from(Application).where(
                Application.hostel_id == hostel_id,
                Application.status == ApplicationStatus.PENDING.value,
            )
        )
        pending_applications_count = result.scalar() or 0

        result = await db.execute(
            select(func.count()).select_from(Payment).where(
                Payment.hostel_id == hostel_id,
                Payment.status == PaymentStatus.PENDING.value,
            )
        )
        pending_payments_count = result.scalar() or 0

        result = await db.execute(
            select(func.count()).select_from(ProfileEditRequest).where(
                ProfileEditRequest.hostel_id == hostel_id,
                ProfileEditRequest.status == ProfileEditStatus.PENDING.value,
            )
        )
        pending_edit_requests_count = result.scalar() or 0

        logger.info("Dashboard snapshot fetched successfully.")
        return {
            "total_residents": total_residents,
            "total_seats": total_seats,
            "vacant_seats": vacant,
            "occupied_seats": occupied,
            "total_buildings": total_buildings,
            "total_rooms": total_rooms,
            "paid_this_month": rent_counts["paid_this_month"],
            "paid_amount_this_month": rent_counts["paid_amount_this_month"],
            "due_count": rent_counts["due_count"],
            "overdue_count": rent_counts["overdue_count"],
            "new_residents_this_month": new_residents_this_month,
            "departed_residents_this_month": departed_residents_this_month,
            "occupancy_rate": occupancy_rate,
            "period": {
                "from": month_start.isoformat(),
                "to": month_end.isoformat(),
                "label": _period_label(month_start),
            },
            "total_expected": int(rent_summary.get("total_expected") or 0),
            "collected": int(rent_summary.get("collected") or 0),
            "pending": pending,
            "overdue": overdue,
            "pending_applications_count": pending_applications_count,
            "pending_payments_count": pending_payments_count,
            "pending_edit_requests_count": pending_edit_requests_count,
        }
    except Exception as e:
        logger.error(f"Database error while fetching dashboard: {e}")
        raise Exception(f"Database error while fetching dashboard: {e}")


async def get_monthly_series(db: AsyncSession, hostel_id: int, months: int = 6) -> dict:
    """Last N months of new/departed residents and rent collected."""
    try:
        months = max(1, min(24, months))
        logger.info("Fetching dashboard monthly series from DB")
        today = date.today()
        window = _month_keys(months, today)
        series_start = window[0][2]

        result = await db.execute(
            select(Resident.start_date).where(
                Resident.hostel_id == hostel_id,
                Resident.start_date >= series_start,
            )
        )
        joins = list(result.scalars().all())

        result = await db.execute(
            select(Resident.checkout_date).where(
                Resident.hostel_id == hostel_id,
                Resident.status == "checked_out",
                Resident.checkout_date.is_not(None),
                Resident.checkout_date >= series_start,
            )
        )
        departures = list(result.scalars().all())

        result = await db.execute(
            select(Payment).where(
                Payment.hostel_id == hostel_id,
                Payment.status == PaymentStatus.APPROVED.value,
            )
        )
        payments = result.scalars().all()

        points: list[dict] = []
        for key, label, start, end in window:
            new_count = sum(1 for d in joins if d and start <= d <= end)
            departed_count = sum(1 for d in departures if d and start <= d <= end)
            rent_collected = 0
            for p in payments:
                paid_on = p.payment_date or (p.created_at.date() if p.created_at else None)
                if paid_on is not None and start <= paid_on <= end:
                    rent_collected += int(p.amount or 0)
            points.append(
                {
                    "key": key,
                    "label": label,
                    "new_residents": new_count,
                    "departed_residents": departed_count,
                    "rent_collected": rent_collected,
                }
            )

        logger.info("Dashboard monthly series fetched successfully.")
        return {"months": points}
    except Exception as e:
        logger.error(f"Database error while fetching monthly series: {e}")
        raise Exception(f"Database error while fetching monthly series: {e}")


async def get_recent_activity(db: AsyncSession, hostel_id: int, limit: int = 10) -> dict:
    """Merge recent joins, departures, and approved payments."""
    try:
        limit = max(1, min(50, limit))
        logger.info("Fetching dashboard recent activity from DB")
        fetch_n = max(limit, 20)

        result = await db.execute(
            select(Resident, User)
            .join(User, User.id == Resident.user_id)
            .where(Resident.hostel_id == hostel_id)
            .order_by(Resident.start_date.desc(), Resident.id.desc())
            .limit(fetch_n)
        )
        join_rows = result.all()

        result = await db.execute(
            select(Resident, User)
            .join(User, User.id == Resident.user_id)
            .where(
                Resident.hostel_id == hostel_id,
                Resident.status == "checked_out",
                Resident.checkout_date.is_not(None),
            )
            .order_by(Resident.checkout_date.desc(), Resident.id.desc())
            .limit(fetch_n)
        )
        depart_rows = result.all()

        result = await db.execute(
            select(Payment, User)
            .join(Resident, Resident.id == Payment.resident_id)
            .join(User, User.id == Resident.user_id)
            .where(
                Payment.hostel_id == hostel_id,
                Payment.status == PaymentStatus.APPROVED.value,
            )
            .order_by(Payment.created_at.desc(), Payment.id.desc())
            .limit(fetch_n)
        )
        payment_rows = result.all()

        items: list[dict] = []

        for resident, user in join_rows:
            at = datetime.combine(resident.start_date, datetime.min.time(), tzinfo=timezone.utc)
            items.append(
                {
                    "id": f"join-{resident.id}",
                    "type": "resident_joined",
                    "title": f"New resident joined: {user.full_name}",
                    "detail": f"Started {resident.start_date.isoformat()}",
                    "at": at.isoformat(),
                    "href": "/admin/residents",
                }
            )

        for resident, user in depart_rows:
            if resident.checkout_date is None:
                continue
            at = datetime.combine(resident.checkout_date, datetime.min.time(), tzinfo=timezone.utc)
            items.append(
                {
                    "id": f"depart-{resident.id}",
                    "type": "resident_departed",
                    "title": f"Resident departed: {user.full_name}",
                    "detail": f"Checked out {resident.checkout_date.isoformat()}",
                    "at": at.isoformat(),
                    "href": "/admin/residents",
                }
            )

        for payment, user in payment_rows:
            paid_on = payment.payment_date or (payment.created_at.date() if payment.created_at else None)
            at_dt = payment.created_at
            if at_dt is None and paid_on is not None:
                at_dt = datetime.combine(paid_on, datetime.min.time(), tzinfo=timezone.utc)
            if at_dt is None:
                continue
            if at_dt.tzinfo is None:
                at_dt = at_dt.replace(tzinfo=timezone.utc)
            amount = int(payment.amount or 0)
            items.append(
                {
                    "id": f"pay-{payment.id}",
                    "type": "payment_approved",
                    "title": f"Payment approved: Rs {amount:,}",
                    "detail": user.full_name or "Resident",
                    "at": at_dt.isoformat(),
                    "href": "/admin/payments",
                }
            )

        items.sort(key=lambda row: row["at"], reverse=True)
        logger.info("Dashboard recent activity fetched successfully.")
        return {"items": items[:limit]}
    except Exception as e:
        logger.error(f"Database error while fetching recent activity: {e}")
        raise Exception(f"Database error while fetching recent activity: {e}")
