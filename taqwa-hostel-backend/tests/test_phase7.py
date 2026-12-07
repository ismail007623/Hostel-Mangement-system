"""Phase 7 tests: Rent Management module.

Covers the Rent Management enhancement round:
- Catch-up generation: unpaid cycles chain on, running it twice
  creates nothing the second time, and the unique constraint stops
  duplicate cycles for the same resident + start day.
- Snapshots: a cycle's base/extras are frozen at creation; changing
  the resident's rent or extras only affects future cycles.
- Adjustments: discount/charge on a cycle, reason required, discount
  capped at the unpaid balance, fully-paid cycles cannot be adjusted,
  balances reconcile.
- Statuses: partial + past deadline shows both conditions; grace
  boundary (due date + 3 grace days) is exact.
- Payments: admin record-payment (cash) updates the cycle once and
  creates the next cycle when fully paid; overpayment is rejected;
  approval uses the adjusted total, not the frozen total.
- Summary: expected = collected + outstanding, always.
- Checkout: checked-out residents get no new cycles, but their
  unpaid balance stays visible in the overview.
- Dashboard: paid-this-month amount matches the approved payments.
"""

from datetime import date, timedelta

from sqlalchemy import select, update

from app.models.rent import RentCycle
from app.models.resident import Resident
from tests.conftest import TestingSession, _auth, _login, _seed, client
from tests.test_phase4 import _make_resident
from tests.test_phase5 import _admin_headers, _make_building, _make_room

_TAG = 700001  # 6-digit tags: phone becomes 03004xxxxx (11 digits) and
# CNIC 35202-xxxxxxx-x, which is what the validators require.


def _next_tag():
    global _TAG
    _TAG += 1
    return _TAG


async def _setup_resident(headers, tag, start, rent=8000, extras=None):
    """One resident in their own room, with a first cycle."""
    b = await _make_building(headers, f"Phase7 B{tag}")
    room = await _make_room(headers, b, f"7{tag}", seat_count=2)
    resident = await _make_resident(headers, tag, room, rent=rent, extras=extras)
    # Move the resident's start (and first cycle) back to `start`.
    async with TestingSession() as db:
        await db.execute(
            update(Resident).where(Resident.id == resident["id"]).values(start_date=start)
        )
        await db.execute(
            update(RentCycle)
            .where(RentCycle.resident_id == resident["id"])
            .values(start_date=start, due_date=start + timedelta(days=30))
        )
        await db.commit()
    return resident


