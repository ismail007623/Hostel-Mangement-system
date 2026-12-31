// Admin + resident payment logic (Phase 2, extended in Phase 7-8).
// Ported 1:1 from app/services/admin/payment_service.py.
//
// - A resident submits a rent payment with a screenshot (pending only).
//   Submitting does NOT change the rent cycle.
// - The admin approves or rejects it. Approving updates the cycle's
//   paid amount / remaining; a fully-paid cycle creates the next cycle
//   from the previous due date.
// - The admin can record a payment by hand (approved at once) for one
//   cycle, or allocate it across several open cycles, oldest first.
// - An approved payment can be reversed once, with a reason; the
//   original row is kept and the rent balance is restored.
// - Every payment carries a unique reference (PAY-YYYYMMDD-NNNN) and a
//   source ("admin" or "resident"). Only approved money counts as
//   collected rent; pending and rejected payments never do.
// - Due / paid lists are built from the resident's current cycle.
// - WhatsApp reminders are a plain wa.me link only. No WhatsApp API
//   call is ever made.

import path from "path";
import type { Payment, Resident, User } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { parseDate, toISODate, today as todayUtc, diffDays } from "@/server/dates";
import { saveUpload, signedProofUrl } from "@/server/files";
import * as rentService from "@/server/services/resident/rentService";
import type { DbClient, SerializedCycle } from "@/server/services/resident/rentService";

export const PAYMENT_METHODS = ["JazzCash", "Easypaisa", "Bank", "Cash", "Other"] as const;
export const PAYMENT_STATUSES = ["pending", "approved", "rejected", "reversed"] as const;

const ALLOWED_SCREENSHOT_EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);
const ALLOWED_SCREENSHOT_TYPES = new Set(["image/jpeg", "image/png"]);
const MAX_SCREENSHOT_BYTES = 1 * 1024 * 1024;

export { signedProofUrl };

/** Unique payment reference: PAY-YYYYMMDD-NNNN, NNNN = row id. */
function referenceFor(paymentId: number, on?: Date): string {
  const day = on ?? todayUtc();
  const ymd = toISODate(day).replace(/-/g, "");
  return `PAY-${ymd}-${String(paymentId).padStart(4, "0")}`;
}

function validateMethod(method: string, methodDetail?: string | null): void {
  if (!(PAYMENT_METHODS as readonly string[]).includes(method)) {
    throw new ApiError(400, "Invalid payment method");
  }
  if (method === "Other" && !(methodDetail ?? "").trim()) {
    throw new ApiError(400, "A description is required when the method is Other");
  }
}

/** Return building / portion / room / seat names for a resident. */
async function roomInfo(resident: Resident, db: DbClient = prisma) {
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
    portion_name: portionName,
    room_number: room ? room.roomNumber : null,
    seat_label: seat ? seat.seatLabel : null,
  };
}

/** Build a wa.me link for a Pakistani mobile number. */
export function whatsappUrl(phone: string, message: string): string {
  return rentService.whatsappUrl(phone, message);
}

/** Validate an uploaded rent screenshot. */
export function validateScreenshot(
  filename: string | null,
  contentType: string | null,
  size: number,
): void {
  if (!filename) throw new ApiError(400, "Screenshot is required");
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_SCREENSHOT_EXTENSIONS.has(ext)) {
    throw new ApiError(400, "Screenshot must be a png, jpg or jpeg image");
  }
  if (contentType && !ALLOWED_SCREENSHOT_TYPES.has(contentType)) {
    throw new ApiError(400, "Screenshot must be a png, jpg or jpeg image");
  }
  if (size > MAX_SCREENSHOT_BYTES) {
    throw new ApiError(400, "Screenshot must be smaller than 1MB");
  }
}

/** Return a filesystem-safe file name (basename, safe chars only). */
function safeScreenshotFilename(filename: string): string {
  const name = path.basename(filename || "screenshot.png").replace(/[^A-Za-z0-9._-]/g, "_");
  return name || "screenshot.png";
}

