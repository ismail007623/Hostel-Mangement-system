// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/envelope";
import { getDashboard } from "@/server/services/admin/dashboardService";

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  try {
    const data = await getDashboard(currentUser.hostelId);
    return ok(data, "Dashboard fetched successfully");
  } catch (error) {
    console.error("Failed to fetch dashboard:", error);
    throw new ApiError(500, "Failed to fetch dashboard");
  }
});
