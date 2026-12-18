// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const url = new URL(req.url);
  const statusFilter = url.searchParams.get("status") ?? "all";
  try {
    const data = await paymentService.getDueList(user.hostelId, statusFilter);
    return ok(data, "Due list fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      throw new ApiError(400, "Invalid status filter");
    }
    throw err;
  }
});
