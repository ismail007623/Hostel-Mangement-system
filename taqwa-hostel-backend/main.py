"""Taqwa Boys Hostel backend — FastAPI entry point.

FastAPI + async SQLAlchemy + Pydantic v2. Every endpoint returns the
Xeven envelope ``{"succeed": bool, "status": int, "message": str,
"data": ...}``. Validation errors (422) are converted to the same
envelope. Real errors are logged only; the frontend never sees them.

All routes live in ``app/api/v1/router.py``; this file only creates
the app, adds CORS, and includes that one router.
"""

import os
from pathlib import Path

import uvicorn
from fastapi import FastAPI, Query, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.database import engine, init_db
from app.core.logging_config import get_logger
from app.services.admin.payment_service import verify_proof_signature

logger = get_logger(__name__)
logger.info("Starting Taqwa Hostel FastAPI application")

# Create FastAPI app
app = FastAPI(title="Taqwa Boys Hostel API", version="1.1.0-phase2")

# Add CORS middleware — localhost frontend only for now.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Payment proofs are NOT served as public static files. A proof is
# only reachable through a short-lived signed URL (see
# payment_service.signed_proof_url), issued by the payment APIs to
# the admin or to the resident who owns the payment. Unsigned,
# expired or tampered links get a 404, so the file name alone is
# never enough to open a proof.
os.makedirs("uploads", exist_ok=True)


@app.get("/uploads/payments/{filename}")
async def serve_payment_proof(filename: str, sig: str = Query(default=""), exp: int = Query(default=0)):
    """Serve one payment proof behind a signed URL."""
    safe_name = Path(filename).name
    if safe_name != filename or not verify_proof_signature(safe_name, sig, exp):
        return JSONResponse(
            content={"succeed": False, "status": 404, "message": "Not found", "data": None},
            status_code=404,
        )
    path = (Path(settings.upload_dir) / "payments" / safe_name).resolve()
    base = (Path(settings.upload_dir) / "payments").resolve()
    if base not in path.parents or not path.is_file():
        return JSONResponse(
            content={"succeed": False, "status": 404, "message": "Not found", "data": None},
            status_code=404,
        )
    return FileResponse(path, media_type="image/png" if path.suffix.lower() == ".png" else "image/jpeg")


@app.exception_handler(RequestValidationError)
async def validation_handler(request: Request, exc: RequestValidationError):
    """Convert Pydantic 422 errors to the standard envelope.

    Field names are kept (so the frontend can highlight them) but no
    database or server internals are exposed.
    """
    logger.error(f"Validation failed: {exc.errors()}")
    return JSONResponse(
        content={
            "succeed": False,
            "status": status.HTTP_422_UNPROCESSABLE_ENTITY,
            "message": "Invalid data, please check fields",
            "data": {"errors": [{"field": ".".join(str(p) for p in e["loc"]), "message": e["msg"]} for e in exc.errors()]},
        },
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
    )


@app.on_event("startup")
async def on_startup() -> None:
    """Create tables on startup (SQLite dev / first run)."""
    await init_db()
    logger.info("Taqwa Hostel API started")


@app.on_event("shutdown")
async def on_shutdown() -> None:
    """Dispose the async engine so its driver threads can exit cleanly."""
    await engine.dispose()
    logger.info("Taqwa Hostel API stopped")


# Root route
@app.get("/")
async def root():
    """Welcome route."""
    logger.info("Root endpoint '/' was called")
    return JSONResponse(content={"message": "Hi, Welcome to Taqwa Boys Hostel"})


@app.get("/health")
async def health():
    """Health check (no auth)."""
    return {"succeed": True, "status": 200, "message": "OK", "data": {"service": "taqwa-hostel-api", "phase": 2}}


# Include your API routes
logger.info("Including API router")
app.include_router(api_router, prefix="/api")

# Run the server
if __name__ == "__main__":
    logger.info("Running the app using Uvicorn")
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
