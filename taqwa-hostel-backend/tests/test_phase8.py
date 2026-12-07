"""Phase 8 tests: payment references, FIFO allocation, reversals,
receipts, signed proofs, summary, and the old guards.

Shared in-memory DB (see tests/conftest.py): use before/after deltas
for summary/dashboard assertions, and 6-digit tags so phone/CNIC
validation passes (phone ^03\\d{9}$, CNIC ^\\d{5}-\\d{7}-\\d$).
"""

from datetime import date, timedelta

import pytest

from tests.conftest import TestingSession, _auth, client
from tests.test_phase2 import _admin_headers, _approve_resident, _current_cycle, _login, _make_room, _submit_payment

TODAY = date.today()
TAG = 800000


def _tag():
    global TAG
    TAG += 1
    return TAG


def _phone(tag: int) -> str:
    return f"03008{tag:06d}"


def _cnic(tag: int) -> str:
    return f"35202-{tag:06d}1-1"


async def _resident_id(phone: str) -> int:
    headers = await _admin_headers()
    r = await client.get(f"/api/v1/admin/residents?search={phone}", headers=headers)
    assert r.status_code == 200, r.text
    rows = r.json()["data"]["items"]
    row = next(x for x in rows if x["phone"] == phone)
    return row["id"]


async def _record(headers, resident_id, amount, method="Cash", cycle_id=None, extra=None):
    payload = {"resident_id": resident_id, "amount": amount, "method": method}
    if cycle_id is not None:
        payload["rent_cycle_id"] = cycle_id
    if extra:
        payload.update(extra)
    return await client.post("/api/v1/admin/payments", json=payload, headers=headers)


async def _ledger(headers, resident_id):
    r = await client.get(f"/api/v1/admin/rent/residents/{resident_id}/ledger", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def test_reference_and_source():
    """Resident submissions and admin records get unique references
    and the right source."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("801")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    r = await _submit_payment(res_headers, cycle["id"], 2000)
    assert r.status_code == 201, r.text
    data = r.json()["data"]
    assert data["reference"].startswith("PAY-")
    assert data["source"] == "resident"
    assert data["status"] == "pending"
    assert data["screenshot_url"] and "sig=" in data["screenshot_url"]
    assert data["has_proof"] is True
    headers = await _admin_headers()
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 1000, cycle_id=cycle["id"])
    assert r.status_code == 201, r.text
    data2 = r.json()["data"]
    assert data2["source"] == "admin"
    assert data2["status"] == "approved"
    assert data2["reference"] != data["reference"]


async def test_fifo_allocation_across_cycles():
    """One Rs 16,000 record without a cycle id clears the two oldest
    open cycles (oldest first), one payment row each."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("802")
    start = (TODAY - timedelta(days=70)).isoformat()
    await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start)
    headers = await _admin_headers()
    r = await client.post("/api/v1/admin/rent/generate-cycles", headers=headers)
    assert r.status_code == 200, r.text
    rid = await _resident_id(_phone(tag))
    ledger = await _ledger(headers, rid)
    assert len(ledger["cycles"]) == 3
    assert ledger["total_outstanding"] == 24000
    r = await _record(headers, rid, 16000)
    assert r.status_code == 201, r.text
    data = r.json()["data"]
    assert data["allocated_total"] == 16000
    assert len(data["payments"]) == 2
    assert [p["amount"] for p in data["payments"]] == [8000, 8000]
    assert all(p["status"] == "approved" for p in data["payments"])
    ledger = await _ledger(headers, rid)
    assert ledger["total_outstanding"] == 8000
    assert ledger["total_paid"] == 16000


async def test_fifo_overpayment_rejected():
    """No advance credit: an amount above the total outstanding is
    refused rather than stored as credit."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("803")
    start = (TODAY - timedelta(days=5)).isoformat()
    await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start)
    headers = await _admin_headers()
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 20000)
    assert r.status_code == 400, r.text
    assert "outstanding" in r.json()["message"]


async def test_partial_then_full_payment_creates_next_cycle():
    """Two partial admin records against one cycle: partial, then
    fully paid, and the next cycle appears."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("804")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    headers = await _admin_headers()
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 3000, cycle_id=cycle["id"])
    assert r.status_code == 201, r.text
    assert r.json()["data"]["balance_after"] == 5000
    r = await _record(headers, rid, 5000, cycle_id=cycle["id"])
    assert r.status_code == 201, r.text
    assert r.json()["data"]["balance_after"] == 0
    assert "next_cycle" in r.json()["data"]
    ledger = await _ledger(headers, rid)
    assert len(ledger["cycles"]) == 2


