"""Phase 9 tests: Profile Edit Requests.

Covers resident submission (pending vs guardian-only immediate),
duplicate/conflicting pending prevention, no-op and restricted-field
rejection, approval (field sync + login identity + duplicate-approval
block), rejection (mandatory reason, profile preserved, reason visible
in the resident portal), stale-request detection, unauthorized access,
the detail comparison, and review audit fields.
"""

from sqlalchemy import select

from tests.conftest import ADMIN_PASS, ADMIN_PHONE, TestingSession, _auth, _login, client
from tests.test_phase2 import _admin_headers, _approve_resident, _make_room
from app.models.hostel import Hostel
from app.models.user import User, UserRole
from app.core.security import hash_password


def _phone(tag: int) -> str:
    """Valid 03XXXXXXXXX phone from a 6-digit tag."""
    return f"03009{tag:06d}"


def _cnic(tag: int) -> str:
    """Valid CNIC from a 6-digit tag."""
    return f"35202-{tag:06d}1-1"


async def _resident_id(headers: dict, phone: str) -> int:
    """Admin resident id for a phone (residents list is paginated)."""
    r = await client.get(f"/api/v1/admin/residents?search={phone}", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]["items"][0]["id"]


async def _submit(headers: dict, body: dict):
    """Submit an edit request as the resident."""
    return await client.post("/api/v1/resident/profile/edit-request", json=body, headers=headers)


async def test_submit_name_change_is_pending_and_profile_unchanged():
    """Name change creates a pending request; the profile stays put."""
    _, seats = await _make_room("910")
    token = await _approve_resident(_phone(900001), _cnic(900001), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"full_name": "Ali Raza", "reason": "My name was spelled wrong"})
    assert r.status_code == 201, r.text
    data = r.json()["data"]
    assert data["applied"] is False
    req = data["request"]
    assert req["status"] == "pending"
    assert req["requested_changes"] == {"full_name": "Ali Raza"}
    assert req["request_reason"] == "My name was spelled wrong"
    admin = await _admin_headers()
    rid = await _resident_id(admin, _phone(900001))
    r = await client.get(f"/api/v1/admin/residents/{rid}", headers=admin)
    assert r.json()["data"]["full_name"] == "Test Resident"


async def test_guardian_only_change_applies_immediately():
    """Guardian-only changes apply at once and create no request row."""
    _, seats = await _make_room("911")
    token = await _approve_resident(_phone(900002), _cnic(900002), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"guardian_phone": "03009998888"})
    assert r.status_code == 201, r.text
    assert r.json()["data"]["applied"] is True
    r = await client.get("/api/v1/resident/profile/edit-requests", headers=headers)
    assert r.json()["data"] == []


async def test_father_name_approve_applies():
    """Father name is requestable and lands on the resident on approval."""
    _, seats = await _make_room("912")
    token = await _approve_resident(_phone(900003), _cnic(900003), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"father_name": "Chaudhry Sahib"})
    req_id = r.json()["data"]["request"]["id"]
    admin = await _admin_headers()
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["status"] == "approved"
    assert "Father's name" in r.json()["data"]["applied_fields"]
    rid = await _resident_id(admin, _phone(900003))
    r = await client.get(f"/api/v1/admin/residents/{rid}", headers=admin)
    assert r.json()["data"]["father_name"] == "Chaudhry Sahib"


async def test_duplicate_pending_blocked_but_other_field_allowed():
    """A second pending request for the same field is refused; a
    different field is allowed while the first is still pending."""
    _, seats = await _make_room("913")
    token = await _approve_resident(_phone(900004), _cnic(900004), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"phone": _phone(900104)})
    assert r.status_code == 201, r.text
    r = await _submit(headers, {"phone": _phone(900204)})
    assert r.status_code == 400, r.text
    assert "pending request" in r.json()["message"]
    r = await _submit(headers, {"cnic_number": _cnic(900304)})
    assert r.status_code == 201, r.text


async def test_noop_submission_rejected():
    """Requesting the value the profile already has is refused."""
    _, seats = await _make_room("914")
    token = await _approve_resident(_phone(900005), _cnic(900005), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"full_name": "Test Resident"})
    assert r.status_code == 400, r.text
    assert "already match" in r.json()["message"]


