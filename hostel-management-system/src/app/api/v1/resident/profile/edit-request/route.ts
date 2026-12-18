// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import {
  editProfileRequestSchema,
  normalizeEditProfileRequest,
} from "@/server/services/resident/profileService";
import { submitEditRequest } from "@/server/services/resident/editProfileService";

// Submit a profile edit request. Guardian-only changes are applied
// immediately. Name / phone / CNIC changes are stored as pending
// and need admin approval.

export const POST = handle(async (req) => {
  try {
    const currentUser = await requireResident(req);
    const payload = normalizeEditProfileRequest(
      await parseBody(req, editProfileRequestSchema),
    );
    const data = await submitEditRequest(currentUser, payload);
    return ok(data, "Edit request submitted successfully", 201);
  } catch (e) {
    if (e instanceof ApiError) throw e;
    // Zod validation errors are converted to the 422 envelope by handle().
    if (e instanceof Error && e.name === "ZodError") throw e;
    console.error("Failed to submit edit request:", e);
    return fail(500, "Failed to submit edit request");
  }
});