async def _ledger(headers, resident_id):
    r = await client.get(f"/api/v1/admin/rent/residents/{resident_id}/ledger", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def _summary(headers, date_from, date_to):
    r = await client.get(
        f"/api/v1/admin/rent/summary?from={date_from}&to={date_to}", headers=headers
    )
    assert r.status_code == 200, r.text
    return r.json()["data"]


async def _record_payment(headers, resident_id, cycle_id, amount, method="Cash"):
    return await client.post(
        "/api/v1/admin/payments",
        json={
            "resident_id": resident_id,
            "rent_cycle_id": cycle_id,
            "amount": amount,
            "method": method,
        },
        headers=headers,
    )


async def test_catch_up_chains_unpaid_cycles_and_is_idempotent():
    """A resident 70 days in with nothing paid gets 3 cycles; a
    second catch-up run creates nothing."""
    h = await _admin_headers()
    tag = _next_tag()
    start = date.today() - timedelta(days=70)
    resident = await _setup_resident(h, tag, start)
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 1
    r = await client.post("/api/v1/admin/rent/generate-cycles", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["cycles_created"] >= 2
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 3
    starts = sorted(c["start_date"] for c in ledger["cycles"])
    assert starts[0] == start.isoformat()
    assert starts[1] == (start + timedelta(days=30)).isoformat()
    assert starts[2] == (start + timedelta(days=60)).isoformat()
    assert ledger["total_outstanding"] == 3 * 8000
    # Second run: nothing new.
    r = await client.post("/api/v1/admin/rent/generate-cycles", headers=h)
    assert r.status_code == 200, r.text
    assert r.json()["data"]["cycles_created"] == 0
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 3


async def test_cycle_snapshots_freeze_base_and_extras():
    """Changing rent/extras only affects future cycles, never the
    ones already generated."""
    h = await _admin_headers()
    tag = _next_tag()
    start = date.today() - timedelta(days=5)
    resident = await _setup_resident(
        h, tag, start, rent=8000, extras=[{"name": "AC", "monthly_amount": 1500}]
    )
    ledger = await _ledger(h, resident["id"])
    first = ledger["cycles"][0]
    assert first["base_amount"] == 8000
    assert first["extras_amount"] == 1500
    assert first["total_amount"] == 9500
    # Change the rent and drop the AC extra.
    async with TestingSession() as db:
        await db.execute(
            update(Resident).where(Resident.id == resident["id"]).values(monthly_rent=9000)
        )
        await db.commit()
    from app.models.extra_charge import ResidentExtraCharge

    async with TestingSession() as db:
        await db.execute(
            update(ResidentExtraCharge)
            .where(ResidentExtraCharge.resident_id == resident["id"])
            .values(is_active=False)
        )
        await db.commit()
    # Pay the first cycle in full (admin records it) -> next cycle.
    r = await _record_payment(h, resident["id"], first["id"], 9500)
    assert r.status_code == 201, r.text
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 2
    old = next(c for c in ledger["cycles"] if c["id"] == first["id"])
    new = next(c for c in ledger["cycles"] if c["id"] != first["id"])
    assert old["base_amount"] == 8000 and old["extras_amount"] == 1500
    assert new["base_amount"] == 9000 and new["extras_amount"] == 0
    assert new["total_amount"] == 9000


async def test_adjustments_discount_charge_and_guards():
    """Discount and charge move the balance; reason is required, a
    discount cannot exceed the unpaid balance, and a paid cycle is
    locked."""
    h = await _admin_headers()
    tag = _next_tag()
    start = date.today() - timedelta(days=5)
    resident = await _setup_resident(h, tag, start)
    ledger = await _ledger(h, resident["id"])
    cycle = ledger["cycles"][0]
    # No reason -> rejected.
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "discount", "amount": 1000, "reason": ""},
        headers=h,
    )
    assert r.status_code == 422, r.text
    # Discount 1000.
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "discount", "amount": 1000, "reason": "Good behaviour discount"},
        headers=h,
    )
    assert r.status_code == 201, r.text
    assert r.json()["data"]["adjusted_total"] == 7000
    assert r.json()["data"]["remaining"] == 7000
    # Charge 500 on top.
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "charge", "amount": 500, "reason": "Damaged mattress"},
        headers=h,
    )
    assert r.status_code == 201, r.text
    assert r.json()["data"]["adjusted_total"] == 7500
    # Discount bigger than the unpaid balance -> rejected.
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "discount", "amount": 8000, "reason": "Too much"},
        headers=h,
    )
    assert r.status_code == 400, r.text
    # Adjustment list shows who made it and why.
    r = await client.get(f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments", headers=h)
    assert r.status_code == 200, r.text
    items = r.json()["data"]
    assert len(items) == 2
    assert items[0]["created_by"] == "Qari Abdul Majeed"
    assert all(i["reason"] for i in items)
    # Pay it in full, then no more adjustments.
    r = await _record_payment(h, resident["id"], cycle["id"], 7500)
    assert r.status_code == 201, r.text
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "charge", "amount": 100, "reason": "Too late"},
        headers=h,
    )
    assert r.status_code == 400, r.text