/** Serialize a payment with resident and cycle details. */
export async function paymentToDict(payment: Payment, db: DbClient = prisma) {
  const resident = await db.resident.findUnique({ where: { id: payment.residentId } });
  const user = resident
    ? await db.user.findUnique({ where: { id: resident.userId } })
    : null;
  const cycle = payment.rentCycleId
    ? await db.rentCycle.findUnique({ where: { id: payment.rentCycleId } })
    : null;
  const reviewer = payment.reviewedBy
    ? await db.user.findUnique({ where: { id: payment.reviewedBy } })
    : null;
  const reverser = payment.reversedBy
    ? await db.user.findUnique({ where: { id: payment.reversedBy } })
    : null;
  const data: Record<string, unknown> = {
    id: payment.id,
    resident_id: payment.residentId,
    full_name: user ? user.fullName : "",
    phone: user ? user.phone : "",
    rent_cycle_id: payment.rentCycleId,
    amount: payment.amount,
    method: payment.method,
    method_detail: payment.methodDetail,
    screenshot_url: signedProofUrl(payment.screenshotPath || payment.screenshotUrl),
    has_proof: Boolean(payment.screenshotPath || payment.screenshotUrl),
    payment_date: payment.paymentDate ? toISODate(payment.paymentDate) : null,
    status: payment.status,
    reject_reason: payment.rejectReason,
    reference: payment.reference,
    source: payment.source,
    transaction_ref: payment.transactionRef,
    remarks: payment.remarks,
    balance_after: payment.balanceAfter,
    reviewed_by: reviewer ? reviewer.fullName : null,
    reviewed_at: rentService.isoDateTime(payment.reviewedAt),
    reversed_by: reverser ? reverser.fullName : null,
    reversed_at: rentService.isoDateTime(payment.reversedAt),
    reversal_reason: payment.reversalReason,
    created_at: rentService.isoDateTime(payment.createdAt),
  };
  if (resident) Object.assign(data, await roomInfo(resident, db));
  if (cycle) data.cycle = await rentService.serializeCycle(cycle, db);
  return data;
}

/**
 * Submit a rent payment for the logged-in resident only. The cycle
 * must belong to this resident, must not be fully paid, and the
 * amount must not exceed the remaining rent. The cycle is NOT
 * updated here; it changes only when the admin approves.
 */
export async function submitPayment(
  user: User,
  rentCycleId: number,
  amount: number,
  method: string,
  filename: string,
  contentType: string | null,
  fileBytes: Buffer,
  transactionRef?: string | null,
  methodDetail?: string | null,
  remarks?: string | null,
  paymentDate?: Date | null,
) {
  const resident = await prisma.resident.findFirst({ where: { userId: user.id } });
  if (!resident) throw new ApiError(404, "Resident profile not found");
  const cycle = await prisma.rentCycle.findUnique({ where: { id: rentCycleId } });
  if (!cycle) throw new ApiError(404, "Rent cycle not found");
  if (cycle.residentId !== resident.id) {
    throw new ApiError(403, "This rent cycle belongs to another resident");
  }
  if (cycle.hostelId !== user.hostelId) {
    throw new ApiError(403, "This rent cycle belongs to another hostel");
  }
  if (amount <= 0) throw new ApiError(400, "Amount must be more than zero");
  const adjTotal = await rentService.adjustmentsTotal(cycle.id);
  const remaining = rentService.remainingAmount(cycle, adjTotal);
  if (remaining <= 0) throw new ApiError(400, "This rent cycle is already fully paid");
  if (amount > remaining) {
    throw new ApiError(400, "Amount is more than the remaining rent");
  }
  validateMethod(method, methodDetail);
  validateScreenshot(filename, contentType, fileBytes.length);
  const paidOn = paymentDate ?? todayUtc();
  if (paidOn > todayUtc()) {
    throw new ApiError(400, "Payment date cannot be in the future");
  }

  const payment = await prisma.$transaction(async (tx) => {
    const created = await tx.payment.create({
      data: {
        residentId: resident.id,
        rentCycleId: cycle.id,
        hostelId: user.hostelId,
        amount,
        method,
        methodDetail: (methodDetail ?? "").trim() || null,
        transactionRef: (transactionRef ?? "").trim() || null,
        remarks: (remarks ?? "").trim() || null,
        source: "resident",
        paymentDate: paidOn,
        status: "pending",
      },
    });
    const storedName = `${created.id}_${safeScreenshotFilename(filename)}`;
    const storedPath = await saveUpload("payments", storedName, fileBytes);
    return tx.payment.update({
      where: { id: created.id },
      data: {
        reference: referenceFor(created.id),
        screenshotPath: storedPath,
        screenshotUrl: storedPath,
      },
    });
  });
  return paymentToDict(payment);
}

