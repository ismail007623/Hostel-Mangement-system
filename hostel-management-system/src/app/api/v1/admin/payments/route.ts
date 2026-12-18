// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z } from "zod";
import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import { parseDate } from "@/server/dates";
import * as paymentService from "@/server/services/admin/paymentService";

// Admin payments: list, record (Phase 2, 7, 8).
// Ported from app/api/v1/admin/payments.py.

// RecordPaymentRequest: with a rent_cycle_id the whole amount goes
// to that cycle; without one it is allocated across the resident's
// open cycles, oldest first. "Other" needs a method_detail.
const recordPaymentSchema = z.object({
  resident_id: z.number().int(),
  rent_cycle_id: z.number().int().nullish(),
  amount: z.number().int().gt(0),
  method: z.string().regex(/^(JazzCash|Easypaisa|Bank|Cash|Other)$/),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
  transaction_ref: z.string().max(100).nullish(),
  method_detail: z.string().max(100).nullish(),
  remarks: z.string().max(500).nullish(),
});

export const POST = handle(async (req) => {
  const user = await requireAdmin(req);
  const payload = await parseBody(req, recordPaymentSchema);
  const data = await paymentService.recordPaymentByAdmin(
    user.hostelId,
    user.id,
    payload.resident_id,
    payload.rent_cycle_id ?? null,
    payload.amount,
    payload.method,
    payload.payment_date ? parseDate(payload.payment_date) : null,
    payload.transaction_ref ?? null,
    payload.method_detail ?? null,
    payload.remarks ?? null,
  );
  return ok(data, "Payment recorded successfully", 201);
});

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status");
  try {
    const data = await paymentService.listPayments(user.hostelId, statusFilter);
    return ok(data, "Payments fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      throw new ApiError(400, "Invalid payment status");
    }
    throw err;
  }
});
