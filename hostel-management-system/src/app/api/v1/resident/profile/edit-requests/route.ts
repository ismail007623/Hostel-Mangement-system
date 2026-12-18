// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { listOwnRequests } from "@/server/services/resident/editProfileService";

// List the logged-in resident's own edit requests.

export const GET = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const data = await listOwnRequests(currentUser);
    return ok(data, "Edit requests fetched successfully");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("Failed to fetch edit requests:", e);
    return fail(500, "Failed to fetch edit requests");
  }
});
