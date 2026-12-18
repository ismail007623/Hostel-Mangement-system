// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { getMe } from "@/server/services/resident/profileService";

// Resident profile: own profile. The resident id is always taken
// from the JWT. Any other id in the request is ignored, so a
// resident can never see another resident.

export const GET = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const data = await getMe(currentUser);
    return ok(data, "Profile fetched successfully");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    console.error("Failed to fetch profile:", e);
    return fail(500, "Failed to fetch profile");
  }
});
