"""Admin rent lists: summary, overview, ledger, catch-up, adjustments.

The period is defined by cycle start date. Summary and overview take
optional ``from`` / ``to`` (YYYY-MM-DD); when omitted they default to
the current calendar month. Every read runs the cycle catch-up first,
so the numbers always include cycles that started while the server
was down.
"""

import calendar
from datetime import date

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.user import User
from app.services.admin import payment_service
from app.services.resident import rent_service

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/admin/rent", tags=["admin-rent"])


def _ok(message: str, data, code: int = status.HTTP_200_OK):
    """Build a success envelope response."""
    return JSONResponse(content={"succeed": True, "status": code, "message": message, "data": data}, status_code=code)


def _fail(message: str, code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
    """Build a generic failure envelope response."""
    return JSONResponse(content={"succeed": False, "status": code, "message": message, "data": None}, status_code=code)


def _parse_period(date_from: str | None, date_to: str | None) -> tuple[date, date]:
    """Parse from/to (YYYY-MM-DD) or default to the current month."""
    today = date.today()
    first = today.replace(day=1)
    last = today.replace(day=calendar.monthrange(today.year, today.month)[1])
    try:
        start = date.fromisoformat(date_from) if date_from else first
        end = date.fromisoformat(date_to) if date_to else last
    except ValueError:
        raise ValueError("Dates must be YYYY-MM-DD")
    if end < start:
        raise ValueError("End date is before start date")
    return start, end


class AdjustmentRequest(BaseModel):
    """One-time discount or extra charge on a rent cycle."""

    kind: str = Field(pattern="^(discount|charge)$")
    amount: int = Field(gt=0)
    reason: str = Field(min_length=3, max_length=500)
    effective_date: date | None = None


@router.get("/summary", dependencies=[Depends(JWTBearer())])
async def rent_summary(
    request: Request,
    date_from: str | None = Query(default=None, alias="from"),
    date_to: str | None = Query(default=None, alias="to"),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Period totals: expected, collected, outstanding, overdue."""
    try:
        logger.info("Entering into rent summary API")
        start, end = _parse_period(date_from, date_to)
        data = await rent_service.get_rent_summary(db, current_user.hostel_id, start, end)
        logger.info("Task completed in rent summary API")
        return _ok("Rent summary fetched successfully", data)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to fetch rent summary: {e}", exc_info=True)
        return _fail("Failed to fetch rent summary")


@router.get("/overview", dependencies=[Depends(JWTBearer())])
async def rent_overview(
    request: Request,
    date_from: str | None = Query(default=None, alias="from"),
    date_to: str | None = Query(default=None, alias="to"),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """One row per resident with cycles in the period."""
    try:
        logger.info("Entering into rent overview API")
        start, end = _parse_period(date_from, date_to)
        data = await rent_service.get_rent_overview(db, current_user.hostel_id, start, end)
        logger.info("Task completed in rent overview API")
        return _ok("Rent overview fetched successfully", data)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to fetch rent overview: {e}", exc_info=True)
        return _fail("Failed to fetch rent overview")


@router.get("/residents/{resident_id}/ledger", dependencies=[Depends(JWTBearer())])
async def resident_ledger(
    request: Request,
    resident_id: int,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Full rent ledger for one resident."""
    try:
        logger.info("Entering into resident ledger API")
        data = await rent_service.get_resident_ledger(db, current_user.hostel_id, resident_id)
        logger.info("Task completed in resident ledger API")
        return _ok("Resident ledger fetched successfully", data)
    except LookupError:
        return _fail("Resident not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch resident ledger: {e}", exc_info=True)
        return _fail("Failed to fetch resident ledger")


@router.post("/generate-cycles", dependencies=[Depends(JWTBearer())])
async def generate_cycles(
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Run the rent-cycle catch-up now (idempotent)."""
    try:
        logger.info("Entering into generate cycles API")
        data = await rent_service.ensure_cycles(db, current_user.hostel_id)
        logger.info("Task completed in generate cycles API")
        return _ok("Rent cycles generated successfully", data)
    except Exception as e:
        logger.error(f"Failed to generate rent cycles: {e}", exc_info=True)
        return _fail("Failed to generate rent cycles")


@router.post("/cycles/{cycle_id}/adjustments", dependencies=[Depends(JWTBearer())])
async def create_adjustment(
    request: Request,
    cycle_id: int,
    payload: AdjustmentRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Add a one-time discount or extra charge to a rent cycle."""
    try:
        logger.info("Entering into create adjustment API")
        data = await rent_service.create_adjustment(
            db,
            current_user.hostel_id,
            cycle_id,
            current_user.id,
            payload.kind,
            payload.amount,
            payload.reason,
            payload.effective_date,
        )
        logger.info("Task completed in create adjustment API")
        return _ok("Adjustment created successfully", data, status.HTTP_201_CREATED)
    except LookupError:
        return _fail("Rent cycle not found", status.HTTP_404_NOT_FOUND)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to create adjustment: {e}", exc_info=True)
        return _fail("Failed to create adjustment")


@router.get("/cycles/{cycle_id}/adjustments", dependencies=[Depends(JWTBearer())])
async def list_adjustments(
    request: Request,
    cycle_id: int,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List adjustments on one rent cycle."""
    try:
        logger.info("Entering into list adjustments API")
        data = await rent_service.list_adjustments(db, current_user.hostel_id, cycle_id)
        logger.info("Task completed in list adjustments API")
        return _ok("Adjustments fetched successfully", data)
    except LookupError:
        return _fail("Rent cycle not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch adjustments: {e}", exc_info=True)
        return _fail("Failed to fetch adjustments")


@router.get("/due-list", dependencies=[Depends(JWTBearer())])
async def due_list(
    request: Request,
    status_filter: str = Query(default="all", alias="status"),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List residents with an open rent cycle.

    Query ``status`` is due, overdue, due_soon, partial, upcoming or all.
    Each row has a wa.me link so Qari can send a reminder by hand (no WhatsApp API).
    """
    try:
        logger.info("Entering into due list API")
        data = await payment_service.get_due_list(db, current_user.hostel_id, status_filter)
        logger.info("Task completed in due list API")
        return _ok("Due list fetched successfully", data)
    except ValueError:
        return _fail("Invalid status filter", status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to fetch due list: {e}", exc_info=True)
        return _fail("Failed to fetch due list")


@router.get("/paid-list", dependencies=[Depends(JWTBearer())])
async def paid_list(
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List fully-paid rent cycles, newest first."""
    try:
        logger.info("Entering into paid list API")
        data = await payment_service.get_paid_list(db, current_user.hostel_id)
        logger.info("Task completed in paid list API")
        return _ok("Paid list fetched successfully", data)
    except Exception as e:
        logger.error(f"Failed to fetch paid list: {e}", exc_info=True)
        return _fail("Failed to fetch paid list")
