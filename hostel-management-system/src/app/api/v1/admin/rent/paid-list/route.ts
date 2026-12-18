// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const data = await paymentService.getPaidList(user.hostelId);
  return ok(data, "Paid list fetched successfully");
});