async def test_other_method_needs_detail():
    """Method "Other" without a description is rejected; with one it
    is recorded."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("805")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    headers = await _admin_headers()
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 1000, method="Other", cycle_id=cycle["id"])
    assert r.status_code == 400, r.text
    r = await _record(headers, rid, 1000, method="Other", cycle_id=cycle["id"],
                      extra={"method_detail": "Paid via a friend's account"})
    assert r.status_code == 201, r.text
    assert r.json()["data"]["method_detail"] == "Paid via a friend's account"


async def test_approve_sets_balance_after_and_receipt():
    """Approving a resident payment stores the remaining balance at
    that moment and the receipt downloads as a real PDF."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("806")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    r = await _submit_payment(res_headers, cycle["id"], 8000)
    assert r.status_code == 201, r.text
    payment_id = r.json()["data"]["id"]
    headers = await _admin_headers()
    r = await client.post(f"/api/v1/admin/payments/{payment_id}/approve", headers=headers)
    assert r.status_code == 200, r.text
    data = r.json()["data"]
    assert data["status"] == "approved"
    assert data["balance_after"] == 0
    assert data["reviewed_at"] is not None
    r = await client.get(f"/api/v1/admin/payments/{payment_id}/receipt", headers=headers)
    assert r.status_code == 200, r.text[:200]
    assert r.headers["content-type"].startswith("application/pdf")
    assert r.content[:5] == b"%PDF-"
    # The resident can download their own receipt too.
    r = await client.get(f"/api/v1/resident/payments/{payment_id}/receipt", headers=res_headers)
    assert r.status_code == 200
    assert r.content[:5] == b"%PDF-"


