"""Phase 11 tests: Resident Portal (dashboard, room, rent ledger,
transfer history, payment date, notice/checkout display, resident
password change, role isolation).

Reuses the Phase 2 helpers; tags start at 120001 so no phone/CNIC
collides with earlier phase files.
"""

from datetime import date, timedelta

from sqlalchemy import select

from tests.conftest import TestingSession, _auth, _login, client
from tests.test_phase2 import PNG_BYTES, _admin_headers, _approve_resident, _make_room, _submit_payment
from app.models.resident import Resident


def _phone(tag: int) -> str:
    """Valid 11-digit phone for a tag."""
    return f"03012{tag:06d}"


def _cnic(tag: int) -> str:
    """Valid CNIC for a tag."""
    return f"35202-{tag:06d}1-1"


async def _resident_id(headers: dict, phone: str) -> int:
    """Admin lookup of a resident id by phone."""
    r = await client.get(f"/api/v1/admin/residents?search={phone}", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]["items"][0]["id"]


async def _submit_with_date(headers: dict, cycle_id: int, amount: int, payment_date: str):
    """Submit a payment with an explicit payment date."""
    return await client.post(
        "/api/v1/resident/payments",
        data={
            "rent_cycle_id": str(cycle_id),
            "amount": str(amount),
            "method": "JazzCash",
            "payment_date": payment_date,
        },
        files={"screenshot": ("receipt.png", PNG_BYTES, "image/png")},
        headers=headers,
    )


