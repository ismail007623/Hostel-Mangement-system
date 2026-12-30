import { z } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import { requireSuperAdmin, reviewPayment } from "@/server/services/subscriptionService";

const schema = z.object({
  decision: z.enum(["approved", "rejected"]),
  remarks: z.string().trim().max(500).optional(),
});

// POST /api/v1/admin/billing/[paymentId]/review — super-admin only.
// Approve extends the hostel plan by 30 days.
export const POST = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  requireSuperAdmin(user.phone);
  if (!/^\d+$/.test(ctx.params.paymentId)) throw new ApiError(404, "Payment not found");
  const payload = await parseBody(req, schema);
  const data = await reviewPayment(Number(ctx.params.paymentId), payload.decision, payload.remarks);
  return ok(data, `Payment ${payload.decision}`);
});
