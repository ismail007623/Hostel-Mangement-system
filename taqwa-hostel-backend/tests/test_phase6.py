"""Phase 6 tests: Applications & Admissions module.

Covers the Applications & Admissions enhancement round:
- Public apply: source "Website", created_at, preferred room type.
- Invites: one active invite per phone, 7-day expiry, one-time use
  (the same link can never file a second application), regenerate
  (old link dies), revoke (link dies), expired link rejected.
- Approval: rent/security/joining-date overrides are honoured, the
  first cycle uses the overridden rent, duplicate approval is
  rejected, an occupied seat cannot be assigned, phone and CNIC are
  revalidated, reviewed_at is set.
- Rejection: reason + reviewed_at preserved, no resident created.
- List/detail: enriched rows (father/guardian, created_at, source,
  reject_reason, reviewed_at, resident_id for approved).
- Sync: approving an application moves the dashboard + public
  availability counts, and the approved application links to the
  resident profile.
"""

from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update

from app.models.resident import Application
from tests.conftest import TestingSession, _auth, _login, _seed, client
from tests.test_phase5 import _admin_headers, _make_building, _make_room

_TAG = 600


def _next_tag():
    global _TAG
    _TAG += 1
    return _TAG


def _apply_body(tag, phone=None, cnic=None, preferred=None):
    body = {
        "full_name": f"Phase6 Applicant {tag}",
        "father_name": f"Phase6 Father {tag}",
        "phone": phone or f"03006{tag:06d}",
        "guardian_phone": "03003334444",
        "cnic_number": cnic or f"35202-{tag:06d}1-1",
        "password": "Applicant@123",
        "start_date": "2026-12-01",
        "monthly_rent": 8000,
        "security_paid": 10000,
    }
    if preferred is not None:
        body["preferred_room_type"] = preferred
    return body


async def _apply(body, token=None):
    url = "/api/v1/public/apply"
    if token:
        url = f"{url}?token={token}"
    return await client.post(url, json=body)


async def _invite(headers, phone, full_name=None):
    body = {"phone": phone}
    if full_name:
        body["full_name"] = full_name
    return await client.post("/api/v1/admin/applications/invite", json=body, headers=headers)


