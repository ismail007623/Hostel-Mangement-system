"""Resident payments: submit rent with a screenshot (Phase 2).

Multipart form: rent_cycle_id, amount, method, screenshot file.
Only png / jpg / jpeg, max 5MB. Submitting never changes the rent
cycle; the cycle changes only when the admin approves the payment.
"""

from fastapi import APIRouter, Depends, File, Form, Request, UploadFile, status
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_resident
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.payment import Payment, PaymentMethod
from app.models.resident import Resident
from app.models.user import User
from app.services.admin import payment_service, settings_service
from app.services.admin.receipt_service import build_receipt_pdf

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/resident/payments", tags=["resident-payments"])


def _ok(message: str, data, code: int = status.HTTP_200_OK):
    """Build a success envelope response."""
    return JSONResponse(content={"succeed": True, "status": code, "message": message, "data": data}, status_code=code)


def _fail(message: str, code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
    """Build a generic failure envelope response."""
    return JSONResponse(content={"succeed": False, "status": code, "message": message, "data": None}, status_code=code)


@router.get("/payment-methods", dependencies=[Depends(JWTBearer())])
async def active_payment_methods(
    request: Request,
    current_user: User = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    """Active payment methods with the account details and
    instructions the resident needs to pay (set in Settings)."""
    try:
        logger.info("Entering into resident payment methods API")
        data = await settings_service.list_active_payment_methods(db, current_user.hostel_id)
        logger.info("Task completed in resident payment methods API")
        return _ok("Payment methods fetched successfully", data)
    except Exception as e:
        logger.error(f"Failed to fetch payment methods: {e}", exc_info=True)
        return _fail("Failed to fetch payment methods")


@router.get("/{payment_id}/receipt", dependencies=[Depends(JWTBearer())])
async def own_receipt(
    request: Request,
    payment_id: int,
    current_user: User = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    """Download the PDF receipt for one of the resident's own payments.

    Receipts exist only for decided payments — a pending payment has
    not been approved yet, so there is nothing to receipt.
    """
    try:
        logger.info("Entering into own receipt API")
        result = await db.execute(select(Resident).where(Resident.user_id == current_user.id))
        resident = result.scalars().first()
        if resident is None:
            return _fail("Resident profile not found", status.HTTP_404_NOT_FOUND)
        result = await db.execute(select(Payment).where(Payment.id == payment_id))
        payment = result.scalars().first()
        if payment is None or payment.resident_id != resident.id:
            return _fail("Payment not found", status.HTTP_404_NOT_FOUND)
        if payment.status == "pending":
            return _fail("Receipt is available after approval", status.HTTP_400_BAD_REQUEST)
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
        logger.error(f"Failed to fetch own receipt: {e}", exc_info=True)
        return _fail("Failed to fetch receipt")


@router.post("", dependencies=[Depends(JWTBearer())])
async def submit_payment(
    request: Request,
    rent_cycle_id: int = Form(...),
    amount: int = Form(gt=0),
    method: str = Form(...),
    screenshot: UploadFile = File(...),
    transaction_ref: str | None = Form(default=None),
    method_detail: str | None = Form(default=None),
    remarks: str | None = Form(default=None),
    payment_date: str | None = Form(default=None),
    current_user: User = Depends(get_current_resident),
    db: AsyncSession = Depends(get_db),
):
    """Submit a rent payment with a screenshot for admin approval."""
    try:
        logger.info("Entering into submit payment API")
        if method not in [m.value for m in PaymentMethod]:
            return _fail("Invalid payment method", status.HTTP_400_BAD_REQUEST)
        parsed_date = None
        if payment_date:
            try:
                from datetime import date as _date

                parsed_date = _date.fromisoformat(payment_date)
            except ValueError:
                return _fail("Payment date must be YYYY-MM-DD", status.HTTP_400_BAD_REQUEST)
        file_bytes = await screenshot.read()
        data = await payment_service.submit_payment(
            db,
            current_user,
            rent_cycle_id,
            amount,
            method,
            screenshot.filename,
            screenshot.content_type,
            file_bytes,
            transaction_ref=transaction_ref,
            method_detail=method_detail,
            remarks=remarks,
            payment_date=parsed_date,
        )
        logger.info("Task completed in submit payment API")
        return _ok("Payment submitted successfully", data, status.HTTP_201_CREATED)
    except LookupError:
        return _fail("Rent cycle not found", status.HTTP_404_NOT_FOUND)
    except PermissionError:
        return _fail("This rent cycle belongs to another resident", status.HTTP_403_FORBIDDEN)
    except ValueError as exc:
        message = str(exc)
        if "more than the remaining rent" in message:
            return _fail("Amount is more than the remaining rent", status.HTTP_400_BAD_REQUEST)
        if "already fully paid" in message:
            return _fail("This rent cycle is already fully paid", status.HTTP_400_BAD_REQUEST)
        if "cannot be in the future" in message:
            return _fail("Payment date cannot be in the future", status.HTTP_400_BAD_REQUEST)
        logger.error(f"Failed to submit payment: {exc}")
        return _fail("Payment could not be submitted", status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to submit payment: {e}", exc_info=True)
        return _fail("Failed to submit payment")
