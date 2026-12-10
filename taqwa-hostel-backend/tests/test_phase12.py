"""Phase 12 tests: room facilities — AC / cooler / geyser flags.

Covers the room-facilities round:
- Create: flags default to False; explicit flags are stored and
  returned on the create response.
- Update: flags can be turned on/off one at a time; an unrelated
  update (default rent only) leaves the flags untouched.
- Cards: the room list and room detail both carry the flags.
"""

from tests.conftest import _auth, _login, _seed, client


async def _admin_headers():
    await _seed()
    data = await _login("03004493800", "Taqwa@123")
    return _auth(data["access_token"])


async def _make_building(headers, name):
    r = await client.post("/api/v1/admin/buildings", json={"name": name}, headers=headers)
    assert r.status_code == 201, r.text
    return r.json()["data"]["id"]


async def _make_room(headers, building_id, number, **extra):
    body = {"room_number": number, "seat_count": 2}
    body.update(extra)
    r = await client.post(
        f"/api/v1/admin/buildings/{building_id}/rooms", json=body, headers=headers
    )
    assert r.status_code == 201, r.text
    return r.json()["data"]


async def _room_card(headers, room_id):
    r = await client.get(f"/api/v1/admin/rooms/{room_id}", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def test_create_room_facilities_default_false():
    """A room created without flags has all three facilities off."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase12 Defaults")
    room = await _make_room(h, b, "P12A")
    assert room["has_ac"] is False
    assert room["has_cooler"] is False
    assert room["has_geyser"] is False


async def test_create_room_with_facilities():
    """Explicit flags are stored and returned on create and on detail."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase12 Flags")
    room = await _make_room(h, b, "P12B", has_ac=True, has_geyser=True)
    assert room["has_ac"] is True
    assert room["has_cooler"] is False
    assert room["has_geyser"] is True
    card = await _room_card(h, room["id"])
    assert card["has_ac"] is True
    assert card["has_cooler"] is False
    assert card["has_geyser"] is True


async def test_update_room_facilities():
    """Flags can be turned on and off one at a time."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase12 Update")
    room = await _make_room(h, b, "P12C")
    r = await client.put(
        f"/api/v1/admin/rooms/{room['id']}",
        json={"has_cooler": True, "has_ac": True},
        headers=h,
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["has_cooler"] is True
    assert r.json()["data"]["has_ac"] is True
    assert r.json()["data"]["has_geyser"] is False
    r = await client.put(
        f"/api/v1/admin/rooms/{room['id']}", json={"has_ac": False}, headers=h
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["has_ac"] is False
    assert r.json()["data"]["has_cooler"] is True


async def test_update_room_keeps_facilities():
    """An unrelated update (rent only) leaves the flags untouched."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase12 Keep")
    room = await _make_room(h, b, "P12D", has_ac=True)
    r = await client.put(
        f"/api/v1/admin/rooms/{room['id']}", json={"default_rent": 9000}, headers=h
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["has_ac"] is True
    assert r.json()["data"]["default_rent"] == 9000


async def test_room_list_cards_carry_facilities():
    """The room list cards carry each room's flags."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase12 List")
    r1 = await _make_room(h, b, "P12E", has_geyser=True)
    r2 = await _make_room(h, b, "P12F")
    r = await client.get("/api/v1/admin/rooms?page=1&page_size=100", headers=h)
    assert r.status_code == 200, r.text
    items = {x["id"]: x for x in r.json()["data"]["items"]}
    assert items[r1["id"]]["has_geyser"] is True
    assert items[r1["id"]]["has_ac"] is False
    assert items[r2["id"]]["has_geyser"] is False
    assert items[r2["id"]]["has_ac"] is False
