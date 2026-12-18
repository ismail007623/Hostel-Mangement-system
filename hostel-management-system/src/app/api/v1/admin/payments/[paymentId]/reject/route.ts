// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z } from "zod";
import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

// RejectPaymentRequest: a reason is required.
const rejectSchema = z.object({
  reason: z.string().min(1).max(500),
});

export const POST = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const paymentId = Number(ctx.params.paymentId);
  const payload = await parseBody(req, rejectSchema);
  try {
    const data = await paymentService.rejectPayment(
      user.hostelId,
      paymentId,
      user.id,
      payload.reason,
    );
    return ok(data, "Payment rejected successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Payment not found");
    }
    if (err instanceof ApiError && err.status === 400) {
      // Python masks the specific ValueError here.
      throw new ApiError(400, "Payment cannot be rejected");
    }
    throw err;
  }
});