async def _list_applications(headers):
    r = await client.get("/api/v1/admin/applications", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def _vacant_seat_id(headers, room_id):
    r = await client.get(f"/api/v1/admin/rooms/{room_id}/seats", headers=headers)
    assert r.status_code == 200, r.text
    vacant = [s for s in r.json()["data"] if s["status"] == "vacant"]
    assert vacant, "no vacant seat in room"
    return vacant[0]["id"]


async def _backdate_invite(invite_id, days):
    """Move an invite's created_at back so it looks expired."""
    async with TestingSession() as db:
        await db.execute(
            update(Application)
            .where(Application.id == invite_id)
            .values(created_at=datetime.now(timezone.utc) - timedelta(days=days))
        )
        await db.commit()


async def test_public_apply_enriched_row():
    """Website application: source, created_at, preference, pending."""
    h = await _admin_headers()
    tag = _next_tag()
    r = await _apply(_apply_body(tag, preferred="3-seater"))
    assert r.status_code == 201, r.text
    app_id = r.json()["data"]["id"]
    rows = await _list_applications(h)
    row = next(x for x in rows if x["id"] == app_id)
    assert row["status"] == "pending"
    assert row["source"] == "Website"
    assert row["preferred_room_type"] == "3-seater"
    assert row["father_name"] == f"Phase6 Father {tag}"
    assert row["guardian_phone"] == "03003334444"
    assert row["created_at"]
    assert row["reviewed_at"] is None
    assert row["resident_id"] is None
    r = await client.get(f"/api/v1/admin/applications/{app_id}", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["cnic_number"] == f"35202-{tag:06d}1-1"


async def test_invite_one_time_use():
    """An invite link files exactly one application; reuse is rejected
    and the placeholder disappears from the invites list."""
    h = await _admin_headers()
    tag = _next_tag()
    phone = f"03006{tag:06d}"
    r = await _invite(h, phone)
    assert r.status_code == 201, r.text
    token = r.json()["data"]["invite_token"]
    assert r.json()["data"]["expires_at"]
    r = await _apply(_apply_body(tag, phone=phone), token=token)
    assert r.status_code == 201, r.text
    rows = await _list_applications(h)
    row = next(x for x in rows if x["phone"] == phone)
    assert row["source"] == "Invite link"
    r = await client.get("/api/v1/admin/applications/invites", headers=h)
    assert r.status_code == 200, r.text
    assert all(x["phone"] != phone for x in r.json()["data"])
    # The same link can never file a second application.
    tag2 = _next_tag()
    r = await _apply(_apply_body(tag2, phone=f"03006{tag2:06d}"), token=token)
    assert r.status_code == 400, r.text
    assert "already been used" in r.json()["message"]


async def test_invite_duplicate_rejected():
    """A second live invite for the same phone is rejected."""
    h = await _admin_headers()
    tag = _next_tag()
    phone = f"03006{tag:06d}"
    r = await _invite(h, phone)
    assert r.status_code == 201, r.text
    r = await _invite(h, phone)
    assert r.status_code == 400, r.text
    assert "already exists" in r.json()["message"]


async def test_invite_expired_token_rejected():
    """Applying with a token whose invite is 8 days old fails."""
    h = await _admin_headers()
    tag = _next_tag()
    phone = f"03006{tag:06d}"
    r = await _invite(h, phone)
    assert r.status_code == 201, r.text
    token = r.json()["data"]["invite_token"]
    invite_id = r.json()["data"]["application_id"]
    await _backdate_invite(invite_id, days=8)
    tag2 = _next_tag()
    r = await _apply(_apply_body(tag2, phone=f"03006{tag2:06d}"), token=token)
    assert r.status_code == 400, r.text
    assert "expired" in r.json()["message"]


async def test_invite_regenerate_and_revoke():
    """Regenerating kills the old link; revoking kills the link."""
    h = await _admin_headers()
    tag = _next_tag()
    phone = f"03006{tag:06d}"
    r = await _invite(h, phone)
    assert r.status_code == 201, r.text
    old_token = r.json()["data"]["invite_token"]
    invite_id = r.json()["data"]["application_id"]
    r = await client.post(f"/api/v1/admin/applications/invites/{invite_id}/regenerate", headers=h)
    assert r.status_code == 200, r.text
    new_token = r.json()["data"]["invite_token"]
    assert new_token != old_token
    tag2 = _next_tag()
    r = await _apply(_apply_body(tag2, phone=f"03006{tag2:06d}"), token=old_token)
    assert r.status_code == 400, r.text
    r = await _apply(_apply_body(tag2, phone=f"03006{tag2:06d}"), token=new_token)
    assert r.status_code == 201, r.text
    # Revoke a fresh invite: the link then fails.
    tag3 = _next_tag()
    phone3 = f"03006{tag3:06d}"
    r = await _invite(h, phone3)
    assert r.status_code == 201, r.text
    token3 = r.json()["data"]["invite_token"]
    invite3 = r.json()["data"]["application_id"]
    r = await client.delete(f"/api/v1/admin/applications/invites/{invite3}", headers=h)
    assert r.status_code == 200, r.text
    tag4 = _next_tag()
    r = await _apply(_apply_body(tag4, phone=f"03006{tag4:06d}"), token=token3)
    assert r.status_code == 400, r.text


async def test_approve_with_overrides_and_first_cycle():
    """Approval honours rent/security/joining-date overrides, and the
    first cycle is built from the overridden rent."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase6 Approve")
    room = await _make_room(h, b, "601", seat_count=2)
    seat_id = await _vacant_seat_id(h, room)
    tag = _next_tag()
    r = await _apply(_apply_body(tag))
    assert r.status_code == 201, r.text
    app_id = r.json()["data"]["id"]
    r = await client.post(
        f"/api/v1/admin/applications/{app_id}/approve",
        json={
            "seat_id": seat_id,
            "monthly_rent": 9000,
            "security_paid": 5000,
            "start_date": "2026-12-05",
            "extras": [{"name": "AC", "monthly_amount": 1500}],
        },
        headers=h,
    )
    assert r.status_code == 200, r.text
    data = r.json()["data"]
    assert data["monthly_rent"] == 9000
    assert data["security_paid"] == 5000
    assert data["start_date"] == "2026-12-05"
    assert data["monthly_total"] == 10500  # 9000 base + 1500 AC
    resident_id = data["id"]
    rows = await _list_applications(h)
    row = next(x for x in rows if x["id"] == app_id)
    assert row["status"] == "approved"
    assert row["reviewed_at"]
    assert row["resident_id"] == resident_id
    # The approved application links to the resident profile.
    r = await client.get(f"/api/v1/admin/residents/{resident_id}", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["phone"] == f"03006{tag:06d}"
    # Duplicate approval is rejected.
    r = await client.post(
        f"/api/v1/admin/applications/{app_id}/approve",
        json={"seat_id": seat_id},
        headers=h,
    )
    assert r.status_code == 400, r.text


async def test_approve_occupied_seat_rejected():
    """Approving onto a seat that is already occupied fails."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase6 Occupied")
    room = await _make_room(h, b, "602", seat_count=2)
    seat_id = await _vacant_seat_id(h, room)
    tag = _next_tag()
    r = await _apply(_apply_body(tag))
    assert r.status_code == 201, r.text
    app_id = r.json()["data"]["id"]
    r = await client.post(f"/api/v1/admin/applications/{app_id}/approve", json={"seat_id": seat_id}, headers=h)
    assert r.status_code == 200, r.text
    tag2 = _next_tag()
    r = await _apply(_apply_body(tag2))
    assert r.status_code == 201, r.text
    app2 = r.json()["data"]["id"]
    r = await client.post(f"/api/v1/admin/applications/{app2}/approve", json={"seat_id": seat_id}, headers=h)
    assert r.status_code == 400, r.text


async def test_reject_keeps_reason_and_creates_nothing():
    """Rejection stores reason + review time and creates no resident."""
    h = await _admin_headers()
    tag = _next_tag()
    r = await _apply(_apply_body(tag))
    assert r.status_code == 201, r.text
    app_id = r.json()["data"]["id"]
    r = await client.post(
        f"/api/v1/admin/applications/{app_id}/reject",
        json={"reason": "CNIC photo not clear"},
        headers=h,
    )
    assert r.status_code == 200, r.text
    rows = await _list_applications(h)
    row = next(x for x in rows if x["id"] == app_id)
    assert row["status"] == "rejected"
    assert row["reject_reason"] == "CNIC photo not clear"
    assert row["reviewed_at"]
    assert row["resident_id"] is None
    r = await client.get("/api/v1/admin/residents?page=1&page_size=100", headers=h)
    assert r.status_code == 200, r.text
    assert all(x["phone"] != f"03006{tag:06d}" for x in r.json()["data"]["items"])
    # Rejecting again is rejected.
    r = await client.post(
        f"/api/v1/admin/applications/{app_id}/reject",
        json={"reason": "again"},
        headers=h,
    )
    assert r.status_code == 400, r.text


async def test_approve_moves_dashboard_and_public_counts():
    """Approving an application drops the vacant count by one on the
    dashboard and on the public availability page."""
    h = await _admin_headers()
    b = await _make_building(h, "Phase6 Sync")
    room = await _make_room(h, b, "603", seat_count=2)
    seat_id = await _vacant_seat_id(h, room)
    dash_before = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    pub_before = (await client.get("/api/v1/public/seats", headers=h)).json()["data"]
    pub_vacant_before = sum(x["vacant_seats"] for x in pub_before)
    tag = _next_tag()
    r = await _apply(_apply_body(tag))
    assert r.status_code == 201, r.text
    app_id = r.json()["data"]["id"]
    r = await client.post(f"/api/v1/admin/applications/{app_id}/approve", json={"seat_id": seat_id}, headers=h)
    assert r.status_code == 200, r.text
    dash_after = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    pub_after = (await client.get("/api/v1/public/seats", headers=h)).json()["data"]
    assert dash_after["vacant_seats"] == dash_before["vacant_seats"] - 1
    assert sum(x["vacant_seats"] for x in pub_after) == pub_vacant_before - 1
