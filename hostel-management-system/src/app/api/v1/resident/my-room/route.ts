// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { getMyRoom } from "@/server/services/resident/profileService";

// Resident's own room. The resident id is always taken from the JWT.

export const GET = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const data = await getMyRoom(currentUser);
    return ok(data, "Room fetched successfully");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("Failed to fetch room:", e);
    return fail(500, "Failed to fetch room");
  }
});
