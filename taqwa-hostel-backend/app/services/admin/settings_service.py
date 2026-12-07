"""Admin settings service (Phase 10).

One section at a time: each update is partial (only the fields sent
change), validated by the section schema, and written to the audit
log field by field so an old value is never lost silently. Changing
rent defaults, grace days, security or notice rules never rewrites
historical rent cycles or payments — those rows carry their own
frozen snapshots.

Rent duration is fixed at 30 days (locked POC rule): the API refuses
any other value instead of silently ignoring it.
"""

import json

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logging_config import get_logger
from app.core.security import verify_password
from app.models.hostel import Hostel
from app.models.payment_account import HostelPaymentAccount
from app.models.setting_audit import SettingAuditLog
from app.models.user import User
from app.schemas.admin.settings import (
    AccountUpdate,
    GeneralSettingsUpdate,
    PaymentAccountsUpdate,
    PoliciesUpdate,
    RentSettingsUpdate,
    SecuritySettingsUpdate,
)
from app.services.auth_service import validate_new_password

logger = get_logger(__name__)

PAYMENT_METHODS = ("Cash", "Bank", "Easypaisa", "JazzCash")
RENT_DURATION_DAYS = 30


async def _hostel(db: AsyncSession, hostel_id: int) -> Hostel:
    """The hostel row, or LookupError."""
    result = await db.execute(select(Hostel).where(Hostel.id == hostel_id))
    hostel = result.scalars().first()
    if hostel is None:
        raise LookupError("Hostel not found")
    return hostel


def _display(value) -> str | None:
    """Audit-friendly text for a stored value."""
    if value is None:
        return None
    if isinstance(value, list):
        return ", ".join(str(v) for v in value)
    return str(value)


async def _audit(db: AsyncSession, hostel_id: int, admin_id: int, section: str, field: str, old, new) -> None:
    """Record one changed field (skipped when nothing changed)."""
    if _display(old) == _display(new):
        return
    db.add(
        SettingAuditLog(
            hostel_id=hostel_id,
            admin_id=admin_id,
            section=section,
            field=field,
            old_value=_display(old),
            new_value=_display(new),
        )
    )


async def _apply(
    db: AsyncSession, hostel: Hostel, admin_id: int, section: str, values: dict, skip_audit: set[str] = frozenset()
) -> None:
    """Set the given fields on the hostel row, auditing each change."""
    for field, new_value in values.items():
        old_value = getattr(hostel, field)
        setattr(hostel, field, new_value)
        if field not in skip_audit:
            await _audit(db, hostel.id, admin_id, section, field, old_value, new_value)


def _account_dict(account: HostelPaymentAccount | None, method: str) -> dict:
    """Serialize one payment method (a missing row = not set up yet)."""
    return {
        "method": method,
        "account_title": account.account_title if account else None,
        "provider_name": account.provider_name if account else None,
        "account_number": account.account_number if account else None,
        "wallet_number": account.wallet_number if account else None,
        "instructions": account.instructions if account else None,
        "is_active": account.is_active if account else True,
    }


async def _accounts(db: AsyncSession, hostel_id: int) -> dict[str, HostelPaymentAccount]:
    """Payment account rows keyed by method."""
    result = await db.execute(
        select(HostelPaymentAccount).where(HostelPaymentAccount.hostel_id == hostel_id)
    )
    return {row.method: row for row in result.scalars().all()}


