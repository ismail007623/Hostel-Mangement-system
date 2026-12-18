// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z } from "zod";
import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

// ReversePaymentRequest: a reason is required.
const reverseSchema = z.object({
  reason: z.string().min(3).max(500),
});

export const POST = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const paymentId = Number(ctx.params.paymentId);
  const payload = await parseBody(req, reverseSchema);
  try {
    const data = await paymentService.reversePayment(
      user.hostelId,
      paymentId,
      user.id,
      payload.reason,
    );
    return ok(data, "Payment reversed successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Payment not found");
    }
    throw err;
  }
});
