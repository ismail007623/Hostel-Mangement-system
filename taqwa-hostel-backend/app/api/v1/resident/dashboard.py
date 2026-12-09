"""Resident dashboard endpoint.

One call for the portal home page. The resident id is always taken
from the JWT; a resident can only ever see their own dashboard.
"""

from fastapi import APIRouter, Depends, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_resident
from app.core.database import get_db
from app.core.logging_config import get_logger
from app.core.security import JWTBearer
from app.models.user import User
from app.services.resident import dashboard_service

logger = get_logger(__name__)
router = APIRouter(prefix="/v1/resident", tags=["resident-dashboard"])


def _ok(message: str, data, code: int = status.HTTP_200_OK):
    """Build a success envelope response."""
    return JSONResponse(content={"succeed": True, "status": code, "message": message, "data": data}, status_code=code)


def _fail(message: str, code: int = status.HTTP_500_INTERNAL_SERVER_ERROR):
    """Build a generic failure envelope response."""
    return JSONResponse(content={"succeed": False, "status": code, "message": message, "data": None}, status_code=code)


@router.get("/dashboard", dependencies=[Depends(JWTBearer())])
async def get_dashboard(request: Request, current_user: User = Depends(get_current_resident), db: AsyncSession = Depends(get_db)):
    """Return the logged-in resident's dashboard."""
    try:
        logger.info("Entering into resident dashboard API")
        data = await dashboard_service.get_dashboard(db, current_user)
        logger.info("Task completed in resident dashboard API")
        return _ok("Dashboard fetched successfully", data)
    except LookupError:
        return _fail("Resident profile not found", status.HTTP_404_NOT_FOUND)
    except Exception as e:
        logger.error(f"Failed to fetch resident dashboard: {e}", exc_info=True)
        return _fail("Failed to fetch dashboard")
