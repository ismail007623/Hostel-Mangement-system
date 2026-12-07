"""Admin payments: list, view, approve, reject, record, reverse, receipts (Phase 2, 7, 8)."""

import calendar
from datetime import date

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.user import User
from app.schemas.admin.payment import RejectPaymentRequest, ReversePaymentRequest
from app.services.admin import payment_service
from app.services.admin.receipt_service import build_receipt_pdf

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/admin/payments", tags=["admin-payments"])


def _ok(message: str, data, code: int = status.HTTP_200_OK):
    """Build a success envelope response."""
    return JSONResponse(content={"succeed": True, "status": code, "message": message, "data": data}, status_code=code)


def _fail(message: str, code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
    """Build a generic failure envelope response."""
    return JSONResponse(content={"succeed": False, "status": code, "message": message, "data": None}, status_code=code)


class RecordPaymentRequest(BaseModel):
    """Admin records a payment received from a resident (e.g. cash).

    With a rent_cycle_id the whole amount goes to that cycle; without
    one it is allocated across the resident's open cycles, oldest
    first. "Other" needs a method_detail description.
    """

    resident_id: int
    rent_cycle_id: int | None = None
    amount: int = Field(gt=0)
    method: str = Field(pattern="^(JazzCash|Easypaisa|Bank|Cash|Other)$")
    payment_date: date | None = None
    transaction_ref: str | None = Field(default=None, max_length=100)
    method_detail: str | None = Field(default=None, max_length=100)
    remarks: str | None = Field(default=None, max_length=500)


@router.post("", dependencies=[Depends(JWTBearer())])
async def record_payment(
    request: Request,
    payload: RecordPaymentRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Record a payment on a resident's behalf. It is created already
    approved (the recording admin is the reviewer) and updates the
    rent cycle at once."""
    try:
        logger.info("Entering into record payment API")
        data = await payment_service.record_payment_by_admin(
            db,
            current_user.hostel_id,
            current_user.id,
            payload.resident_id,
            payload.rent_cycle_id,
            payload.amount,
            payload.method,
            payload.payment_date,
            transaction_ref=payload.transaction_ref,
            method_detail=payload.method_detail,
            remarks=payload.remarks,
        )
        logger.info("Task completed in record payment API")
        return _ok("Payment recorded successfully", data, status.HTTP_201_CREATED)
    except LookupError as e:
        return _fail(str(e), status.HTTP_404_NOT_FOUND)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to record payment: {e}", exc_info=True)
        return _fail("Failed to record payment")


@router.get("/summary", dependencies=[Depends(JWTBearer())])
async def payments_summary(
    request: Request,
    from_date: date | None = Query(default=None, alias="from"),
    to_date: date | None = Query(default=None, alias="to"),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Period totals for the Payments KPI cards (by payment date).

    Defaults to the current calendar month. Expected = Collected +
    Outstanding is a rent concept; here Collected counts approved
    payments only, and pending / rejected money never counts.
    """
    try:
        logger.info("Entering into payments summary API")
        today = date.today()
        date_from = from_date or today.replace(day=1)
        date_to = to_date or today.replace(day=calendar.monthrange(today.year, today.month)[1])
        if date_from > date_to:
            return _fail("From date must not be after To date", status.HTTP_400_BAD_REQUEST)
        data = await payment_service.get_payments_summary(db, current_user.hostel_id, date_from, date_to)
        logger.info("Task completed in payments summary API")
        return _ok("Payments summary fetched successfully", data)
    except Exception as e:
        logger.error(f"Failed to fetch payments summary: {e}", exc_info=True)
        return _fail("Failed to fetch payments summary")


@router.get("", dependencies=[Depends(JWTBearer())])
async def list_payments(
    request: Request,
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List payments in the admin's hostel, optionally by status."""
    try:
        logger.info("Entering into list payments API")
        data = await payment_service.list_payments(db, current_user.hostel_id, status_filter)
        logger.info("Task completed in list payments API")
        return _ok("Payments fetched successfully", data)
    except ValueError:
        return _fail("Invalid payment status", status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to fetch payments: {e}", exc_info=True)
        return _fail("Failed to fetch payments")


@router.get("/{payment_id}", dependencies=[Depends(JWTBearer())])
async def get_payment(
    request: Request,
    payment_id: int,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return one payment with its screenshot and cycle details."""
    try:
        logger.info("Entering into get payment API")
        data = await payment_service.get_payment(db, current_user.hostel_id, payment_id)
        logger.info("Task completed in get payment API")
        return _ok("Payment fetched successfully", data)
    except LookupError:
        return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch payment: {e}", exc_info=True)
        return _fail("Failed to fetch payment")


@router.get("/{payment_id}/receipt", dependencies=[Depends(JWTBearer())])
async def payment_receipt(
    request: Request,
    payment_id: int,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Download the PDF receipt for one payment."""
    try:
        logger.info("Entering into payment receipt API")
        data = await payment_service.get_receipt_data(db, current_user.hostel_id, payment_id)
        pdf = build_receipt_pdf(data)
        return Response(
            content=pdf,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="receipt-{data["reference"]}.pdf"'},
        )
    except LookupError:
        return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch payment receipt: {e}", exc_info=True)
        return _fail("Failed to fetch receipt")


@router.post("/{payment_id}/approve", dependencies=[Depends(JWTBearer())])
async def approve_payment(
    request: Request,
    payment_id: int,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Approve a pending payment and update its rent cycle."""
    try:
        logger.info("Entering into approve payment API")
        data = await payment_service.approve_payment(db, current_user.hostel_id, payment_id, current_user.id)
        logger.info("Task completed in approve payment API")
        return _ok("Payment approved successfully", data)
    except LookupError:
        return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
    except ValueError:
        return _fail("Payment cannot be approved", status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to approve payment: {e}", exc_info=True)
        return _fail("Failed to approve payment")


@router.post("/{payment_id}/reject", dependencies=[Depends(JWTBearer())])
async def reject_payment(
    request: Request,
    payment_id: int,
    payload: RejectPaymentRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Reject a pending payment. The rent cycle is unchanged."""
    try:
        logger.info("Entering into reject payment API")
        data = await payment_service.reject_payment(db, current_user.hostel_id, payment_id, current_user.id, payload.reason)
        logger.info("Task completed in reject payment API")
        return _ok("Payment rejected successfully", data)
    except LookupError:
        return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
    except ValueError:
        return _fail("Payment cannot be rejected", status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to reject payment: {e}", exc_info=True)
        return _fail("Failed to reject payment")


@router.post("/{payment_id}/reverse", dependencies=[Depends(JWTBearer())])
async def reverse_payment(
    request: Request,
    payment_id: int,
    payload: ReversePaymentRequest,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Reverse an approved payment. The original row is kept with
    status "reversed", a reversal record links to it, and the rent
    balance is restored. One payment can be reversed at most once."""
    try:
        logger.info("Entering into reverse payment API")
        data = await payment_service.reverse_payment(
            db, current_user.hostel_id, payment_id, current_user.id, payload.reason
        )
        logger.info("Task completed in reverse payment API")
        return _ok("Payment reversed successfully", data)
    except LookupError:
        return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to reverse payment: {e}", exc_info=True)
        return _fail("Failed to reverse payment")