/** List one resident's own payments, newest first. */
export async function listPaymentsForResident(residentId: number) {
  const rows = await prisma.payment.findMany({
    where: { residentId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const p of rows) out.push(await paymentToDict(p));
  return out;
}

/** List payments in the admin's hostel, newest first. */
export async function listPayments(hostelId: number, status?: string | null) {
  if (status && !(PAYMENT_STATUSES as readonly string[]).includes(status)) {
    throw new ApiError(400, "Invalid payment status");
  }
  const rows = await prisma.payment.findMany({
    where: { hostelId, ...(status ? { status } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const p of rows) out.push(await paymentToDict(p));
  return out;
}

/** Return one payment in the admin's hostel. */
export async function getPayment(hostelId: number, paymentId: number) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, hostelId },
  });
  if (!payment) throw new ApiError(404, "Payment not found");
  return paymentToDict(payment);
}

/**
 * Approve a pending payment and update its rent cycle. The payment
 * row is locked (SELECT ... FOR UPDATE) so two admins approving the
 * same payment at once cannot both succeed.
 */
export async function approvePayment(hostelId: number, paymentId: number, adminId: number) {
  const { payment, nextCycle } = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM payments WHERE id = ${paymentId} AND hostel_id = ${hostelId} FOR UPDATE`;
    if (locked.length === 0) throw new ApiError(404, "Payment not found");
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status !== "pending") throw new ApiError(400, "Payment is not pending");
    if (!payment.rentCycleId) throw new ApiError(404, "Rent cycle not found");
    const cycle = await tx.rentCycle.findUnique({ where: { id: payment.rentCycleId } });
    if (!cycle) throw new ApiError(404, "Rent cycle not found");
    // Remaining counts adjustments: a discount lowers what is owed,
    // a charge raises it. Only approved money counts as paid.
    const adjTotal = await rentService.adjustmentsTotal(cycle.id, tx);
    const remaining = rentService.remainingAmount(cycle, adjTotal);
    if (payment.amount > remaining) {
      throw new ApiError(400, "Payment amount is more than the remaining rent");
    }
    const newPaid = cycle.paidAmount + payment.amount;
    const fullyPaid = newPaid >= rentService.adjustedTotal(cycle, adjTotal);
    const updatedCycle = await tx.rentCycle.update({
      where: { id: cycle.id },
      data: { paidAmount: newPaid, status: fullyPaid ? "paid" : "partial" },
    });
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "approved",
        reviewedBy: adminId,
        reviewedAt: new Date(),
        // Remaining balance right after this payment — printed on the receipt.
        balanceAfter: rentService.remainingAmount(updatedCycle, adjTotal),
      },
    });
    const nextCycle = fullyPaid
      ? await rentService.createNextCycle(updatedCycle, tx)
      : null;
    return { payment: updatedPayment, nextCycle };
  });
  const data = await paymentToDict(payment);
  if (nextCycle) data.next_cycle = await rentService.serializeCycle(nextCycle);
  return data;
}

/** Reject a pending payment. The rent cycle is unchanged. */
export async function rejectPayment(
  hostelId: number,
  paymentId: number,
  adminId: number,
  reason: string,
) {
  const payment = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM payments WHERE id = ${paymentId} AND hostel_id = ${hostelId} FOR UPDATE`;
    if (locked.length === 0) throw new ApiError(404, "Payment not found");
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status !== "pending") throw new ApiError(400, "Payment is not pending");
    return tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "rejected",
        rejectReason: reason,
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    });
  });
  return paymentToDict(payment);
}

