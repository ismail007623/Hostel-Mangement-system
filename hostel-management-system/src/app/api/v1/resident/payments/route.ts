// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { parseDate } from "@/server/dates";
import * as paymentService from "@/server/services/admin/paymentService";

// Resident payments: submit rent with a screenshot (Phase 2).
// Multipart form: rent_cycle_id, amount, method, screenshot file.
// Only png / jpg / jpeg, max 5MB. Submitting never changes the rent
// cycle; the cycle changes only when the admin approves the payment.
// Ported from app/api/v1/resident/payments.py.
export const POST = handle(async (req) => {
  const user = await requireResident(req);
  const form = await req.formData();

  const rentCycleIdRaw = form.get("rent_cycle_id");
  const amountRaw = form.get("amount");
  const methodRaw = form.get("method");
  const screenshot = form.get("screenshot");
  const transactionRef = form.get("transaction_ref");
  const methodDetail = form.get("method_detail");
  const remarks = form.get("remarks");
  const paymentDateRaw = form.get("payment_date");

  // FastAPI Form(...) validation failures are 422.
  const rentCycleId = Number(rentCycleIdRaw);
  const amount = Number(amountRaw);
  if (
    rentCycleIdRaw === null ||
    !Number.isInteger(rentCycleId) ||
    amountRaw === null ||
    !Number.isInteger(amount) ||
    amount <= 0 ||
    typeof methodRaw !== "string" ||
    !(screenshot instanceof File)
  ) {
    throw new ApiError(422, "Invalid data, please check fields", { errors: [] });
  }
  const method = methodRaw;
  if (!(paymentService.PAYMENT_METHODS as readonly string[]).includes(method)) {
    throw new ApiError(400, "Invalid payment method");
  }
  let parsedDate: Date | null = null;
  if (typeof paymentDateRaw === "string" && paymentDateRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDateRaw)) {
      throw new ApiError(400, "Payment date must be YYYY-MM-DD");
    }
    parsedDate = parseDate(paymentDateRaw);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, "Payment date must be YYYY-MM-DD");
    }
  }
  const fileBytes = Buffer.from(await screenshot.arrayBuffer());
  try {
    const data = await paymentService.submitPayment(
      user,
      rentCycleId,
      amount,
      method,
      screenshot.name,
      screenshot.type || null,
      fileBytes,
      typeof transactionRef === "string" ? transactionRef : null,
      typeof methodDetail === "string" ? methodDetail : null,
      typeof remarks === "string" ? remarks : null,
      parsedDate,
    );
    return ok(data, "Payment submitted successfully", 201);
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 404) throw new ApiError(404, "Rent cycle not found");
      if (err.status === 403) {
        throw new ApiError(403, "This rent cycle belongs to another resident");
      }
      if (err.status === 400) {
        // Python passes these three messages through and masks the rest.
        if (err.message.includes("more than the remaining rent")) {
          throw new ApiError(400, "Amount is more than the remaining rent");
        }
        if (err.message.includes("already fully paid")) {
          throw new ApiError(400, "This rent cycle is already fully paid");
        }
        if (err.message.includes("cannot be in the future")) {
          throw new ApiError(400, "Payment date cannot be in the future");
        }
        throw new ApiError(400, "Payment could not be submitted");
      }
    }
    throw err;
  }
});
