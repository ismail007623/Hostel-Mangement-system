"""Phase 10 tests: Settings Management.

Covers the section endpoints (general / rent / security / policies /
payment accounts / account), the audit log, change password with
session revocation, the resident payment-methods list, public hostel
sync, and the guarantees that settings changes never rewrite
historical rent cycles.
"""

from tests.conftest import _auth, _login, client
from tests.test_phase2 import _admin_headers, _approve_resident, _make_room


def _phone(tag: int) -> str:
    """Valid 03XXXXXXXXX phone from a 6-digit tag."""
    return f"03010{tag:06d}"


def _cnic(tag: int) -> str:
    """Valid CNIC from a 6-digit tag."""
    return f"35202-{tag:06d}1-1"


async def _get_settings(headers: dict) -> dict:
    r = await client.get("/api/v1/admin/settings", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def test_get_settings_shape_and_defaults():
    """Full settings payload with the locked defaults."""
    admin = await _admin_headers()
    s = await _get_settings(admin)
    assert s["rent_duration_days"] == 30
    assert s["grace_days"] == 3
    assert s["security_standard"] == 10000
    assert s["default_monthly_rent"] == 8000
    assert s["notice_period_days"] == 30
    assert s["default_ac_amount"] == 0
    assert [a["method"] for a in s["payment_accounts"]] == ["Cash", "Bank", "Easypaisa", "JazzCash"]
    assert s["account"]["full_name"] == "Qari Abdul Majeed"


async def test_general_update_syncs_public_and_audits():
    """General info saves, shows on the public page, and is audited."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/general", json={
        "description": "A quiet boys hostel near UMT.",
        "whatsapp_number": "03004493800",
        "email": "taqwa@example.com",
        "facilities": ["WiFi", "Fridge", "Library"],
    }, headers=admin)
    assert r.status_code == 200, r.text
    s = r.json()["data"]
    assert s["description"] == "A quiet boys hostel near UMT."
    assert s["facilities"] == ["WiFi", "Fridge", "Library"]
    r = await client.get("/api/v1/public/hostel")
    assert r.json()["data"]["description"] == "A quiet boys hostel near UMT."
    assert r.json()["data"]["facilities"] == ["WiFi", "Fridge", "Library"]
    r = await client.get("/api/v1/admin/settings/audit", headers=admin)
    entries = r.json()["data"]
    assert any(e["section"] == "general" and e["field"] == "description" for e in entries)
    assert entries[0]["admin_name"] == "Qari Abdul Majeed"


async def test_general_validation():
    """Bad email, phone or logo URL is refused."""
    admin = await _admin_headers()
    for body in (
        {"email": "not-an-email"},
        {"contact_phone": "12345"},
        {"logo_url": "ftp://example.com/logo.png"},
        {"facilities": ["x" * 101]},
    ):
        r = await client.put("/api/v1/admin/settings/general", json=body, headers=admin)
        assert r.status_code == 422, (body, r.text)


async def test_rent_update_and_legacy_guards():
    """Rent defaults save; rent duration cannot leave 30; a partial
    legacy update never resets the fields it did not send."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/rent", json={
        "default_monthly_rent": 9000, "grace_days": 5, "default_ac_amount": 1500,
    }, headers=admin)
    assert r.status_code == 200, r.text
    s = r.json()["data"]
    assert s["default_monthly_rent"] == 9000 and s["grace_days"] == 5 and s["default_ac_amount"] == 1500
    r = await client.put("/api/v1/admin/settings", json={"rent_duration_days": 31}, headers=admin)
    assert r.status_code == 400, r.text
    assert "30 days" in r.json()["message"]
    before = await _get_settings(admin)
    r = await client.put("/api/v1/admin/settings", json={"grace_days": 7}, headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["security_standard"] == before["security_standard"]
    assert r.json()["data"]["grace_days"] == 7
    # Restore the locked defaults: later test files (Phase 7) assume
    # grace 3 and the 8000 default rent.
    r = await client.put("/api/v1/admin/settings/rent", json={
        "default_monthly_rent": 8000, "grace_days": 3, "default_ac_amount": 0,
    }, headers=admin)
    assert r.status_code == 200, r.text


async def test_rent_settings_never_rewrite_old_cycles():
    """Changing the default rent leaves an existing cycle's frozen
    total untouched."""
    _, seats = await _make_room("930")
    token = await _approve_resident(_phone(110001), _cnic(110001), seats[0], "2026-11-01")
    admin = await _admin_headers()
    r = await client.get("/api/v1/admin/residents?search=" + _phone(110001), headers=admin)
    rid = r.json()["data"]["items"][0]["id"]
    r = await client.get(f"/api/v1/admin/rent/residents/{rid}/ledger", headers=admin)
    assert r.json()["data"]["cycles"][0]["total_amount"] == 8000
    await client.put("/api/v1/admin/settings/rent", json={"default_monthly_rent": 9500}, headers=admin)
    r = await client.get(f"/api/v1/admin/rent/residents/{rid}/ledger", headers=admin)
    assert r.json()["data"]["cycles"][0]["total_amount"] == 8000
    assert r.json()["data"]["cycles"][0]["base_amount"] == 8000
    # Restore the 8000 default for later test files.
    r = await client.put("/api/v1/admin/settings/rent", json={"default_monthly_rent": 8000}, headers=admin)
    assert r.status_code == 200, r.text


async def test_security_and_policies_update():
    """Notice period, checkout policies and rules save and sync."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/security", json={
        "notice_period_days": 45, "refund_policy": "Security is refunded after room inspection.",
    }, headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["notice_period_days"] == 45
    r = await client.put("/api/v1/admin/settings/policies", json={
        "rules_text": "Gate closes at 12 AM.", "hostel_timings": "Gate 6 AM - 12 AM",
    }, headers=admin)
    assert r.status_code == 200, r.text
    r = await client.get("/api/v1/public/hostel")
    assert r.json()["data"]["rules_text"] == "Gate closes at 12 AM."
    assert r.json()["data"]["hostel_timings"] == "Gate 6 AM - 12 AM"
    # Restore the 30-day notice default.
    r = await client.put("/api/v1/admin/settings/security", json={"notice_period_days": 30}, headers=admin)
    assert r.status_code == 200, r.text


async def test_payment_accounts_resident_visibility():
    """Only active, usable methods reach the resident portal."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/payment-accounts", json={"accounts": [
        {"method": "Bank", "account_title": "Taqwa Boys Hostel", "provider_name": "Meezan Bank",
         "account_number": "01010123456789", "instructions": "Send to the hostel account.", "is_active": True},
        {"method": "Easypaisa", "account_title": "Qari Abdul Majeed", "wallet_number": "03004493800", "is_active": True},
        {"method": "Cash", "is_active": False},
        {"method": "JazzCash", "is_active": True},
    ]}, headers=admin)
    assert r.status_code == 200, r.text
    _, seats = await _make_room("931")
    token = await _approve_resident(_phone(110002), _cnic(110002), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await client.get("/api/v1/resident/payments/payment-methods", headers=headers)
    assert r.status_code == 200, r.text
    methods = {m["method"]: m for m in r.json()["data"]}
    # Bank has an account number, Easypaisa has a wallet number.
    assert methods["Bank"]["account_number"] == "01010123456789"
    assert methods["Easypaisa"]["wallet_number"] == "03004493800"
    # Cash is inactive and JazzCash has no wallet number: hidden.
    assert "Cash" not in methods and "JazzCash" not in methods
    # Disabling a method never touches history: the audit shows it.
    r = await client.get("/api/v1/admin/settings/audit", headers=admin)
    assert any(e["field"] == "Cash.is_active" for e in r.json()["data"])


async def test_payment_account_validation():
    """Unknown method, duplicate method, bad wallet number refused."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/payment-accounts", json={"accounts": [
        {"method": "Crypto", "is_active": True},
    ]}, headers=admin)
    assert r.status_code == 422, r.text
    r = await client.put("/api/v1/admin/settings/payment-accounts", json={"accounts": [
        {"method": "Bank", "is_active": True}, {"method": "Bank", "is_active": False},
    ]}, headers=admin)
    assert r.status_code == 422, r.text
    r = await client.put("/api/v1/admin/settings/payment-accounts", json={"accounts": [
        {"method": "Easypaisa", "wallet_number": "123", "is_active": True},
    ]}, headers=admin)
    assert r.status_code == 422, r.text


async def test_account_phone_change_needs_current_password():
    """The admin's login phone changes only with the current password,
    and the new phone becomes the login."""
    admin = await _admin_headers()
    r = await client.put("/api/v1/admin/settings/account", json={"phone": _phone(110003)}, headers=admin)
    assert r.status_code == 400, r.text
    r = await client.put("/api/v1/admin/settings/account", json={
        "phone": _phone(110003), "current_password": "WrongPass1",
    }, headers=admin)
    assert r.status_code == 400, r.text
    r = await client.put("/api/v1/admin/settings/account", json={
        "full_name": "Qari Abdul Majeed", "phone": _phone(110003), "current_password": "Taqwa@123",
    }, headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["phone"] == _phone(110003)
    # Log in with the new phone, then put the original phone back so
    # later tests still find the seed admin.
    await _login(_phone(110003), "Taqwa@123")
    headers = _auth((await _login(_phone(110003), "Taqwa@123"))["access_token"])
    r = await client.put("/api/v1/admin/settings/account", json={
        "phone": "03004493800", "current_password": "Taqwa@123",
    }, headers=headers)
    assert r.status_code == 200, r.text


async def test_change_password_flow():
    """Wrong current fails, weak new fails, success logs in with the
    new password and revokes the old refresh token."""
    from tests.conftest import ADMIN_PASS, ADMIN_PHONE

    login = await _login(ADMIN_PHONE, ADMIN_PASS)
    headers = _auth(login["access_token"])
    old_refresh = login["refresh_token"]
    r = await client.post("/api/v1/auth/change-password", json={
        "current_password": "WrongPass1", "new_password": "NewPass123",
    }, headers=headers)
    assert r.status_code == 400, r.text
    r = await client.post("/api/v1/auth/change-password", json={
        "current_password": ADMIN_PASS, "new_password": "short",
    }, headers=headers)
    assert r.status_code == 422, r.text
    r = await client.post("/api/v1/auth/change-password", json={
        "current_password": ADMIN_PASS, "new_password": "nodigits!",
    }, headers=headers)
    assert r.status_code == 400, r.text
    r = await client.post("/api/v1/auth/change-password", json={
        "current_password": ADMIN_PASS, "new_password": "NewPass123",
    }, headers=headers)
    assert r.status_code == 200, r.text
    r = await client.post("/api/v1/auth/login", json={"phone": ADMIN_PHONE, "password": ADMIN_PASS})
    assert r.status_code == 401, r.text
    await _login(ADMIN_PHONE, "NewPass123")
    r = await client.post("/api/v1/auth/refresh", json={"refresh_token": old_refresh})
    assert r.status_code == 401, r.text
    # Put the seed password back for the rest of the suite.
    headers = _auth((await _login(ADMIN_PHONE, "NewPass123"))["access_token"])
    r = await client.post("/api/v1/auth/change-password", json={
        "current_password": "NewPass123", "new_password": ADMIN_PASS,
    }, headers=headers)
    assert r.status_code == 200, r.text


async def test_resident_cannot_touch_admin_settings():
    """Admin settings are admin-only; the resident portal only sees
    the active payment methods."""
    _, seats = await _make_room("932")
    token = await _approve_resident(_phone(110004), _cnic(110004), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await client.get("/api/v1/admin/settings", headers=headers)
    assert r.status_code in (401, 403), r.text
    r = await client.put("/api/v1/admin/settings/rent", json={"grace_days": 1}, headers=headers)
    assert r.status_code in (401, 403), r.text
    r = await client.get("/api/v1/admin/settings/audit", headers=headers)
    assert r.status_code in (401, 403), r.text