async def get_settings(db: AsyncSession, hostel_id: int, admin: User) -> dict:
    """The whole settings page in one payload."""
    hostel = await _hostel(db, hostel_id)
    accounts = await _accounts(db, hostel_id)
    return {
        "hostel_id": hostel.id,
        "name": hostel.name,
        "slug": hostel.slug,
        "description": hostel.description,
        "address": hostel.address,
        "contact_phone": hostel.contact_phone,
        "whatsapp_number": hostel.whatsapp_number,
        "email": hostel.email,
        "logo_url": hostel.logo_url,
        "facilities": hostel.facilities_list(),
        "image_urls": hostel.image_url_list(),
        "rent_duration_days": hostel.rent_duration_days,
        "grace_days": hostel.grace_days,
        "security_standard": hostel.security_standard,
        "default_monthly_rent": hostel.default_monthly_rent,
        "notice_period_days": hostel.notice_period_days,
        "default_ac_amount": hostel.default_ac_amount,
        "default_cooler_amount": hostel.default_cooler_amount,
        "default_geyser_amount": hostel.default_geyser_amount,
        "rules_text": hostel.rules_text,
        "admission_requirements": hostel.admission_requirements,
        "payment_policy": hostel.payment_policy,
        "notice_policy": hostel.notice_policy,
        "security_terms": hostel.security_terms,
        "hostel_timings": hostel.hostel_timings,
        "checkout_rules": hostel.checkout_rules,
        "refund_policy": hostel.refund_policy,
        "deduction_policy": hostel.deduction_policy,
        "final_month_policy": hostel.final_month_policy,
        "payment_accounts": [_account_dict(accounts.get(m), m) for m in PAYMENT_METHODS],
        "account": {"full_name": admin.full_name, "phone": admin.phone},
    }


async def _save(db: AsyncSession, hostel: Hostel, admin: User) -> dict:
    """Commit one section save and return the full settings payload."""
    await db.commit()
    await db.refresh(hostel)
    return await get_settings(db, hostel.id, admin)


async def update_general(db: AsyncSession, hostel_id: int, admin: User, payload: GeneralSettingsUpdate) -> dict:
    """Update public hostel information."""
    hostel = await _hostel(db, hostel_id)
    values = payload.model_dump(exclude_none=True)
    # Audit the lists in readable form before they become JSON strings.
    for field in ("facilities", "image_urls"):
        if field in values:
            await _audit(
                db, hostel_id, admin.id, "general", field,
                hostel.facilities_list() if field == "facilities" else hostel.image_url_list(),
                values[field],
            )
    if "facilities" in values:
        values["facilities"] = json.dumps(values["facilities"])
    if "image_urls" in values:
        values["image_urls"] = json.dumps(values["image_urls"])
    await _apply(db, hostel, admin.id, "general", values, skip_audit={"facilities", "image_urls"})
    return await _save(db, hostel, admin)


async def update_rent(db: AsyncSession, hostel_id: int, admin: User, payload: RentSettingsUpdate) -> dict:
    """Update rent defaults and grace days. Applies to future cycles
    only; existing cycles keep their frozen totals."""
    hostel = await _hostel(db, hostel_id)
    values = payload.model_dump(exclude_none=True)
    await _apply(db, hostel, admin.id, "rent", values)
    return await _save(db, hostel, admin)


async def update_security(db: AsyncSession, hostel_id: int, admin: User, payload: SecuritySettingsUpdate) -> dict:
    """Update security standard, notice period and checkout policies."""
    hostel = await _hostel(db, hostel_id)
    values = payload.model_dump(exclude_none=True)
    await _apply(db, hostel, admin.id, "security", values)
    return await _save(db, hostel, admin)


async def update_policies(db: AsyncSession, hostel_id: int, admin: User, payload: PoliciesUpdate) -> dict:
    """Update the hostel rules and policy texts."""
    hostel = await _hostel(db, hostel_id)
    values = payload.model_dump(exclude_none=True)
    await _apply(db, hostel, admin.id, "policies", values)
    return await _save(db, hostel, admin)


async def update_legacy(
    db: AsyncSession,
    hostel_id: int,
    admin: User,
    rent_duration_days: int | None,
    grace_days: int | None,
    security_standard: int | None,
) -> dict:
    """The old PUT /settings endpoint, now partial: only sent fields
    change, and rent duration must stay 30 days."""
    hostel = await _hostel(db, hostel_id)
    if rent_duration_days is not None and rent_duration_days != RENT_DURATION_DAYS:
        raise ValueError("Rent duration is fixed at 30 days")
    values = {}
    if grace_days is not None:
        values["grace_days"] = grace_days
    if security_standard is not None:
        values["security_standard"] = security_standard
    await _apply(db, hostel, admin.id, "rent", values)
    return await _save(db, hostel, admin)