async def test_dashboard_returns_own_room_rent_and_status():
    """Dashboard: own room, monthly total, outstanding, next due, status, pending count."""
    _room_id, seat_ids = await _make_room("940")
    start = (date.today() - timedelta(days=70)).isoformat()
    resident = await _approve_resident(_phone(120001), _cnic(120001), seat_ids[0], start)
    headers = _auth(resident["access_token"])
    r = await client.get("/api/v1/resident/dashboard", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["full_name"] == "Test Resident"
    assert d["status"] == "active"
    assert d["room"]["room_number"] == "940"
    assert d["room"]["seat_label"] is not None
    assert d["monthly_total"] == 8000
    # 3 cycles after catch-up (70 days back): outstanding 24000.
    assert d["outstanding"] == 24000
    assert d["total_expected"] == 24000
    assert d["total_paid"] == 0
    assert d["previous_unpaid"] == 16000
    assert d["open_cycles_count"] == 3
    assert d["next_due_date"] is not None
    assert d["pending_payments_count"] == 0
    assert d["security_paid"] == 10000
    assert d["hostel"]["contact_phone"] is not None


async def test_dashboard_isolated_between_residents_and_admin_blocked():
    """Resident B sees only B's numbers; the admin cannot open a resident dashboard."""
    _room_id, seat_ids = await _make_room("941")
    a = await _approve_resident(_phone(120002), _cnic(120002), seat_ids[0], date.today().isoformat(), rent=8000)
    _room2, seats2 = await _make_room("942")
    b = await _approve_resident(_phone(120003), _cnic(120003), seats2[0], date.today().isoformat(), rent=9000)
    da = (await client.get("/api/v1/resident/dashboard", headers=_auth(a["access_token"]))).json()["data"]
    db = (await client.get("/api/v1/resident/dashboard", headers=_auth(b["access_token"]))).json()["data"]
    assert da["phone"] == _phone(120002) and da["monthly_total"] == 8000
    assert db["phone"] == _phone(120003) and db["monthly_total"] == 9000
    assert da["room"]["room_number"] == "941" and db["room"]["room_number"] == "942"
    admin = await _admin_headers()
    r = await client.get("/api/v1/resident/dashboard", headers=admin)
    assert r.status_code in (401, 403), r.text


async def test_my_room_shows_capacity_extras_and_empty_transfers():
    """My room: seat count from the 2-seater room, no transfers yet, status active."""
    _room_id, seat_ids = await _make_room("943", "2-seater")
    resident = await _approve_resident(_phone(120004), _cnic(120004), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    r = await client.get("/api/v1/resident/my-room", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["room_number"] == "943"
    assert d["seat_count"] == 2
    assert d["status"] == "active"
    assert d["notice_date"] is None and d["expected_checkout_date"] is None and d["checkout_date"] is None
    assert d["transfers"] == []
    assert d["monthly_total"] == 8000


async def test_transfer_is_recorded_in_history():
    """After an admin transfer, my-room shows one history row, old room -> new room."""
    _room_id, seat_ids = await _make_room("944")
    _room2, seats2 = await _make_room("945")
    resident = await _approve_resident(_phone(120005), _cnic(120005), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    admin = await _admin_headers()
    rid = await _resident_id(admin, _phone(120005))
    r = await client.post(
        f"/api/v1/admin/residents/{rid}/transfer", json={"seat_id": seats2[0]}, headers=admin
    )
    assert r.status_code == 200, r.text
    r = await client.get("/api/v1/resident/my-room", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["room_number"] == "945"
    assert len(d["transfers"]) == 1
    t = d["transfers"][0]
    assert t["from_room_number"] == "944" and t["to_room_number"] == "945"
    assert t["from_seat_label"] is not None and t["to_seat_label"] is not None


async def test_resident_ledger_reconciles_and_distinguishes_partial_overdue():
    """Ledger totals reconcile; partial+overdue shows both, plain overdue shows one."""
    _room_id, seat_ids = await _make_room("946")
    start = (date.today() - timedelta(days=70)).isoformat()
    resident = await _approve_resident(_phone(120006), _cnic(120006), seat_ids[0], start)
    headers = _auth(resident["access_token"])
    admin = await _admin_headers()
    rid = await _resident_id(admin, _phone(120006))
    r = await client.get("/api/v1/resident/rent/ledger", headers=headers)
    assert r.status_code == 200, r.text
    led = r.json()["data"]
    assert led["total_expected"] == led["total_paid"] + led["total_outstanding"]
    assert led["total_expected"] == 24000 and led["previous_unpaid"] == 16000
    assert len(led["cycles"]) == 3
    oldest = led["cycles"][-1]
    # Record 3000 on the oldest cycle (due 40 days ago) as the admin.
    r = await client.post(
        "/api/v1/admin/payments",
        json={"resident_id": rid, "rent_cycle_id": oldest["id"], "amount": 3000, "method": "Cash"},
        headers=admin,
    )
    assert r.status_code == 201, r.text
    r = await client.get("/api/v1/resident/rent/ledger", headers=headers)
    led = r.json()["data"]
    assert led["total_paid"] == 3000 and led["total_outstanding"] == 21000
    assert led["total_expected"] == led["total_paid"] + led["total_outstanding"]
    by_status = {c["id"]: c for c in led["cycles"]}
    assert by_status[oldest["id"]]["display_status"] == "Partially paid • Overdue"
    assert by_status[oldest["id"]]["is_partial"] is True
    assert by_status[oldest["id"]]["is_overdue"] is True
    middle = [c for c in led["cycles"] if c["id"] != oldest["id"] and c["remaining"] > 0 and c["start_date"] < led["cycles"][0]["start_date"]]
    assert middle[0]["display_status"] == "Overdue"
    assert middle[0]["is_partial"] is False
    assert led["cycles"][0]["display_status"] == "Upcoming"


async def test_payment_date_stored_and_future_rejected():
    """A past payment date is stored; a future date is refused."""
    _room_id, seat_ids = await _make_room("947")
    resident = await _approve_resident(_phone(120007), _cnic(120007), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    r = await client.get("/api/v1/resident/rent/current", headers=headers)
    cycle_id = r.json()["data"]["id"]
    past = (date.today() - timedelta(days=2)).isoformat()
    r = await _submit_with_date(headers, cycle_id, 1000, past)
    assert r.status_code == 201, r.text
    assert r.json()["data"]["payment_date"] == past
    assert r.json()["data"]["status"] == "pending"
    future = (date.today() + timedelta(days=5)).isoformat()
    r = await _submit_with_date(headers, cycle_id, 1000, future)
    assert r.status_code == 400, r.text


async def test_submit_to_older_open_cycle_keeps_balances_pending():
    """Paying an older open cycle works and leaves balances unchanged until approval."""
    _room_id, seat_ids = await _make_room("948")
    start = (date.today() - timedelta(days=70)).isoformat()
    resident = await _approve_resident(_phone(120008), _cnic(120008), seat_ids[0], start)
    headers = _auth(resident["access_token"])
    r = await client.get("/api/v1/resident/rent/ledger", headers=headers)
    led = r.json()["data"]
    assert len(led["cycles"]) == 3 and led["total_outstanding"] == 24000
    oldest = led["cycles"][-1]
    r = await _submit_payment(headers, oldest["id"], 5000)
    assert r.status_code == 201, r.text
    assert r.json()["data"]["status"] == "pending"
    r = await client.get("/api/v1/resident/rent/ledger", headers=headers)
    led = r.json()["data"]
    assert led["total_outstanding"] == 24000
    assert led["total_paid"] == 0


async def test_get_me_returns_identity_and_status_fields():
    """GET /me returns the resident's own identity fields and status."""
    _room_id, seat_ids = await _make_room("949")
    resident = await _approve_resident(_phone(120009), _cnic(120009), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    r = await client.get("/api/v1/resident/me", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["father_name"] == "Test Father"
    assert d["guardian_phone"] == "03003334444"
    assert d["cnic_number"] == _cnic(120009)
    assert d["status"] == "active"
    assert d["phone"] == _phone(120009)


async def test_on_notice_dashboard_shows_dates_and_remaining_days():
    """On Notice: dashboard shows notice date, expected checkout and remaining days."""
    _room_id, seat_ids = await _make_room("950")
    resident = await _approve_resident(_phone(120010), _cnic(120010), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    admin = await _admin_headers()
    rid = await _resident_id(admin, _phone(120010))
    notice = date.today()
    expected = date.today() + timedelta(days=25)
    async with TestingSession() as db:
        result = await db.execute(select(Resident).where(Resident.id == rid))
        row = result.scalars().first()
        row.status = "on_notice"
        row.notice_date = notice
        row.expected_checkout_date = expected
        await db.commit()
    r = await client.get("/api/v1/resident/dashboard", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["status"] == "on_notice"
    assert d["notice_date"] == notice.isoformat()
    assert d["expected_checkout_date"] == expected.isoformat()
    assert d["notice_remaining_days"] == 25


async def test_checked_out_dashboard_keeps_balance_and_checkout_date():
    """Checked Out: dashboard shows the checkout date and the unpaid balance stays visible."""
    _room_id, seat_ids = await _make_room("951")
    start = (date.today() - timedelta(days=40)).isoformat()
    resident = await _approve_resident(_phone(120011), _cnic(120011), seat_ids[0], start)
    headers = _auth(resident["access_token"])
    admin = await _admin_headers()
    rid = await _resident_id(admin, _phone(120011))
    checkout = date.today()
    async with TestingSession() as db:
        result = await db.execute(select(Resident).where(Resident.id == rid))
        row = result.scalars().first()
        row.status = "checked_out"
        row.checkout_date = checkout
        await db.commit()
    r = await client.get("/api/v1/resident/dashboard", headers=headers)
    assert r.status_code == 200, r.text
    d = r.json()["data"]
    assert d["status"] == "checked_out"
    assert d["checkout_date"] == checkout.isoformat()
    # Only the first cycle exists (start -40, due -10): checked-out
    # residents get no new cycles, so 8000 is owed, not 16000.
    assert d["outstanding"] == 8000
    assert d["open_cycles_count"] == 1


async def test_resident_change_password():
    """A resident can change their own password; the old one stops working."""
    _room_id, seat_ids = await _make_room("952")
    resident = await _approve_resident(_phone(120012), _cnic(120012), seat_ids[0], date.today().isoformat())
    headers = _auth(resident["access_token"])
    r = await client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Resident1", "new_password": "Resident2x"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    old = await client.post("/api/v1/auth/login", json={"phone": _phone(120012), "password": "Resident1"})
    assert old.status_code == 401, old.text
    new = await _login(_phone(120012), "Resident2x")
    assert new is not None and new.get("access_token")


async def test_resident_ledger_requires_resident_role():
    """The admin cannot open the resident ledger endpoint."""
    admin = await _admin_headers()
    r = await client.get("/api/v1/resident/rent/ledger", headers=admin)
    assert r.status_code in (401, 403), r.text
