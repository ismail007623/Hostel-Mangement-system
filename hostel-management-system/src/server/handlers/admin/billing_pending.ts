import { requireAdmin } from "@/server/auth";
import { handle, ok } from "@/server/envelope";
import { listPendingPayments, requireSuperAdmin } from "@/server/services/subscriptionService";

// GET /api/v1/admin/billing/pending — super-admin only
export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  requireSuperAdmin(user.phone);
  return ok(await listPendingPayments(), "Pending payments fetched successfully");
});