/**
 * Reverse an approved payment, with a mandatory reason. The original
 * payment row is kept (status becomes "reversed") and a reversal
 * record links to it. One payment can be reversed at most once. A
 * next cycle created by the payment is left in place.
 */
export async function reversePayment(
  hostelId: number,
  paymentId: number,
  adminId: number,
  reason: string,
) {
  if (!reason || reason.trim().length < 3) {
    throw new ApiError(400, "A reason is required to reverse a payment");
  }
  const { payment, reversal } = await prisma.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM payments WHERE id = ${paymentId} AND hostel_id = ${hostelId} FOR UPDATE`;
    if (locked.length === 0) throw new ApiError(404, "Payment not found");
    const payment = await tx.payment.findUniqueOrThrow({ where: { id: paymentId } });
    if (payment.status !== "approved") {
      throw new ApiError(400, "Only an approved payment can be reversed");
    }
    const existing = await tx.paymentReversal.findFirst({
      where: { paymentId: payment.id },
    });
    if (existing) throw new ApiError(400, "This payment has already been reversed");
    if (!payment.rentCycleId) throw new ApiError(404, "Rent cycle not found");
    const cycle = await tx.rentCycle.findUnique({ where: { id: payment.rentCycleId } });
    if (!cycle) throw new ApiError(404, "Rent cycle not found");
    const reversal = await tx.paymentReversal.create({
      data: {
        paymentId: payment.id,
        hostelId,
        amount: payment.amount,
        reason: reason.trim(),
        reversedBy: adminId,
      },
    });
    const updatedPayment = await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: "reversed",
        reversedBy: adminId,
        reversedAt: new Date(),
        reversalReason: reason.trim(),
      },
    });
    const newPaid = Math.max(0, cycle.paidAmount - payment.amount);
    const adjTotal = await rentService.adjustmentsTotal(cycle.id, tx);
    const status =
      newPaid >= rentService.adjustedTotal(cycle, adjTotal)
        ? "paid"
        : newPaid > 0
          ? "partial"
          : "due";
    await tx.rentCycle.update({
      where: { id: cycle.id },
      data: { paidAmount: newPaid, status },
    });
    return { payment: updatedPayment, reversal };
  });
  const data = await paymentToDict(payment);
  data.reversal = {
    id: reversal.id,
    amount: reversal.amount,
    reason: reversal.reason,
    created_at: rentService.isoDateTime(reversal.createdAt),
  };
  return data;
}

/**
 * Record a payment on a resident's behalf (e.g. cash handed over).
 * Created already approved — the recording admin is the reviewer.
 * With a rentCycleId the whole amount goes to that one cycle.
 * Without one the amount is allocated across the resident's open
 * cycles, oldest first, one payment row per cycle. Any amount above
 * the total outstanding is rejected: advance credit is not supported.
 */
export interface PaymentProof {
  filename: string;
  contentType: string | null;
  bytes: Buffer;
}

export async function recordPaymentByAdmin(
  hostelId: number,
  adminId: number,
  residentId: number,
  rentCycleId: number | null,
  amount: number,
  method: string,
  paymentDate?: Date | null,
  transactionRef?: string | null,
  methodDetail?: string | null,
  remarks?: string | null,
  proof?: PaymentProof | null,
) {
  const resident = await prisma.resident.findFirst({
    where: { id: residentId, hostelId },
  });
  if (!resident) throw new ApiError(404, "Resident not found");
  if (amount <= 0) throw new ApiError(400, "Amount must be more than zero");
  validateMethod(method, methodDetail);
  // Optional screenshot proof for online methods (JazzCash/Easypaisa/
  // Bank); cash needs none. Same 1MB png/jpg rule as resident proofs.
  if (proof) validateScreenshot(proof.filename, proof.contentType, proof.bytes.length);
  const paidOn = paymentDate ?? todayUtc();

  const { payments, nextCycles } = await prisma.$transaction(async (tx) => {
    // Lock the resident's cycles (oldest first) so a concurrent
    // record/approve cannot double-count the same remaining rent.
    const lockedIds = await tx.$queryRaw<{ id: number }[]>`
      SELECT id FROM rent_cycles WHERE resident_id = ${resident.id}
      ORDER BY start_date ASC, id ASC FOR UPDATE`;
    const cyclesById = new Map(
      (
        await tx.rentCycle.findMany({
          where: { id: { in: lockedIds.map((r) => r.id) } },
          orderBy: [{ startDate: "asc" }, { id: "asc" }],
        })
      ).map((c) => [c.id, c]),
    );

    const targets: { cycleId: number; part: number }[] = [];
    if (rentCycleId !== null && rentCycleId !== undefined) {
      const cycle = await tx.rentCycle.findFirst({
        where: { id: rentCycleId, hostelId },
      });
      if (!cycle) throw new ApiError(404, "Rent cycle not found");
      if (cycle.residentId !== resident.id) {
        throw new ApiError(400, "This rent cycle belongs to another resident");
      }
      const lockedCycle = cyclesById.get(cycle.id) ?? cycle;
      const adjTotal = await rentService.adjustmentsTotal(lockedCycle.id, tx);
      const remaining = rentService.remainingAmount(lockedCycle, adjTotal);
      if (remaining <= 0) {
        throw new ApiError(400, "This rent cycle is already fully paid");
      }
      if (amount > remaining) {
        throw new ApiError(400, "Amount is more than the remaining rent");
      }
      targets.push({ cycleId: lockedCycle.id, part: amount });
    } else {
      let left = amount;
      for (const cycle of cyclesById.values()) {
        if (left <= 0) break;
        const adjTotal = await rentService.adjustmentsTotal(cycle.id, tx);
        const remaining = rentService.remainingAmount(cycle, adjTotal);
        if (remaining <= 0) continue;
        const take = Math.min(left, remaining);
        targets.push({ cycleId: cycle.id, part: take });
        left -= take;
      }
      if (left > 0) {
        throw new ApiError(400, "Amount is more than the total outstanding rent");
      }
    }

    const payments: Payment[] = [];
    const settledCycles = [];
    for (const { cycleId, part } of targets) {
      const cycle = cyclesById.get(cycleId)!;
      const adjTotal = await rentService.adjustmentsTotal(cycle.id, tx);
      const created = await tx.payment.create({
        data: {
          residentId: resident.id,
          rentCycleId: cycle.id,
          hostelId,
          amount: part,
          method,
          methodDetail: (methodDetail ?? "").trim() || null,
          transactionRef: (transactionRef ?? "").trim() || null,
          remarks: (remarks ?? "").trim() || null,
          source: "admin",
          paymentDate: paidOn,
          status: "approved",
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      });
      const newPaid = cycle.paidAmount + part;
      const fullyPaid = newPaid >= rentService.adjustedTotal(cycle, adjTotal);
      const updatedCycle = await tx.rentCycle.update({
        where: { id: cycle.id },
        data: { paidAmount: newPaid, status: fullyPaid ? "paid" : "partial" },
      });
      const payment = await tx.payment.update({
        where: { id: created.id },
        data: {
          reference: referenceFor(created.id, paidOn),
          balanceAfter: rentService.remainingAmount(updatedCycle, adjTotal),
        },
      });
      payments.push(payment);
      if (fullyPaid) settledCycles.push(updatedCycle);
    }

    if (proof && payments.length > 0) {
      const storedName = `${payments[0].id}_${safeScreenshotFilename(proof.filename)}`;
      const storedPath = await saveUpload("payments", storedName, proof.bytes);
      for (let i = 0; i < payments.length; i++) {
        payments[i] = await tx.payment.update({
          where: { id: payments[i].id },
          data: { screenshotPath: storedPath, screenshotUrl: storedPath },
        });
      }
    }

    // A fully-paid cycle starts its next cycle.
    const nextCycles: SerializedCycle[] = [];
    for (const cycle of settledCycles) {
      const nxt = await rentService.createNextCycle(cycle, tx);
      if (nxt) nextCycles.push(await rentService.serializeCycle(nxt, tx));
    }
    return { payments, nextCycles };
  });

  const paymentDicts = [];
  for (const p of payments) paymentDicts.push(await paymentToDict(p));
  const data: Record<string, unknown> = {
    payments: paymentDicts,
    allocated_total: payments.reduce((sum, p) => sum + p.amount, 0),
  };
  if (nextCycles.length > 0) {
    data.next_cycles = nextCycles;
    if (nextCycles.length === 1) {
      // Back-compat with the Phase 7 shape (single cycle).
      data.next_cycle = nextCycles[0];
    }
  }
  if (payments.length === 1) Object.assign(data, paymentDicts[0]);
  return data;
}

/** extra_charge_service.list_extras shape (all extras, id order). */
async function listExtras(residentId: number) {
  const rows = await prisma.residentExtraCharge.findMany({
    where: { residentId },
    orderBy: { id: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    resident_id: r.residentId,
    name: r.name,
    monthly_amount: r.monthlyAmount,
    is_active: r.isActive,
    start_date: r.startDate ? toISODate(r.startDate) : null,
    end_date: r.endDate ? toISODate(r.endDate) : null,
  }));
}

/**
 * Build one due-list row for a resident's open cycles. The row
 * aggregates all open cycles: total remaining is the sum, the due
 * date is the earliest open one, and the status reflects the worst
 * open cycle — an overdue cycle is never hidden behind a newer one.
 */
async function currentCycleRow(hostelId: number, resident: Resident) {
  const cycles = await prisma.rentCycle.findMany({
    where: { residentId: resident.id },
    orderBy: [{ startDate: "asc" }, { id: "asc" }],
  });
  if (cycles.length === 0) return null;
  const serialized: SerializedCycle[] = [];
  for (const c of cycles) serialized.push(await rentService.serializeCycle(c));
  const openCycles = serialized.filter((s) => s.remaining > 0);
  if (openCycles.length === 0) return null;
  const oldest = openCycles[0];
  const totalRemaining = openCycles.reduce((sum, s) => sum + s.remaining, 0);
  const totalPayable = openCycles.reduce((sum, s) => sum + s.adjusted_total, 0);
  const totalPaid = openCycles.reduce((sum, s) => sum + s.paid_amount, 0);
  const anyOverdue = openCycles.some((s) => s.is_overdue);
  const anyPartial = openCycles.some((s) => s.is_partial);
  const t = todayUtc();
  const dueSoon =
    !anyOverdue &&
    openCycles.some((s) => diffDays(t, parseDate(s.due_date)) <= rentService.DUE_SOON_DAYS);
  let status: string;
  if (anyOverdue) status = "overdue";
  else if (dueSoon) status = "due_soon";
  else if (anyPartial) status = "partial";
  else status = oldest.status;
  const user = await prisma.user.findUnique({ where: { id: resident.userId } });
  const message =
    `Assalam-o-Alaikum ${user ? user.fullName : ""}, ` +
    `aapka hostel rent Rs ${totalRemaining} due hai, ` +
    `due date ${oldest.due_date} hai. ` +
    "Please jald pay kar dein.";
  const extras = await listExtras(resident.id);
  const extrasTotal = extras
    .filter((e) => e.is_active)
    .reduce((sum, e) => sum + e.monthly_amount, 0);
  return {
    resident_id: resident.id,
    full_name: user ? user.fullName : "",
    phone: user ? user.phone : "",
    guardian_phone: resident.guardianPhone,
    monthly_rent: resident.monthlyRent,
    extras_total: extrasTotal,
    monthly_total: resident.monthlyRent + extrasTotal,
    extras,
    cycle: oldest,
    remaining: totalRemaining,
    total_payable: totalPayable,
    total_paid: totalPaid,
    open_cycles_count: openCycles.length,
    has_partial: anyPartial,
    status,
    whatsapp_url: whatsappUrl(user ? user.phone : "", message),
    ...(await roomInfo(resident)),
  };
}

/** Return residents with an open rent cycle, filtered by status. */
export async function getDueList(hostelId: number, statusFilter = "all") {
  if (
    !["due", "overdue", "due_soon", "partial", "upcoming", "paid", "all"].includes(
      statusFilter,
    )
  ) {
    throw new ApiError(400, "Invalid status filter");
  }
  // Catch-up first, so a resident whose next cycle started while
  // the server was down shows up here with the right balance.
  await rentService.ensureCycles(hostelId);
  const residents = await prisma.resident.findMany({
    where: { hostelId, status: "active" },
  });
  const rows = [];
  for (const resident of residents) {
    const row = await currentCycleRow(hostelId, resident);
    if (!row) continue;
    if (row.remaining <= 0) continue;
    if (statusFilter === "overdue" && row.status !== "overdue") continue;
    if (statusFilter === "due_soon" && row.status !== "due_soon") continue;
    if (statusFilter === "due" && row.status === "overdue") continue;
    if (statusFilter === "partial" && !row.has_partial) continue;
    if (statusFilter === "upcoming" && row.cycle.timing_status !== "upcoming") continue;
    if (statusFilter === "paid") continue;
    rows.push(row);
  }
  rows.sort((a, b) =>
    a.cycle.due_date < b.cycle.due_date ? -1 : a.cycle.due_date > b.cycle.due_date ? 1 : 0,
  );
  return rows;
}

/** Return fully-paid cycles in the admin's hostel, newest first. */
export async function getPaidList(hostelId: number) {
  const cycles = await prisma.rentCycle.findMany({
    where: { hostelId },
    orderBy: [{ dueDate: "desc" }, { id: "desc" }],
  });
  const rows = [];
  for (const cycle of cycles) {
    const adjTotal = await rentService.adjustmentsTotal(cycle.id);
    if (cycle.paidAmount < rentService.adjustedTotal(cycle, adjTotal)) continue;
    const resident = await prisma.resident.findUnique({
      where: { id: cycle.residentId },
    });
    if (!resident) continue;
    const user = await prisma.user.findUnique({ where: { id: resident.userId } });
    rows.push({
      resident_id: resident.id,
      full_name: user ? user.fullName : "",
      phone: user ? user.phone : "",
      monthly_rent: resident.monthlyRent,
      extras_total: Math.max(0, cycle.totalAmount - resident.monthlyRent),
      monthly_total: cycle.totalAmount,
      cycle: await rentService.serializeCycle(cycle),
      ...(await roomInfo(resident)),
    });
  }
  return rows;
}

/**
 * Period totals for the Payments KPI cards. The period is defined by
 * payment date. Collected counts approved payments only.
 */
export async function getPaymentsSummary(hostelId: number, dateFrom: Date, dateTo: Date) {
  const payments = await prisma.payment.findMany({
    where: { hostelId, paymentDate: { gte: dateFrom, lte: dateTo } },
  });
  let totalCollected = 0;
  let approvedCount = 0;
  let approvedAmount = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let rejectedCount = 0;
  let rejectedAmount = 0;
  let reversedCount = 0;
  let reversedAmount = 0;
  for (const p of payments) {
    if (p.status === "approved") {
      totalCollected += p.amount;
      approvedCount += 1;
      approvedAmount += p.amount;
    } else if (p.status === "pending") {
      pendingCount += 1;
      pendingAmount += p.amount;
    } else if (p.status === "rejected") {
      rejectedCount += 1;
      rejectedAmount += p.amount;
    } else if (p.status === "reversed") {
      reversedCount += 1;
      reversedAmount += p.amount;
    }
  }
  return {
    period: { from: toISODate(dateFrom), to: toISODate(dateTo) },
    total_collected: totalCollected,
    approved_count: approvedCount,
    approved_amount: approvedAmount,
    pending_count: pendingCount,
    pending_amount: pendingAmount,
    rejected_count: rejectedCount,
    rejected_amount: rejectedAmount,
    reversed_count: reversedCount,
    reversed_amount: reversedAmount,
    payments_count: payments.length,
  };
}

/** Everything a receipt needs for one payment. */
export async function getReceiptData(hostelId: number, paymentId: number) {
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, hostelId },
  });
  if (!payment) throw new ApiError(404, "Payment not found");
  const hostel = await prisma.hostel.findUnique({ where: { id: hostelId } });
  const resident = await prisma.resident.findUnique({
    where: { id: payment.residentId },
  });
  const user = resident
    ? await prisma.user.findUnique({ where: { id: resident.userId } })
    : null;
  const cycle = payment.rentCycleId
    ? await prisma.rentCycle.findUnique({ where: { id: payment.rentCycleId } })
    : null;
  const recorder = payment.reviewedBy
    ? await prisma.user.findUnique({ where: { id: payment.reviewedBy } })
    : null;
  const accommodation = resident ? await roomInfo(resident) : null;
  // Remaining balance at the time of payment: the figure stored when
  // the payment was approved; for older rows fall back to the
  // cycle's current remaining.
  let remaining = payment.balanceAfter;
  if (remaining === null && cycle) {
    const adjTotal = await rentService.adjustmentsTotal(cycle.id);
    remaining = rentService.remainingAmount(cycle, adjTotal);
  }
  return {
    reference: payment.reference || `PAY-${String(payment.id).padStart(6, "0")}`,
    status: payment.status,
    hostel_name: hostel ? hostel.name : "Taqwa Boys Hostel",
    hostel_address: hostel ? hostel.address : null,
    hostel_phone: hostel ? hostel.contactPhone : null,
    resident_name: user ? user.fullName : "",
    resident_phone: user ? user.phone : "",
    building_name: accommodation ? accommodation.building_name : null,
    room_number: accommodation ? accommodation.room_number : null,
    seat_label: accommodation ? accommodation.seat_label : null,
    payment_date: payment.paymentDate ? toISODate(payment.paymentDate) : null,
    method: payment.method,
    method_detail: payment.methodDetail,
    transaction_ref: payment.transactionRef,
    amount: payment.amount,
    cycle_start: cycle ? toISODate(cycle.startDate) : null,
    cycle_due: cycle ? toISODate(cycle.dueDate) : null,
    remaining_balance: remaining,
    recorded_by: recorder ? recorder.fullName : null,
    source: payment.source,
    reversal_reason: payment.reversalReason,
  };
}

export type ReceiptData = Awaited<ReturnType<typeof getReceiptData>>;

/** Return paid-this-month, due and overdue counts for the dashboard. */
export async function getRentCounts(hostelId: number) {
  const t = todayUtc();
  const [, grace] = await rentService.getHostelSettings(hostelId);
  const cycles = await prisma.rentCycle.findMany({ where: { hostelId } });
  let dueCount = 0;
  let overdueCount = 0;
  for (const cycle of cycles) {
    const adjTotal = await rentService.adjustmentsTotal(cycle.id);
    const status = rentService.effectiveStatus(cycle, grace, t, adjTotal);
    if (cycle.paidAmount >= rentService.adjustedTotal(cycle, adjTotal)) continue;
    if (status === "overdue") overdueCount += 1;
    else dueCount += 1;
  }
  const monthStart = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
  const approved = await prisma.payment.findMany({
    where: { hostelId, status: "approved" },
  });
  let paidThisMonth = 0;
  let paidAmountThisMonth = 0;
  for (const payment of approved) {
    const paidOn =
      payment.paymentDate ??
      (payment.createdAt
        ? new Date(
            Date.UTC(
              payment.createdAt.getUTCFullYear(),
              payment.createdAt.getUTCMonth(),
              payment.createdAt.getUTCDate(),
            ),
          )
        : null);
    if (paidOn && paidOn >= monthStart) {
      paidThisMonth += 1;
      paidAmountThisMonth += payment.amount;
    }
  }
  return {
    paid_this_month: paidThisMonth,
    paid_amount_this_month: paidAmountThisMonth,
    due_count: dueCount,
    overdue_count: overdueCount,
  };
}
