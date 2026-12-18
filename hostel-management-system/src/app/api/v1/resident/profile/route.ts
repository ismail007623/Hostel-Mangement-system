// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import {
  editProfileRequestSchema,
  normalizeEditProfileRequest,
  updateGuardianPhone,
} from "@/server/services/resident/profileService";

// Edit own profile. Guardian phone changes directly; name/phone
// changes need admin approval (Phase 2 flow) and are not applied here.

export const PUT = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const payload = normalizeEditProfileRequest(
      await parseBody(req, editProfileRequestSchema),
    );
    if (payload.guardian_phone) {
      const data = await updateGuardianPhone(currentUser, payload.guardian_phone);
      return ok(data, "Profile updated successfully");
    }
    return ok({ needs_approval: true }, "Name or phone change needs admin approval");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // Zod validation errors are converted to the 422 envelope by handle().
    if (e instanceof Error && e.name === "ZodError") throw e;
    console.error("Failed to update profile:", e);
    return fail(500, "Failed to update profile");
  }
});
