"""Admin settings: one section at a time (Phase 10).

General info, rent defaults, security & notice, policies, payment
accounts and the admin's own account each have their own endpoint,
so one section's Save can never reset another section's values.
Rent duration is fixed at 30 days — the API refuses any other value.
"""

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.user import User
from app.schemas.admin.settings import (
    AccountUpdate,
    GeneralSettingsUpdate,
    PaymentAccountsUpdate,
    PoliciesUpdate,
    RentSettingsUpdate,
    SecuritySettingsUpdate,
)
from app.services.admin import settings_service

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/admin/settings", tags=["admin-settings"])


class SettingsUpdate(BaseModel):
    """Legacy full settings update. Fields are optional now: only
    the fields sent are changed."""

    rent_duration_days: int | None = Field(default=None, ge=1, le=365)
    grace_days: int | None = Field(default=None, ge=0, le=30)
    security_standard: int | None = Field(default=None, ge=0)


def _ok(message: str, data, code: int = status.HTTP_200_OK):
    """Build a success envelope response."""
    return JSONResponse(content={"succeed": True, "status": code, "message": message, "data": data}, status_code=code)


def _fail(message: str, code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
    """Build a generic failure envelope response."""
    return JSONResponse(content={"succeed": False, "status": code, "message": message, "data": None}, status_code=code)


@router.get("", dependencies=[Depends(JWTBearer())])
async def get_settings(request: Request, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Get the hostel's full settings."""
    try:
        logger.info("Entering into get settings API")
        data = await settings_service.get_settings(db, current_user.hostel_id, current_user)
        logger.info("Task completed in get settings API")
        return _ok("Settings fetched successfully", data)
    except LookupError:
        return _fail("Hostel not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch settings: {e}", exc_info=True)
        return _fail("Failed to fetch settings")


@router.put("", dependencies=[Depends(JWTBearer())])
async def update_settings(request: Request, payload: SettingsUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Legacy update: rent duration (must stay 30), grace days, security standard."""
    try:
        logger.info("Entering into update settings API")
        data = await settings_service.update_legacy(
            db, current_user.hostel_id, current_user,
            payload.rent_duration_days, payload.grace_days, payload.security_standard,
        )
        logger.info("Task completed in update settings API")
        return _ok("Settings updated successfully", data)
    except LookupError:
        return _fail("Hostel not found", status.HTTP_404_NOT_FOUND)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to update settings: {e}", exc_info=True)
        return _fail("Failed to update settings")


async def _section(db, current_user, fn, payload, message: str):
    """Run one section update with the shared error handling."""
    try:
        data = await fn(db, current_user.hostel_id, current_user, payload)
        return _ok(message, data)
    except LookupError:
        return _fail("Hostel not found", status.HTTP_404_NOT_FOUND)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to update settings section: {e}", exc_info=True)
        return _fail("Failed to update settings")


@router.put("/general", dependencies=[Depends(JWTBearer())])
async def update_general(request: Request, payload: GeneralSettingsUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Update public hostel information."""
    return await _section(db, current_user, settings_service.update_general, payload, "General information saved")


@router.put("/rent", dependencies=[Depends(JWTBearer())])
async def update_rent(request: Request, payload: RentSettingsUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Update rent defaults and grace days (future cycles only)."""
    return await _section(db, current_user, settings_service.update_rent, payload, "Rent settings saved")


@router.put("/security", dependencies=[Depends(JWTBearer())])
async def update_security(request: Request, payload: SecuritySettingsUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Update security standard, notice period and checkout policies."""
    return await _section(db, current_user, settings_service.update_security, payload, "Security settings saved")


@router.put("/policies", dependencies=[Depends(JWTBearer())])
async def update_policies(request: Request, payload: PoliciesUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Update the hostel rules and policy texts."""
    return await _section(db, current_user, settings_service.update_policies, payload, "Policies saved")


@router.put("/payment-accounts", dependencies=[Depends(JWTBearer())])
async def update_payment_accounts(request: Request, payload: PaymentAccountsUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Create or update the payment accounts."""
    return await _section(db, current_user, settings_service.update_payment_accounts, payload, "Payment methods saved")


@router.put("/account", dependencies=[Depends(JWTBearer())])
async def update_account(request: Request, payload: AccountUpdate, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Update the admin's own name and login phone."""
    try:
        logger.info("Entering into update account API")
        data = await settings_service.update_account(db, current_user, payload)
        logger.info("Task completed in update account API")
        return _ok("Account updated successfully", data)
    except ValueError as e:
        return _fail(str(e), status.HTTP_400_BAD_REQUEST)
    except Exception as e:
        logger.error(f"Failed to update account: {e}", exc_info=True)
        return _fail("Failed to update account")


@router.get("/audit", dependencies=[Depends(JWTBearer())])
async def list_audit(request: Request, current_user: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    """Newest settings changes, with who made them."""
    try:
        logger.info("Entering into list settings audit API")
        data = await settings_service.list_audit(db, current_user.hostel_id)
        logger.info("Task completed in list settings audit API")
        return _ok("Audit log fetched successfully", data)
    except Exception as e:
        logger.error(f"Failed to fetch audit log: {e}", exc_info=True)
        return _fail("Failed to fetch audit log")