async def update_payment_accounts(
    db: AsyncSession, hostel_id: int, admin: User, payload: PaymentAccountsUpdate
) -> dict:
    """Create or update the payment accounts, one row per method.

    Disabling a method never touches historical payments — it only
    hides the method from the resident portal from then on.
    """
    hostel = await _hostel(db, hostel_id)
    accounts = await _accounts(db, hostel_id)
    for item in payload.accounts:
        values = item.model_dump(exclude_none=True)
        method = values.pop("method")
        row = accounts.get(method)
        if row is None:
            row = HostelPaymentAccount(hostel_id=hostel_id, method=method)
            db.add(row)
            await db.flush()
        for field, new_value in values.items():
            old_value = getattr(row, field)
            setattr(row, field, new_value)
            await _audit(db, hostel_id, admin.id, "payments", f"{method}.{field}", old_value, new_value)
    return await _save(db, hostel, admin)


async def list_active_payment_methods(db: AsyncSession, hostel_id: int) -> list[dict]:
    """Payment methods the resident portal shows.

    A method is shown only when it is active and usable: Cash needs
    nothing but the method itself, Bank needs an account number, and
    the wallets need a wallet number.
    """
    accounts = await _accounts(db, hostel_id)
    out = []
    for method in PAYMENT_METHODS:
        row = accounts.get(method)
        if row is None or not row.is_active:
            continue
        if method == "Bank" and not (row.account_number or "").strip():
            continue
        if method in ("Easypaisa", "JazzCash") and not (row.wallet_number or "").strip():
            continue
        out.append(_account_dict(row, method))
    return out


async def update_account(db: AsyncSession, user: User, payload: AccountUpdate) -> dict:
    """Update the admin's own name and login phone.

    A phone change needs the current password (it is the login
    identity) and must stay unique across all users.
    """
    try:
        logger.info("Updating admin account")
        values = payload.model_dump(exclude_none=True)
        if "phone" in values and values["phone"] != user.phone:
            if not payload.current_password or not verify_password(payload.current_password, user.password_hash):
                raise ValueError("Current password is required to change the phone number")
            result = await db.execute(select(User).where(User.phone == values["phone"], User.id != user.id))
            if result.scalars().first():
                raise ValueError("Phone already registered")
            user.phone = values["phone"]
        if "full_name" in values:
            user.full_name = values["full_name"]
        await db.commit()
        await db.refresh(user)
        logger.info("Admin account updated successfully.")
        return {"full_name": user.full_name, "phone": user.phone}
    except ValueError:
        raise
    except Exception as e:
        logger.error(f"Database error while updating admin account: {e}")
        raise Exception(f"Database error while updating admin account: {e}")


async def list_audit(db: AsyncSession, hostel_id: int, limit: int = 20) -> list[dict]:
    """Newest settings changes, with the admin who made them."""
    result = await db.execute(
        select(SettingAuditLog)
        .where(SettingAuditLog.hostel_id == hostel_id)
        .order_by(SettingAuditLog.created_at.desc(), SettingAuditLog.id.desc())
        .limit(limit)
    )
    rows = result.scalars().all()
    out = []
    for row in rows:
        admin_name = None
        if row.admin_id:
            result = await db.execute(select(User).where(User.id == row.admin_id))
            admin = result.scalars().first()
            admin_name = admin.full_name if admin else None
        out.append(
            {
                "id": row.id,
                "section": row.section,
                "field": row.field,
                "old_value": row.old_value,
                "new_value": row.new_value,
                "admin_name": admin_name,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
        )
    return out
