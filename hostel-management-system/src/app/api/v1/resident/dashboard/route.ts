// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { getDashboard } from "@/server/services/resident/dashboardService";

// Resident dashboard endpoint. One call for the portal home page.
// The resident id is always taken from the JWT; a resident can only
// ever see their own dashboard.

export const GET = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const data = await getDashboard(currentUser);
    return ok(data, "Dashboard fetched successfully");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("Failed to fetch resident dashboard:", e);
    return fail(500, "Failed to fetch dashboard");
  }
});