async def test_reject_keeps_balance_and_blocks_reapprove():
    """Rejecting with a reason leaves the cycle unchanged and the
    payment cannot be approved afterwards."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("807")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    r = await _submit_payment(res_headers, cycle["id"], 4000)
    assert r.status_code == 201, r.text
    payment_id = r.json()["data"]["id"]
    headers = await _admin_headers()
    r = await client.post(
        f"/api/v1/admin/payments/{payment_id}/reject",
        json={"reason": "Screenshot is blurry"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    assert r.json()["data"]["status"] == "rejected"
    assert r.json()["data"]["reject_reason"] == "Screenshot is blurry"
    assert r.json()["data"]["reviewed_at"] is not None
    ledger = await _ledger(headers, await _resident_id(_phone(tag)))
    assert ledger["total_outstanding"] == 8000
    r = await client.post(f"/api/v1/admin/payments/{payment_id}/approve", headers=headers)
    assert r.status_code == 400, r.text


async def test_reversal_restores_balance_and_blocks_second():
    """Reversing an approved payment restores the cycle balance, the
    original row is kept as reversed, and a second reversal fails."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("808")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    headers = await _admin_headers()
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 8000, cycle_id=cycle["id"])
    assert r.status_code == 201, r.text
    payment_id = r.json()["data"]["id"]
    ledger = await _ledger(headers, rid)
    # The first cycle is fully paid; paying it in full created the
    # next cycle, so the ledger now shows two cycles and the new
    # cycle's Rs 8,000 outstanding. (Ledger lists newest first.)
    assert len(ledger["cycles"]) == 2
    assert ledger["cycles"][-1]["remaining"] == 0
    assert ledger["total_outstanding"] == 8000
    r = await client.post(
        f"/api/v1/admin/payments/{payment_id}/reverse",
        json={"reason": "Cash counted wrong, Rs 8,000 never received"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    data = r.json()["data"]
    assert data["status"] == "reversed"
    assert data["reversal_reason"] == "Cash counted wrong, Rs 8,000 never received"
    assert data["reversal"]["amount"] == 8000
    ledger = await _ledger(headers, rid)
    # The reversed cycle is unpaid again, plus the next cycle's
    # Rs 8,000 still outstanding.
    assert ledger["cycles"][-1]["remaining"] == 8000
    assert ledger["total_outstanding"] == 16000
    # A reversed payment's receipt still downloads, stamped REVERSED.
    r = await client.get(f"/api/v1/admin/payments/{payment_id}/receipt", headers=headers)
    assert r.status_code == 200
    assert r.content[:5] == b"%PDF-"
    r = await client.post(
        f"/api/v1/admin/payments/{payment_id}/reverse",
        json={"reason": "Try again"},
        headers=headers,
    )
    assert r.status_code == 400, r.text
    # A pending payment cannot be reversed.
    r = await _submit_payment(res_headers, cycle["id"], 1000)
    pending_id = r.json()["data"]["id"]
    r = await client.post(
        f"/api/v1/admin/payments/{pending_id}/reverse",
        json={"reason": "Not approved yet"},
        headers=headers,
    )
    assert r.status_code == 400, r.text


async def test_duplicate_approval_blocked():
    """Approving the same pending payment twice: the second fails."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("809")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    r = await _submit_payment(res_headers, cycle["id"], 2000)
    payment_id = r.json()["data"]["id"]
    headers = await _admin_headers()
    r = await client.post(f"/api/v1/admin/payments/{payment_id}/approve", headers=headers)
    assert r.status_code == 200, r.text
    r = await client.post(f"/api/v1/admin/payments/{payment_id}/approve", headers=headers)
    assert r.status_code == 400, r.text


async def test_summary_reconciles_with_list():
    """The summary endpoint's collected/pending/rejected totals match
    the payment list for the same period (deltas, shared DB)."""
    headers = await _admin_headers()
    before = (await client.get("/api/v1/admin/payments/summary", headers=headers)).json()["data"]
    tag = _tag()
    _room_id, seat_ids = await _make_room("810")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    rid = await _resident_id(_phone(tag))
    r = await _record(headers, rid, 3000, cycle_id=cycle["id"])
    assert r.status_code == 201, r.text
    r = await _submit_payment(res_headers, cycle["id"], 2000)
    assert r.status_code == 201, r.text
    pending_id = r.json()["data"]["id"]
    r = await client.post(
        f"/api/v1/admin/payments/{pending_id}/reject",
        json={"reason": "Wrong amount"},
        headers=headers,
    )
    assert r.status_code == 200, r.text
    after = (await client.get("/api/v1/admin/payments/summary", headers=headers)).json()["data"]
    assert after["total_collected"] - before["total_collected"] == 3000
    assert after["approved_count"] - before["approved_count"] == 1
    assert after["pending_amount"] - before["pending_amount"] == 0
    assert after["rejected_count"] - before["rejected_count"] == 1
    assert after["rejected_amount"] - before["rejected_amount"] == 2000


async def test_resident_cannot_download_others_receipt():
    """A resident asking for another resident's receipt gets 404,
    and a pending payment has no receipt yet."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("811")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_a = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_a)
    r = await _submit_payment(res_a, cycle["id"], 1000)
    payment_id = r.json()["data"]["id"]
    tag2 = _tag()
    _room_id2, seat_ids2 = await _make_room("812")
    res_b = _auth((await _approve_resident(_phone(tag2), _cnic(tag2), seat_ids2[0], start))["access_token"])
    r = await client.get(f"/api/v1/resident/payments/{payment_id}/receipt", headers=res_b)
    assert r.status_code == 404, r.text
    r = await client.get(f"/api/v1/resident/payments/{payment_id}/receipt", headers=res_a)
    assert r.status_code == 400, r.text


async def test_proof_url_signed():
    """A proof opens only through its signed URL; the bare path,
    a tampered signature and an expired link all fail."""
    tag = _tag()
    _room_id, seat_ids = await _make_room("813")
    start = (TODAY - timedelta(days=5)).isoformat()
    res_headers = _auth((await _approve_resident(_phone(tag), _cnic(tag), seat_ids[0], start))["access_token"])
    cycle = await _current_cycle(res_headers)
    r = await _submit_payment(res_headers, cycle["id"], 1000)
    assert r.status_code == 201, r.text
    signed = r.json()["data"]["screenshot_url"]
    assert signed.startswith("/uploads/payments/")
    assert "sig=" in signed and "exp=" in signed
    r = await client.get(signed)
    assert r.status_code == 200, r.text[:200]
    assert r.headers["content-type"].startswith("image/")
    bare = signed.split("?")[0]
    r = await client.get(bare)
    assert r.status_code == 404
    r = await client.get(bare + "?sig=0" * 64 + "&exp=9999999999")
    assert r.status_code == 404
    r = await client.get(bare + "?sig=abc&exp=1")
    assert r.status_code == 404
