"""Admin dashboard: KPIs, finance, monthly series, recent activity."""

from fastapi import APIRouter, Depends, Query, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.user import User
from app.services.admin import dashboard_service

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/admin", tags=["admin-dashboard"])


@router.get("/dashboard", dependencies=[Depends(JWTBearer())])
async def get_dashboard(
    request: Request,
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return dashboard counts, finance KPIs, and pending attention for the admin's hostel."""
    try:
        logger.info("Entering into get dashboard API")
        data = await dashboard_service.get_dashboard(db, current_user.hostel_id)
        logger.info("Task completed in get dashboard API")
        return JSONResponse(
            content={"succeed": True, "status": status.HTTP_200_OK, "message": "Dashboard fetched successfully", "data": data},
            status_code=status.HTTP_200_OK,
        )
    except Exception as e:
        logger.error(f"Failed to fetch dashboard: {e}", exc_info=True)
        return JSONResponse(
            content={"succeed": False, "status": status.HTTP_500_INTERNAL_SERVER_ERROR, "message": "Failed to fetch dashboard", "data": None},
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@router.get("/dashboard/monthly-series", dependencies=[Depends(JWTBearer())])
async def get_monthly_series(
    request: Request,
    months: int = Query(default=6, ge=1, le=24),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return last N months of resident movement and rent collection."""
    try:
        logger.info("Entering into get monthly series API")
        data = await dashboard_service.get_monthly_series(db, current_user.hostel_id, months)
        logger.info("Task completed in get monthly series API")
        return JSONResponse(
            content={"succeed": True, "status": status.HTTP_200_OK, "message": "Monthly series fetched successfully", "data": data},
            status_code=status.HTTP_200_OK,
        )
    except Exception as e:
        logger.error(f"Failed to fetch monthly series: {e}", exc_info=True)
        return JSONResponse(
            content={"succeed": False, "status": status.HTTP_500_INTERNAL_SERVER_ERROR, "message": "Failed to fetch monthly series", "data": None},
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


@router.get("/dashboard/recent-activity", dependencies=[Depends(JWTBearer())])
async def get_recent_activity(
    request: Request,
    limit: int = Query(default=10, ge=1, le=50),
    current_user: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Return merged recent joins, departures, and approved payments."""
    try:
        logger.info("Entering into get recent activity API")
        data = await dashboard_service.get_recent_activity(db, current_user.hostel_id, limit)
        logger.info("Task completed in get recent activity API")
        return JSONResponse(
            content={"succeed": True, "status": status.HTTP_200_OK, "message": "Recent activity fetched successfully", "data": data},
            status_code=status.HTTP_200_OK,
        )
    except Exception as e:
        logger.error(f"Failed to fetch recent activity: {e}", exc_info=True)
        return JSONResponse(
            content={"succeed": False, "status": status.HTTP_500_INTERNAL_SERVER_ERROR, "message": "Failed to fetch recent activity", "data": None},
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )
