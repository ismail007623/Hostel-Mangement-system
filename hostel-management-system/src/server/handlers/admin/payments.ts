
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
// Online methods may attach a screenshot proof (multipart field
// "screenshot", png/jpg, max 1MB); JSON requests still work as before.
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
  let payload: z.infer<typeof recordPaymentSchema>;
  let proof: paymentService.PaymentProof | null = null;

  if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    const form = await req.formData();
    const str = (key: string) => {
      const v = form.get(key);
      return typeof v === "string" && v !== "" ? v : null;
    };
    const num = (key: string) => {
      const v = str(key);
      return v === null ? null : Number(v);
    };
    payload = recordPaymentSchema.parse({
      resident_id: num("resident_id"),
      rent_cycle_id: num("rent_cycle_id"),
      amount: num("amount"),
      method: str("method"),
      payment_date: str("payment_date"),
      transaction_ref: str("transaction_ref"),
      method_detail: str("method_detail"),
      remarks: str("remarks"),
    });
    const screenshot = form.get("screenshot");
    if (screenshot instanceof File && screenshot.size > 0) {
      proof = {
        filename: screenshot.name,
        contentType: screenshot.type || null,
        bytes: Buffer.from(await screenshot.arrayBuffer()),
      };
    }
  } else {
    payload = await parseBody(req, recordPaymentSchema);
  }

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
    proof,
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
