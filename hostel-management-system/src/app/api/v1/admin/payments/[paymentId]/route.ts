// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

export const GET = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const paymentId = Number(ctx.params.paymentId);
  try {
    const data = await paymentService.getPayment(user.hostelId, paymentId);
    return ok(data, "Payment fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Payment not found");
    }
    throw err;
  }
});
