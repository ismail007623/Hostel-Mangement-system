// Resident rent-cycle logic (Phase 2, extended in Phase 7).
// Ported 1:1 from app/services/resident/rent_service.py.
//
// Rent rule (locked):
// - due_date = start_date + rent_duration_days (default 30, from hostel settings).
// - A fully-paid cycle creates the next cycle starting from the previous
//   due date, NOT from the payment date, so a late payer gains no extra days.
// - Final deadline = due_date + grace_days (from settings). A cycle is
//   overdue only after the grace period passes.
// - remaining is always adjusted total - paid_amount; it is computed, never
//   stored separately.
// - Two status dimensions, so a partial payment can never hide overdue:
//   payment status (paid / partial / due) and timing (upcoming / due /
//   overdue). The legacy `status` string keeps its old meaning.
// - Cycle totals are frozen snapshots: base_amount + extras_amount are
//   stored at creation, so a later rent or extras change only affects
//   future cycles.
// - Continuous-stay billing: cycles keep being generated while a resident
//   stays, even when earlier cycles are unpaid. ensureCycles is the
//   idempotent catch-up; a unique constraint on (resident_id, start_date)
//   stops duplicate cycles.
// - One-time adjustments (discount / extra charge) sit on top of a cycle's
//   frozen total: the original total is never rewritten.
// - All money is integer rupees — no floats anywhere.

import type { Prisma, RentCycle, Resident } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { addDays, nextDueDate, toISODate, today as todayUtc } from "@/server/dates";

export type DbClient = typeof prisma | Prisma.TransactionClient;

export const DUE_SOON_DAYS = 3;

// A resident is billed while their stay continues. Checked-out residents
// never get new cycles; their unpaid balances stay visible instead.
export const BILLABLE_STATUSES = ["active", "on_notice"] as const;

// Safety cap: one ensure run creates at most this many cycles per
// resident (two years of missed billing).
export const MAX_CATCH_UP_CYCLES = 24;

export function calculateDueDate(startDate: Date, durationDays = 30): Date {
  return nextDueDate(startDate, durationDays);
}

/** Return [rent_duration_days, grace_days] for a hostel. */
export async function getHostelSettings(
  hostelId: number,
  db: DbClient = prisma,
): Promise<[number, number]> {
  const hostel = await db.hostel.findUnique({ where: { id: hostelId } });
  if (!hostel) return [30, 3];
  return [hostel.rentDurationDays || 30, hostel.graceDays || 0];
}

export function finalDeadline(dueDate: Date, graceDays: number): Date {
  return addDays(dueDate, graceDays);
}

type CycleLike = Pick<RentCycle, "totalAmount" | "paidAmount" | "dueDate">;

/** Payment state of a cycle: paid / partial / due. */
export function paymentStatus(cycle: CycleLike, adjustmentsTotal = 0): string {
  const total = cycle.totalAmount + adjustmentsTotal;
  if (cycle.paidAmount >= total) return "paid";
  if (cycle.paidAmount > 0) return "partial";
  return "due";
}

/** Due-date state of a cycle: upcoming / due / overdue. */
export function timingStatus(cycle: CycleLike, graceDays: number, today?: Date): string {
  const t = today ?? todayUtc();
  if (cycle.dueDate > t) return "upcoming";
  if (t > finalDeadline(cycle.dueDate, graceDays)) return "overdue";
  return "due";
}

/** Legacy combined status: paid / partial / overdue / due. */
export function effectiveStatus(
  cycle: CycleLike,
  graceDays: number,
  today?: Date,
  adjustmentsTotal = 0,
): string {
  const t = today ?? todayUtc();
  const pay = paymentStatus(cycle, adjustmentsTotal);
  if (pay === "paid") return "paid";
  if (t > finalDeadline(cycle.dueDate, graceDays)) return "overdue";
  return pay;
}