async def test_partial_overdue_shows_both_conditions():
    """A partially paid cycle past its deadline shows partial AND
    overdue, not one hiding the other."""
    h = await _admin_headers()
    tag = _next_tag()
    start = date.today() - timedelta(days=40)  # due 10 days ago, grace 3
    resident = await _setup_resident(h, tag, start)
    ledger = await _ledger(h, resident["id"])
    cycle = ledger["cycles"][0]
    assert cycle["timing_status"] == "overdue"
    assert cycle["display_status"] == "Overdue"
    r = await _record_payment(h, resident["id"], cycle["id"], 3000)
    assert r.status_code == 201, r.text
    ledger = await _ledger(h, resident["id"])
    cycle = next(c for c in ledger["cycles"] if c["id"] == cycle["id"])
    assert cycle["payment_status"] == "partial"
    assert cycle["timing_status"] == "overdue"
    assert cycle["is_overdue"] is True
    assert cycle["is_partial"] is True
    assert cycle["display_status"] == "Partially paid • Overdue"
    assert cycle["remaining"] == 5000
    # The overview (which runs the catch-up) still flags the resident
    # overdue: the old cycle is partial + overdue even though a new
    # cycle has started.
    start = (date.today() - timedelta(days=40)).isoformat()
    end = date.today().isoformat()
    r = await client.get(f"/api/v1/admin/rent/overview?from={start}&to={end}", headers=h)
    assert r.status_code == 200, r.text
    row = next(x for x in r.json()["data"] if x["resident_id"] == resident["id"])
    assert row["worst_timing"] == "overdue"
    assert row["has_partial"] is True
    assert row["total_outstanding"] == 13000  # 5000 on cycle 1 + 8000 on cycle 2


async def test_grace_boundary_is_exact():
    """Due date + 3 grace days is still 'due'; one day later is
    'overdue'."""
    h = await _admin_headers()
    tag = _next_tag()
    # Start 33 days ago -> due exactly 3 days ago (last grace day).
    resident = await _setup_resident(h, tag, date.today() - timedelta(days=33))
    ledger = await _ledger(h, resident["id"])
    first = next(c for c in ledger["cycles"] if c["start_date"] == (date.today() - timedelta(days=33)).isoformat())
    assert first["timing_status"] == "due"
    assert first["display_status"] == "Due"
    tag2 = _next_tag()
    # Start 34 days ago -> due 4 days ago (past grace).
    resident2 = await _setup_resident(h, tag2, date.today() - timedelta(days=34))
    ledger2 = await _ledger(h, resident2["id"])
    first2 = next(c for c in ledger2["cycles"] if c["start_date"] == (date.today() - timedelta(days=34)).isoformat())
    assert first2["timing_status"] == "overdue"


async def test_admin_record_payment_and_overpayment_guard():
    """Admin-recorded cash updates the cycle once, creates the next
    cycle when fully paid, and refuses more than the remaining."""
    h = await _admin_headers()
    tag = _next_tag()
    resident = await _setup_resident(h, tag, date.today() - timedelta(days=5))
    ledger = await _ledger(h, resident["id"])
    cycle = ledger["cycles"][0]
    r = await _record_payment(h, resident["id"], cycle["id"], 9000)
    assert r.status_code == 400, r.text  # more than the remaining 8000
    r = await _record_payment(h, resident["id"], cycle["id"], 8000)
    assert r.status_code == 201, r.text
    assert r.json()["data"]["status"] == "approved"
    assert r.json()["data"]["method"] == "Cash"
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 2
    paid = next(c for c in ledger["cycles"] if c["id"] == cycle["id"])
    assert paid["payment_status"] == "paid" and paid["remaining"] == 0
    # Recording again on the paid cycle is refused.
    r = await _record_payment(h, resident["id"], cycle["id"], 100)
    assert r.status_code == 400, r.text


async def test_approval_uses_adjusted_total():
    """A charge on a cycle raises what is owed: paying the old total
    leaves the cycle partial, and only the extra finishes it."""
    h = await _admin_headers()
    tag = _next_tag()
    resident = await _setup_resident(h, tag, date.today() - timedelta(days=5))
    ledger = await _ledger(h, resident["id"])
    cycle = ledger["cycles"][0]
    r = await client.post(
        f"/api/v1/admin/rent/cycles/{cycle['id']}/adjustments",
        json={"kind": "charge", "amount": 500, "reason": "Geyser repair share"},
        headers=h,
    )
    assert r.status_code == 201, r.text
    r = await _record_payment(h, resident["id"], cycle["id"], 8000)
    assert r.status_code == 201, r.text
    ledger = await _ledger(h, resident["id"])
    cycle = next(c for c in ledger["cycles"] if c["id"] == cycle["id"])
    assert cycle["payment_status"] == "partial"
    assert cycle["remaining"] == 500
    assert len(ledger["cycles"]) == 1  # no next cycle yet
    r = await _record_payment(h, resident["id"], cycle["id"], 500)
    assert r.status_code == 201, r.text
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 2


