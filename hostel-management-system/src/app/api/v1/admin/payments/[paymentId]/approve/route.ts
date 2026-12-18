// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

export const POST = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const paymentId = Number(ctx.params.paymentId);
  try {
    const data = await paymentService.approvePayment(user.hostelId, paymentId, user.id);
    return ok(data, "Payment approved successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Payment not found");
    }
    if (err instanceof ApiError && err.status === 400) {
      // Python masks the specific ValueError here.
      throw new ApiError(400, "Payment cannot be approved");
    }
    throw err;
  }
});
