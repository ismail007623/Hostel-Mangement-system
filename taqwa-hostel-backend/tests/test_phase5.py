"""Phase 5 tests: Rooms & Buildings module.

Covers the Rooms & Buildings enhancement round:
- Buildings: rename, duplicate-name rejection, delete blocked while
  rooms exist, delete allowed when empty.
- Rooms: create with configurable seat_count (any 1-12) + default
  rent, backward-compatible room_type create, capacity grow/shrink
  rules, delete blocked while occupied, delete allowed when empty.
- Seats: block/unblock rules, blocked seats cannot be assigned.
- Transfers: old seat frees, new seat occupies, rent history intact.
- Double booking: a second assignment to the same seat fails.
- Counts: list_buildings carries live room/seat counts; room cards
  carry building_name, seat_statuses and blocked_seats.
- Metrics sync: blocking a seat moves the dashboard + public
  availability counts.
"""

from tests.conftest import _auth, _login, _seed, client
from tests.test_phase4 import _make_resident


async def _admin_headers():
    await _seed()
    data = await _login("03004493800", "Taqwa@123")
    return _auth(data["access_token"])


async def _make_building(headers, name):
    r = await client.post("/api/v1/admin/buildings", json={"name": name}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["data"]["id"]


async def _make_room(headers, building_id, number, seat_count=None, room_type=None, default_rent=None):
    body = {"room_number": number}
    if seat_count is not None:
        body["seat_count"] = seat_count
    if room_type is not None:
        body["room_type"] = room_type
    if default_rent is not None:
        body["default_rent"] = default_rent
    r = await client.post(
        f"/api/v1/admin/buildings/{building_id}/rooms", json=body, headers=headers
    )
    assert r.status_code == 201, r.text
    return r.json()["data"]["id"]


async def _room_card(headers, room_id):
    r = await client.get(f"/api/v1/admin/rooms/{room_id}", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def test_building_rename_and_duplicate():
    """Rename works; renaming onto an existing name is rejected."""
    h = await _admin_headers()
    b1 = await _make_building(h, "Phase5 B1")
    b2 = await _make_building(h, "Phase5 B2")
    r = await client.put(f"/api/v1/admin/buildings/{b1}", json={"name": "Phase5 B1 Renamed"}, headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["name"] == "Phase5 B1 Renamed"
    r = await client.put(f"/api/v1/admin/buildings/{b1}", json={"name": "Phase5 B2"}, headers=h)
    assert r.status_code == 400, r.text


async def test_building_delete_guard():
    """A building with rooms cannot be deleted; an empty one can."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Guard")
    await _make_room(h, b, "501", room_type="2-seater")
    r = await client.delete(f"/api/v1/admin/buildings/{b}", headers=h)
    assert r.status_code == 400, r.text
    b2 = await _make_building(h, "Phase5 Empty")
    r = await client.delete(f"/api/v1/admin/buildings/{b2}", headers=h)
    assert r.status_code == 200, r.text
    r = await client.get("/api/v1/admin/buildings?page=1&page_size=100", headers=h)
    assert all(x["id"] != b2 for x in r.json()["data"]["items"])


async def test_room_create_seat_count_and_default_rent():
    """seat_count=5 creates 5 seats with a '5-seater' label; the
    default rent rides on the room card."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Capacity")
    room_id = await _make_room(h, b, "502", seat_count=5, default_rent=9000)
    card = await _room_card(h, room_id)
    assert card["total_seats"] == 5
    assert card["room_type"] == "5-seater"
    assert card["default_rent"] == 9000
    assert card["building_name"] == "Phase5 Capacity"
    assert card["seat_statuses"] == ["vacant"] * 5
    assert card["blocked_seats"] == 0


async def test_room_create_room_type_backward_compat():
    """Old-style room_type create still works (2 seats, no seat_count)."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Compat")
    room_id = await _make_room(h, b, "503", room_type="2-seater")
    card = await _room_card(h, room_id)
    assert card["total_seats"] == 2
    assert card["room_type"] == "2-seater"


async def test_room_capacity_grow_shrink_and_delete_guard():
    """Grow adds vacant seats; shrink removes vacant only; a room with
    a resident cannot be shrunk past them or deleted."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Grow")
    room_id = await _make_room(h, b, "504", seat_count=2)
    r = await client.put(f"/api/v1/admin/rooms/{room_id}", json={"seat_count": 4}, headers=h)
    assert r.status_code == 200, r.text
    assert (await _room_card(h, room_id))["total_seats"] == 4
    # Occupy the 4th seat, then shrinking to 2 must fail.
    await _make_resident(h, "510001", room_id, seat_idx=3)
    r = await client.put(f"/api/v1/admin/rooms/{room_id}", json={"seat_count": 2}, headers=h)
    assert r.status_code == 400, r.text
    r = await client.delete(f"/api/v1/admin/rooms/{room_id}", headers=h)
    assert r.status_code == 400, r.text
    # Shrinking to 3 keeps the occupied 4th seat safe... it is the
    # tail, so it must fail too; growing back to 4 is fine.
    r = await client.put(f"/api/v1/admin/rooms/{room_id}", json={"seat_count": 3}, headers=h)
    assert r.status_code == 400, r.text
    # An empty room deletes cleanly.
    room2 = await _make_room(h, b, "505", seat_count=2)
    r = await client.delete(f"/api/v1/admin/rooms/{room2}", headers=h)
    assert r.status_code == 200, r.text


async def test_seat_block_unblock_rules():
    """Vacant -> blocked -> vacant. Occupied cannot be blocked;
    a blocked seat cannot be assigned or unblocked twice."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Block")
    room_id = await _make_room(h, b, "506", seat_count=2)
    r = await client.get(f"/api/v1/admin/rooms/{room_id}/seats", headers=h)
    seat1, seat2 = r.json()["data"][0]["id"], r.json()["data"][1]["id"]
    r = await client.post(f"/api/v1/admin/rooms/{room_id}/seats/{seat1}/block", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["status"] == "blocked"
    card = await _room_card(h, room_id)
    assert card["blocked_seats"] == 1
    assert card["seat_statuses"].count("blocked") == 1
    # Blocked seat refuses a resident.
    r = await client.post(
        "/api/v1/admin/residents",
        json={
            "full_name": "Phase5 Blocked", "father_name": "Phase5 Father",
            "phone": "03009998888", "guardian_phone": "03003334444",
            "cnic_number": "35202-9999999-1", "password": "Resident@123",
            "start_date": "2026-11-01", "monthly_rent": 8000,
            "security_paid": 10000, "seat_id": seat1,
        },
        headers=h,
    )
    assert r.status_code == 400, r.text
    # Unblock works once; a vacant seat cannot be unblocked.
    r = await client.post(f"/api/v1/admin/rooms/{room_id}/seats/{seat1}/unblock", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["status"] == "vacant"
    r = await client.post(f"/api/v1/admin/rooms/{room_id}/seats/{seat1}/unblock", headers=h)
    assert r.status_code == 400, r.text
    # Occupied cannot be blocked.
    await _make_resident(h, "510002", room_id, seat_idx=1)
    r = await client.post(f"/api/v1/admin/rooms/{room_id}/seats/{seat2}/block", headers=h)
    assert r.status_code == 400, r.text


async def test_resident_transfer_preserves_history():
    """Transfer frees the old seat, occupies the new one, and the
    resident's rent cycle (due date + total) is untouched."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Transfer")
    r1 = await _make_room(h, b, "507", seat_count=2)
    r2 = await _make_room(h, b, "508", seat_count=2)
    res = await _make_resident(h, "510003", r1, seat_idx=0)
    resident_id = res["id"]
    due_before = await client.get("/api/v1/admin/rent/due-list?status=all", headers=h)
    row_before = [x for x in due_before.json()["data"] if x["resident_id"] == resident_id]
    assert len(row_before) == 1
    seats2 = (await client.get(f"/api/v1/admin/rooms/{r2}/seats", headers=h)).json()["data"]
    target = seats2[0]["id"]
    r = await client.post(
        f"/api/v1/admin/residents/{resident_id}/transfer", json={"seat_id": target}, headers=h
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["room_number"] == "508"
    assert r.json()["data"]["seat_label"] == "Seat 1"
    seats1 = (await client.get(f"/api/v1/admin/rooms/{r1}/seats", headers=h)).json()["data"]
    assert seats1[0]["status"] == "vacant"
    seats2 = (await client.get(f"/api/v1/admin/rooms/{r2}/seats", headers=h)).json()["data"]
    assert seats2[0]["status"] == "occupied"
    due_after = await client.get("/api/v1/admin/rent/due-list?status=all", headers=h)
    row_after = [x for x in due_after.json()["data"] if x["resident_id"] == resident_id]
    assert len(row_after) == 1
    assert row_after[0]["cycle"]["due_date"] == row_before[0]["cycle"]["due_date"]
    assert row_after[0]["cycle"]["total_amount"] == row_before[0]["cycle"]["total_amount"]
    # Transferring onto an occupied seat fails.
    await _make_resident(h, "510004", r1, seat_idx=0)
    r = await client.post(
        f"/api/v1/admin/residents/{resident_id}/transfer", json={"seat_id": target}, headers=h
    )
    assert r.status_code == 400, r.text


async def test_double_booking_blocked():
    """A second resident cannot take a seat that is already occupied."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Double")
    room_id = await _make_room(h, b, "509", seat_count=2)
    seats = (await client.get(f"/api/v1/admin/rooms/{room_id}/seats", headers=h)).json()["data"]
    taken = seats[0]["id"]
    await _make_resident(h, "510005", room_id, seat_idx=0)
    r = await client.post(
        "/api/v1/admin/residents",
        json={
            "full_name": "Phase5 Second", "father_name": "Phase5 Father",
            "phone": "03007776666", "guardian_phone": "03003334444",
            "cnic_number": "35202-7777777-1", "password": "Resident@123",
            "start_date": "2026-11-01", "monthly_rent": 8000,
            "security_paid": 10000, "seat_id": taken,
        },
        headers=h,
    )
    assert r.status_code == 400, r.text


async def test_buildings_list_counts_and_metrics_sync():
    """list_buildings carries live counts; blocking a seat moves the
    dashboard vacant count and the public availability count."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase5 Counts")
    room_id = await _make_room(h, b, "510", seat_count=3)
    r = await client.get("/api/v1/admin/buildings?page=1&page_size=100", headers=h)
    row = [x for x in r.json()["data"]["items"] if x["id"] == b][0]
    assert row["room_count"] == 1
    assert row["total_seats"] == 3
    assert row["vacant_seats"] == 3
    dash_before = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    pub_before = (await client.get("/api/v1/public/seats", headers=h)).json()["data"]
    pub_vacant_before = sum(x["vacant_seats"] for x in pub_before)
    seats = (await client.get(f"/api/v1/admin/rooms/{room_id}/seats", headers=h)).json()["data"]
    r = await client.post(
        f"/api/v1/admin/rooms/{room_id}/seats/{seats[0]['id']}/block", headers=h
    )
    assert r.status_code == 200, r.text
    dash_after = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    assert dash_after["vacant_seats"] == dash_before["vacant_seats"] - 1
    assert dash_after["total_seats"] == dash_before["total_seats"]
    pub_after = (await client.get("/api/v1/public/seats", headers=h)).json()["data"]
    assert sum(x["vacant_seats"] for x in pub_after) == pub_vacant_before - 1