async def test_restricted_field_rejected():
    """Rent, seat and role are not editable through edit requests."""
    _, seats = await _make_room("915")
    token = await _approve_resident(_phone(900006), _cnic(900006), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"monthly_rent": 9000})
    assert r.status_code == 422, r.text
    r = await _submit(headers, {"full_name": "New Name", "monthly_rent": 9000, "seat_id": 1})
    assert r.status_code == 201, r.text
    assert "monthly_rent" not in r.json()["data"]["request"]["requested_changes"]
    assert "seat_id" not in r.json()["data"]["request"]["requested_changes"]


async def test_approve_phone_syncs_login_and_duplicate_approve_blocked():
    """Approving a phone change moves the login; approving twice fails."""
    _, seats = await _make_room("916")
    token = await _approve_resident(_phone(900007), _cnic(900007), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"phone": _phone(900107)})
    req_id = r.json()["data"]["request"]["id"]
    admin = await _admin_headers()
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["reviewed_at"] is not None
    assert r.json()["data"]["reviewed_by_name"] == "Qari Abdul Majeed"
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 400, r.text
    new_login = await _login(_phone(900107), "Resident1")
    assert new_login["access_token"]
    r = await client.post("/api/v1/auth/login", json={"phone": _phone(900007), "password": "Resident1"})
    assert r.status_code != 200


async def test_approve_duplicate_phone_blocked():
    """If another resident took the phone meanwhile, approval fails
    and the request stays pending."""
    _, seats_a = await _make_room("917")
    _, seats_b = await _make_room("918")
    token_a = await _approve_resident(_phone(900008), _cnic(900008), seats_a[0], "2026-11-01")
    headers_a = _auth(token_a["access_token"])
    r = await _submit(headers_a, {"phone": _phone(900108)})
    req_id = r.json()["data"]["request"]["id"]
    await _approve_resident(_phone(900108), _cnic(900208), seats_b[0], "2026-11-01")
    admin = await _admin_headers()
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 400, r.text
    assert "already registered" in r.json()["message"]
    r = await client.get(f"/api/v1/admin/profile-edit-requests/{req_id}", headers=admin)
    assert r.json()["data"]["status"] == "pending"


async def test_reject_requires_reason_and_corrected_resubmit_allowed():
    """Reject needs a reason, changes nothing, shows the reason in
    the resident portal, and the resident can send a fixed request."""
    _, seats = await _make_room("919")
    token = await _approve_resident(_phone(900009), _cnic(900009), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"full_name": "Wrong Name"})
    req_id = r.json()["data"]["request"]["id"]
    admin = await _admin_headers()
    r = await client.post(
        f"/api/v1/admin/profile-edit-requests/{req_id}/reject", json={"reason": ""}, headers=admin
    )
    assert r.status_code == 422, r.text
    r = await client.post(
        f"/api/v1/admin/profile-edit-requests/{req_id}/reject",
        json={"reason": "Name does not match the CNIC"},
        headers=admin,
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["status"] == "rejected"
    assert r.json()["data"]["reason"] == "Name does not match the CNIC"
    assert r.json()["data"]["reviewed_at"] is not None
    rid = await _resident_id(admin, _phone(900009))
    r = await client.get(f"/api/v1/admin/residents/{rid}", headers=admin)
    assert r.json()["data"]["full_name"] == "Test Resident"
    r = await client.get("/api/v1/resident/profile/edit-requests", headers=headers)
    own = r.json()["data"][0]
    assert own["status"] == "rejected" and own["reason"] == "Name does not match the CNIC"
    r = await _submit(headers, {"full_name": "Ali Raza"})
    assert r.status_code == 201, r.text


async def test_stale_request_blocked_and_flagged():
    """When the profile already has the requested value, the detail
    view flags it stale and approval is refused."""
    _, seats = await _make_room("920")
    token = await _approve_resident(_phone(900010), _cnic(900010), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"phone": _phone(900110)})
    req_id = r.json()["data"]["request"]["id"]
    # The admin changed the phone through another channel first.
    async with TestingSession() as db:
        result = await db.execute(select(User).where(User.phone == _phone(900010)))
        user = result.scalars().first()
        user.phone = _phone(900110)
        await db.commit()
    admin = await _admin_headers()
    r = await client.get(f"/api/v1/admin/profile-edit-requests/{req_id}", headers=admin)
    assert r.status_code == 200, r.text
    detail = r.json()["data"]
    assert detail["stale"] is True
    assert detail["comparison"][0]["stale"] is True
    assert detail["comparison"][0]["current"] == _phone(900110)
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 400, r.text
    assert "already applied" in r.json()["message"]