/** Human label that never hides a partial payment behind overdue. */
export function displayStatus(
  cycle: CycleLike,
  graceDays: number,
  today?: Date,
  adjustmentsTotal = 0,
): string {
  const pay = paymentStatus(cycle, adjustmentsTotal);
  const timing = timingStatus(cycle, graceDays, today);
  if (pay === "paid") return "Paid";
  if (pay === "partial") return timing === "overdue" ? "Partially paid • Overdue" : "Partially paid";
  return timing === "overdue" ? "Overdue" : timing === "upcoming" ? "Upcoming" : "Due";
}

/** What this cycle actually costs: frozen total + adjustments. */
export function adjustedTotal(cycle: CycleLike, adjustmentsTotal = 0): number {
  return cycle.totalAmount + adjustmentsTotal;
}

/** Return what is still unpaid for a cycle (never below 0). */
export function remainingAmount(cycle: CycleLike, adjustmentsTotal = 0): number {
  return Math.max(0, adjustedTotal(cycle, adjustmentsTotal) - cycle.paidAmount);
}

/** Python datetime.isoformat() for an aware UTC datetime. */
export function isoDateTime(date: Date | null): string | null {
  if (!date) return null;
  return date.toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

/** All adjustments on one cycle, newest first, with who made them. */
export async function cycleAdjustments(cycleId: number, db: DbClient = prisma) {
  const rows = await db.rentAdjustment.findMany({
    where: { rentCycleId: cycleId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const a of rows) {
    let by: string | null = null;
    if (a.createdBy) {
      const user = await db.user.findUnique({ where: { id: a.createdBy } });
      by = user ? user.fullName : null;
    }
    out.push({
      id: a.id,
      kind: a.kind,
      amount: a.amount,
      reason: a.reason,
      effective_date: toISODate(a.effectiveDate),
      created_by: by,
      created_at: isoDateTime(a.createdAt),
    });
  }
  return out;
}

/** Signed sum of a cycle's adjustments (charges minus discounts). */
export async function adjustmentsTotal(cycleId: number, db: DbClient = prisma): Promise<number> {
  const agg = await db.rentAdjustment.aggregate({
    where: { rentCycleId: cycleId },
    _sum: { amount: true },
  });
  return agg._sum.amount ?? 0;
}

/** Serialize one cycle with computed remaining, statuses and deadline. */
export async function serializeCycle(cycle: RentCycle, db: DbClient = prisma) {
  const [, grace] = await getHostelSettings(cycle.hostelId, db);
  const adjTotal = await adjustmentsTotal(cycle.id, db);
  const pay = paymentStatus(cycle, adjTotal);
  const timing = timingStatus(cycle, grace);
  const resident = await db.resident.findUnique({ where: { id: cycle.residentId } });
  // Frozen snapshot first; fall back to the resident's current rent
  // only for cycles created before snapshots existed.
  const base =
    cycle.baseAmount !== null
      ? cycle.baseAmount
      : resident
        ? resident.monthlyRent
        : cycle.totalAmount;
  const extras =
    cycle.extrasAmount !== null ? cycle.extrasAmount : Math.max(0, cycle.totalAmount - base);
  return {
    id: cycle.id,
    resident_id: cycle.residentId,
    start_date: toISODate(cycle.startDate),
    due_date: toISODate(cycle.dueDate),
    final_deadline: toISODate(finalDeadline(cycle.dueDate, grace)),
    grace_days: grace,
    total_amount: cycle.totalAmount,
    base_amount: base,
    extras_amount: extras,
    adjustments_amount: adjTotal,
    adjusted_total: adjustedTotal(cycle, adjTotal),
    paid_amount: cycle.paidAmount,
    remaining: remainingAmount(cycle, adjTotal),
    status: effectiveStatus(cycle, grace, undefined, adjTotal),
    payment_status: pay,
    timing_status: timing,
    is_overdue: timing === "overdue" && pay !== "paid",
    is_partial: pay === "partial",
    display_status: displayStatus(cycle, grace, undefined, adjTotal),
  };
}

export type SerializedCycle = Awaited<ReturnType<typeof serializeCycle>>;

/** (base rent, extras, monthly total) for a resident right now. */
async function cycleTotals(
  resident: Resident,
  db: DbClient,
): Promise<[number, number, number]> {
  // extra_charge_service.monthly_total: base + ACTIVE extras.
  const agg = await db.residentExtraCharge.aggregate({
    where: { residentId: resident.id, isActive: true },
    _sum: { monthlyAmount: true },
  });
  const total = resident.monthlyRent + (agg._sum.monthlyAmount ?? 0);
  const base = resident.monthlyRent;
  return [base, Math.max(0, total - base), total];
}

async function existingCycle(
  residentId: number,
  start: Date,
  db: DbClient,
): Promise<RentCycle | null> {
  return db.rentCycle.findFirst({ where: { residentId, startDate: start } });
}

function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code === "P2002"
  );
}

/** Create the first rent cycle for a newly approved resident. */
export async function createFirstCycle(
  resident: Resident,
  db: DbClient = prisma,
): Promise<RentCycle | null> {
  const existing = await db.rentCycle.findFirst({
    where: { residentId: resident.id },
    orderBy: { startDate: "asc" },
  });
  if (existing) return existing;
  const [duration] = await getHostelSettings(resident.hostelId, db);
  const [base, extras, total] = await cycleTotals(resident, db);
  try {
    return await db.rentCycle.create({
      data: {
        residentId: resident.id,
        hostelId: resident.hostelId,
        startDate: resident.startDate,
        dueDate: calculateDueDate(resident.startDate, duration),
        totalAmount: total,
        baseAmount: base,
        extrasAmount: extras,
        paidAmount: 0,
        status: "due",
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) return existingCycle(resident.id, resident.startDate, db);
    throw err;
  }
}

/**
 * Create the cycle after `cycle` (starts at its due date).
 * Idempotent; checked-out residents never get a next cycle.
 */
export async function createNextCycle(
  cycle: RentCycle,
  db: DbClient = prisma,
): Promise<RentCycle | null> {
  const resident = await db.resident.findUnique({ where: { id: cycle.residentId } });
  if (resident && resident.status === "checked_out") return null;
  const start = cycle.dueDate;
  const existing = await existingCycle(cycle.residentId, start, db);
  if (existing) return existing;
  const [duration] = await getHostelSettings(cycle.hostelId, db);
  // Next cycle total = base rent + ACTIVE extras NOW.
  const [base, extras, total] = resident
    ? await cycleTotals(resident, db)
    : [cycle.totalAmount, 0, cycle.totalAmount];
  try {
    return await db.rentCycle.create({
      data: {
        residentId: cycle.residentId,
        hostelId: cycle.hostelId,
        startDate: start,
        dueDate: calculateDueDate(start, duration),
        totalAmount: total,
        baseAmount: base,
        extrasAmount: extras,
        paidAmount: 0,
        status: "due",
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) return existingCycle(cycle.residentId, start, db);
    throw err;
  }
}

/** Return the resident's latest cycle (the current one). */
export async function getCurrentCycle(
  residentId: number,
  db: DbClient = prisma,
): Promise<RentCycle | null> {
  return db.rentCycle.findFirst({
    where: { residentId },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
  });
}

/** Return all cycles for one resident, newest first. */
export async function listCyclesForResident(residentId: number, db: DbClient = prisma) {
  const rows = await db.rentCycle.findMany({
    where: { residentId },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const c of rows) out.push(await serializeCycle(c, db));
  return out;
}

/**
 * Generate every cycle a resident is missing up to today.
 * Continuous-stay billing; checked-out residents are skipped.
 * Returns how many were made.
 */
export async function ensureCyclesForResident(
  resident: Resident,
  today?: Date,
  db: DbClient = prisma,
): Promise<number> {
  const t = today ?? todayUtc();
  if (resident.status === "checked_out") return 0;
  let created = 0;
  let latest = await getCurrentCycle(resident.id, db);
  if (!latest) {
    latest = await createFirstCycle(resident, db);
    if (latest) created += 1;
  }
  while (latest && latest.dueDate <= t && created < MAX_CATCH_UP_CYCLES) {
    const nxt = await createNextCycle(latest, db);
    if (!nxt || nxt.id === latest.id) break;
    latest = nxt;
    created += 1;
  }
  if (created >= MAX_CATCH_UP_CYCLES) {
    console.warn(`Resident ${resident.id} hit the catch-up cap (${MAX_CATCH_UP_CYCLES} cycles)`);
  }
  return created;
}

/** Catch-up for the whole hostel. Idempotent. */
export async function ensureCycles(hostelId: number, db: DbClient = prisma) {
  const residents = await db.resident.findMany({
    where: { hostelId, status: { in: [...BILLABLE_STATUSES] } },
  });
  let total = 0;
  for (const resident of residents) {
    total += await ensureCyclesForResident(resident, undefined, db);
  }
  return { residents_checked: residents.length, cycles_created: total };
}

/** Building / room / seat names for a resident. */
export async function accommodation(resident: Resident, db: DbClient = prisma) {
  const seat = resident.seatId
    ? await db.seat.findUnique({ where: { id: resident.seatId } })
    : null;
  const room = seat ? await db.room.findUnique({ where: { id: seat.roomId } }) : null;
  const building = room
    ? await db.building.findUnique({ where: { id: room.buildingId } })
    : null;
  let portionName: string | null = null;
  if (room && room.portionId) {
    const portion = await db.portion.findUnique({ where: { id: room.portionId } });
    portionName = portion ? portion.name : null;
  }
  return {
    building_name: building ? building.name : null,
    building_id: building ? building.id : null,
    portion_name: portionName,
    room_number: room ? room.roomNumber : null,
    room_id: room ? room.id : null,
    seat_label: seat ? seat.seatLabel : null,
  };
}

/** urllib.parse.quote equivalent (safe="/"). */
export function quotePy(value: string): string {
  return encodeURIComponent(value).replace(/%2F/g, "/");
}

export function whatsappUrl(phone: string, message: string): string {
  let digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "92" + digits.slice(1);
  return `https://wa.me/${digits}?text=${quotePy(message)}`;
}

/**
 * Period totals for the KPI cards. The period is defined by cycle
 * start date. expected = collected + outstanding always reconciles.
 */
export async function getRentSummary(hostelId: number, dateFrom: Date, dateTo: Date) {
  await ensureCycles(hostelId);
  const [, grace] = await getHostelSettings(hostelId);
  const cycles = await prisma.rentCycle.findMany({
    where: { hostelId, startDate: { gte: dateFrom, lte: dateTo } },
  });
  let expected = 0;
  let collected = 0;
  let outstanding = 0;
  let overdue = 0;
  let overdueCycles = 0;
  const residentIds = new Set<number>();
  for (const c of cycles) {
    const adj = await adjustmentsTotal(c.id);
    const total = adjustedTotal(c, adj);
    const remaining = remainingAmount(c, adj);
    expected += total;
    collected += c.paidAmount;
    outstanding += remaining;
    residentIds.add(c.residentId);
  }
  // Overdue is not period-scoped: a cycle that started last month and
  // passed due date + grace days must still show as overdue today.
  const allCycles = await prisma.rentCycle.findMany({ where: { hostelId } });
  for (const c of allCycles) {
    const remaining = remainingAmount(c, await adjustmentsTotal(c.id));
    if (remaining > 0 && timingStatus(c, grace) === "overdue") {
      overdue += remaining;
      overdueCycles += 1;
    }
  }
  return {
    period: { from: toISODate(dateFrom), to: toISODate(dateTo) },
    total_expected: expected,
    collected,
    outstanding,
    overdue,
    cycles_count: cycles.length,
    residents_count: residentIds.size,
    overdue_cycles_count: overdueCycles,
  };
}

/**
 * One row per resident with cycles starting in the period.
 * Checked-out residents are included.
 */
export async function getRentOverview(hostelId: number, dateFrom: Date, dateTo: Date) {
  await ensureCycles(hostelId);
  const cycles = await prisma.rentCycle.findMany({
    where: { hostelId, startDate: { gte: dateFrom, lte: dateTo } },
    orderBy: [{ residentId: "asc" }, { startDate: "asc" }],
  });
  const byResident = new Map<number, RentCycle[]>();
  for (const c of cycles) {
    const list = byResident.get(c.residentId) ?? [];
    list.push(c);
    byResident.set(c.residentId, list);
  }
  const rows = [];
  for (const [residentId, residentCycles] of byResident) {
    const resident = await prisma.resident.findUnique({ where: { id: residentId } });
    if (!resident) continue;
    const user = await prisma.user.findUnique({ where: { id: resident.userId } });
    const serialized: SerializedCycle[] = [];
    for (const c of residentCycles) serialized.push(await serializeCycle(c));
    const openCycles = serialized.filter((s) => s.remaining > 0);
    const totalPayable = serialized.reduce((sum, s) => sum + s.adjusted_total, 0);
    const totalPaid = serialized.reduce((sum, s) => sum + s.paid_amount, 0);
    const totalOutstanding = serialized.reduce((sum, s) => sum + s.remaining, 0);
    const dueDates = serialized.map((s) => s.due_date);
    let worst = "upcoming";
    if (serialized.some((s) => s.timing_status === "overdue" && s.remaining > 0)) {
      worst = "overdue";
    } else if (serialized.some((s) => s.timing_status === "due" && s.remaining > 0)) {
      worst = "due";
    }
    const hasPartial = serialized.some((s) => s.is_partial);
    const name = user ? user.fullName : "";
    const phone = user ? user.phone : "";
    const message =
      `Assalam-o-Alaikum ${name}, aapka hostel rent Rs ${totalOutstanding} due hai, ` +
      `due date ${dueDates.length ? dueDates.reduce((a, b) => (a < b ? a : b)) : ""} hai. ` +
      "Please jald pay kar dein.";
    const row = {
      resident_id: resident.id,
      full_name: name,
      phone,
      resident_status: resident.status,
      security_paid: resident.securityPaid,
      cycles: serialized,
      open_cycles_count: openCycles.length,
      total_payable: totalPayable,
      total_paid: totalPaid,
      total_outstanding: totalOutstanding,
      earliest_due_date: dueDates.length ? dueDates.reduce((a, b) => (a < b ? a : b)) : null,
      latest_due_date: dueDates.length ? dueDates.reduce((a, b) => (a > b ? a : b)) : null,
      worst_timing: worst,
      has_partial: hasPartial,
      whatsapp_url: totalOutstanding > 0 ? whatsappUrl(phone, message) : null,
      ...(await accommodation(resident)),
    };
    rows.push(row);
  }
  rows.sort((a, b) => {
    const ka = a.earliest_due_date ?? "";
    const kb = b.earliest_due_date ?? "";
    if (ka !== kb) return ka < kb ? -1 : 1;
    return a.full_name < b.full_name ? -1 : a.full_name > b.full_name ? 1 : 0;
  });
  return rows;
}

/** Full rent ledger for one resident. */
export async function getResidentLedger(hostelId: number, residentId: number) {
  const resident = await prisma.resident.findFirst({
    where: { id: residentId, hostelId },
  });
  if (!resident) throw new ApiError(404, "Resident not found");
  const user = await prisma.user.findUnique({ where: { id: resident.userId } });
  const cycles = await prisma.rentCycle.findMany({
    where: { residentId: resident.id },
    orderBy: [{ startDate: "desc" }, { id: "desc" }],
  });
  const cycleRows = [];
  let totalExpected = 0;
  let totalPaid = 0;
  let totalOutstanding = 0;
  for (const c of cycles) {
    const s = await serializeCycle(c);
    const payments = await prisma.payment.findMany({
      where: { rentCycleId: c.id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const row = {
      ...s,
      adjustments: await cycleAdjustments(c.id),
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        method: p.method,
        payment_date: p.paymentDate ? toISODate(p.paymentDate) : null,
        status: p.status,
        reject_reason: p.rejectReason,
        created_at: isoDateTime(p.createdAt),
      })),
    };
    cycleRows.push(row);
    totalExpected += s.adjusted_total;
    totalPaid += s.paid_amount;
    totalOutstanding += s.remaining;
  }
  const previousUnpaid =
    cycleRows.length > 1
      ? cycleRows.slice(1).reduce((sum, s) => sum + s.remaining, 0)
      : 0;
  return {
    resident_id: resident.id,
    full_name: user ? user.fullName : "",
    phone: user ? user.phone : "",
    guardian_phone: resident.guardianPhone,
    resident_status: resident.status,
    start_date: toISODate(resident.startDate),
    monthly_rent: resident.monthlyRent,
    security_paid: resident.securityPaid,
    cycles: cycleRows,
    total_expected: totalExpected,
    total_paid: totalPaid,
    total_outstanding: totalOutstanding,
    previous_unpaid: previousUnpaid,
    open_cycles_count: cycleRows.filter((s) => s.remaining > 0).length,
    ...(await accommodation(resident)),
  };
}

/**
 * Add a one-time discount or extra charge to a cycle. A discount can
 * never push the adjusted total below what is already paid. Only
 * open cycles can be adjusted.
 */
export async function createAdjustment(
  hostelId: number,
  cycleId: number,
  adminId: number,
  kind: string,
  amount: number,
  reason: string,
  effectiveDate?: Date | null,
) {
  if (kind !== "discount" && kind !== "charge") {
    throw new ApiError(400, "Adjustment kind must be discount or charge");
  }
  if (amount <= 0) throw new ApiError(400, "Adjustment amount must be more than zero");
  if (!reason || reason.trim().length < 3) {
    throw new ApiError(400, "A reason is required for every adjustment");
  }
  const cycle = await prisma.rentCycle.findFirst({ where: { id: cycleId, hostelId } });
  if (!cycle) throw new ApiError(404, "Rent cycle not found");
  const adjTotal = await adjustmentsTotal(cycle.id);
  if (paymentStatus(cycle, adjTotal) === "paid") {
    throw new ApiError(400, "A fully paid cycle cannot be adjusted");
  }
  const signed = kind === "discount" ? -amount : amount;
  if (kind === "discount" && adjustedTotal(cycle, adjTotal) + signed < cycle.paidAmount) {
    throw new ApiError(400, "Discount is more than the unpaid balance");
  }
  await prisma.rentAdjustment.create({
    data: {
      residentId: cycle.residentId,
      rentCycleId: cycle.id,
      hostelId,
      amount: signed,
      kind,
      reason: reason.trim(),
      effectiveDate: effectiveDate ?? todayUtc(),
      createdBy: adminId,
    },
  });
  const serialized = await serializeCycle(cycle);
  return { ...serialized, adjustments: await cycleAdjustments(cycle.id) };
}

/** All adjustments on one cycle. */
export async function listAdjustments(hostelId: number, cycleId: number) {
  const cycle = await prisma.rentCycle.findFirst({ where: { id: cycleId, hostelId } });
  if (!cycle) throw new ApiError(404, "Rent cycle not found");
  return cycleAdjustments(cycleId);
}

/** Return the next rent due date for a resident (Phase 1 helper). */
export function nextDue(startDate: Date, durationDays = 30): Date {
  return nextDueDate(startDate, durationDays);
}

/**
 * Parse from/to (YYYY-MM-DD) or default to the current month
 * (_parse_period in app/api/v1/admin/rent.py).
 */
export function parsePeriod(dateFrom: string | null, dateTo: string | null): [Date, Date] {
  const t = todayUtc();
  const first = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0));
  const parse = (value: string): Date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      throw new ApiError(400, "Dates must be YYYY-MM-DD");
    }
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (Number.isNaN(parsed.getTime())) {
      throw new ApiError(400, "Dates must be YYYY-MM-DD");
    }
    return parsed;
  };
  const start = dateFrom ? parse(dateFrom) : first;
  const end = dateTo ? parse(dateTo) : last;
  if (end < start) throw new ApiError(400, "End date is before start date");
  return [start, end];
}