async def test_summary_reconciles_and_overdue_amount():
    """Expected = collected + outstanding, and the overdue amount is
    only the past-deadline part. Deltas are used because the shared
    test database already holds residents from earlier test files."""
    h = await _admin_headers()
    start = (date.today() - timedelta(days=40)).isoformat()
    end = date.today().isoformat()
    before = await _summary(h, start, end)
    tag = _next_tag()
    # Resident A: 40 days in, unpaid -> 2 cycles, first overdue.
    resident_a = await _setup_resident(h, tag, date.today() - timedelta(days=40))
    tag2 = _next_tag()
    # Resident B: 5 days in, then pays in full.
    resident_b = await _setup_resident(h, tag2, date.today() - timedelta(days=5))
    ledger_b = await _ledger(h, resident_b["id"])
    cycle_b = ledger_b["cycles"][0]
    r = await _record_payment(h, resident_b["id"], cycle_b["id"], 8000)
    assert r.status_code == 201, r.text
    after = await _summary(h, start, end)
    assert after["total_expected"] == after["collected"] + after["outstanding"]
    assert after["total_expected"] - before["total_expected"] == 24000
    assert after["collected"] - before["collected"] == 8000
    assert after["outstanding"] - before["outstanding"] == 16000  # resident A: 2 x 8000
    assert after["overdue"] - before["overdue"] == 8000  # only A's first cycle is past deadline
    assert after["overdue_cycles_count"] - before["overdue_cycles_count"] == 1
    # Overview shows both residents with their balances.
    r = await client.get(f"/api/v1/admin/rent/overview?from={start}&to={end}", headers=h)
    assert r.status_code == 200, r.text
    rows = {x["resident_id"]: x for x in r.json()["data"]}
    assert rows[resident_a["id"]]["total_outstanding"] == 16000
    assert rows[resident_a["id"]]["worst_timing"] == "overdue"
    assert rows[resident_b["id"]]["total_outstanding"] == 0
    assert rows[resident_b["id"]]["total_paid"] == 8000


async def test_checked_out_gets_no_new_cycles_but_balance_stays():
    """A checked-out resident stops generating cycles, but the
    unpaid balance stays visible in the overview."""
    h = await _admin_headers()
    tag = _next_tag()
    resident = await _setup_resident(h, tag, date.today() - timedelta(days=70))
    async with TestingSession() as db:
        await db.execute(
            update(Resident).where(Resident.id == resident["id"]).values(status="checked_out")
        )
        await db.commit()
    r = await client.post("/api/v1/admin/rent/generate-cycles", headers=h)
    assert r.status_code == 200, r.text
    ledger = await _ledger(h, resident["id"])
    assert len(ledger["cycles"]) == 1  # only the first cycle, no catch-up
    assert ledger["total_outstanding"] == 8000
    start = (date.today() - timedelta(days=70)).isoformat()
    end = date.today().isoformat()
    r = await client.get(f"/api/v1/admin/rent/overview?from={start}&to={end}", headers=h)
    assert r.status_code == 200, r.text
    row = next(x for x in r.json()["data"] if x["resident_id"] == resident["id"])
    assert row["resident_status"] == "checked_out"
    assert row["total_outstanding"] == 8000


async def test_dashboard_paid_amount_matches_approved_payments():
    """The dashboard's paid-this-month amount grows by exactly the
    approved payment recorded in this test (delta, because the shared
    test database already holds payments from earlier files)."""
    h = await _admin_headers()
    dash_before = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    tag = _next_tag()
    resident = await _setup_resident(h, tag, date.today() - timedelta(days=5))
    ledger = await _ledger(h, resident["id"])
    cycle = ledger["cycles"][0]
    r = await _record_payment(h, resident["id"], cycle["id"], 4000)
    assert r.status_code == 201, r.text
    dash_after = (await client.get("/api/v1/admin/dashboard", headers=h)).json()["data"]
    assert dash_after["paid_amount_this_month"] - dash_before["paid_amount_this_month"] == 4000
    assert dash_after["paid_this_month"] - dash_before["paid_this_month"] == 1