async def test_unauthorized_access_blocked():
    """Residents cannot approve, cannot see each other's requests,
    and an admin from another hostel cannot see this hostel's."""
    _, seats = await _make_room("921")
    token_a = await _approve_resident(_phone(900011), _cnic(900011), seats[0], "2026-11-01")
    headers_a = _auth(token_a["access_token"])
    r = await _submit(headers_a, {"full_name": "Ali Raza"})
    req_id = r.json()["data"]["request"]["id"]
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=headers_a)
    assert r.status_code in (401, 403), r.text
    token_b = await _approve_resident(_phone(900111), _cnic(900111), seats[1], "2026-11-01")
    headers_b = _auth(token_b["access_token"])
    r = await client.get("/api/v1/resident/profile/edit-requests", headers=headers_b)
    assert r.json()["data"] == []
    async with TestingSession() as db:
        hostel = Hostel(name="Other Hostel", slug="other-hostel", address="x", contact_phone="03002223333")
        db.add(hostel)
        await db.commit()
        await db.refresh(hostel)
        other = User(
            hostel_id=hostel.id, role=UserRole.ADMIN.value, full_name="Other Admin",
            phone="03002223333", password_hash=hash_password("OtherAdmin1"), is_active=True,
        )
        db.add(other)
        await db.commit()
    other_login = await _login("03002223333", "OtherAdmin1")
    other_headers = _auth(other_login["access_token"])
    r = await client.get(f"/api/v1/admin/profile-edit-requests/{req_id}", headers=other_headers)
    assert r.status_code == 404, r.text
    r = await client.get("/api/v1/admin/profile-edit-requests", headers=other_headers)
    assert r.json()["data"] == []


async def test_detail_comparison_and_accommodation():
    """Detail shows current vs requested, the room, and the resident's
    reason; approving a mixed request skips the stale field."""
    room_id, seats = await _make_room("922")
    token = await _approve_resident(_phone(900012), _cnic(900012), seats[0], "2026-11-01")
    headers = _auth(token["access_token"])
    r = await _submit(headers, {"full_name": "Ali Raza", "guardian_phone": "03009997777", "reason": "Spelling fix"})
    req_id = r.json()["data"]["request"]["id"]
    admin = await _admin_headers()
    r = await client.get(f"/api/v1/admin/profile-edit-requests/{req_id}", headers=admin)
    assert r.status_code == 200, r.text
    detail = r.json()["data"]
    assert detail["room_number"] == "922"
    assert detail["request_reason"] == "Spelling fix"
    by_field = {row["field"]: row for row in detail["comparison"]}
    assert by_field["full_name"]["current"] == "Test Resident"
    assert by_field["full_name"]["requested"] == "Ali Raza"
    assert by_field["full_name"]["stale"] is False
    assert by_field["guardian_phone"]["current"] == "03003334444"
    # The admin already fixed the guardian number through the direct
    # guardian edit, so that field is stale at approval time.
    async with TestingSession() as db:
        from app.models.resident import Resident
        result = await db.execute(select(Resident).where(Resident.id == detail["resident_id"]))
        resident = result.scalars().first()
        resident.guardian_phone = "03009997777"
        await db.commit()
    r = await client.post(f"/api/v1/admin/profile-edit-requests/{req_id}/approve", headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["applied_fields"] == ["Full name"]
    assert r.json()["data"]["skipped_fields"] == ["Guardian phone"]
    rid = await _resident_id(admin, _phone(900012))
    r = await client.get(f"/api/v1/admin/residents/{rid}", headers=admin)
    assert r.json()["data"]["full_name"] == "Ali Raza"
    assert r.json()["data"]["guardian_phone"] == "03009997777"
