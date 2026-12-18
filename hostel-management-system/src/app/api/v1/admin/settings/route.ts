// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as settingsService from "@/server/services/admin/settingsService";

// Admin settings: one section at a time (Phase 10).
// Ported from app/api/v1/admin/settings.py. Rent duration is fixed
// at 30 days — the API refuses any other value.

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  try {
    const data = await settingsService.getSettings(user.hostelId, user);
    return ok(data, "Settings fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Hostel not found");
    }
    throw err;
  }
});

export const PUT = handle(async (req) => {
  const user = await requireAdmin(req);
  const payload = await parseBody(req, settingsService.legacySettingsSchema);
  try {
    const data = await settingsService.updateLegacy(
      user.hostelId,
      user,
      payload.rent_duration_days ?? null,
      payload.grace_days ?? null,
      payload.security_standard ?? null,
    );
    return ok(data, "Settings updated successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Hostel not found");
    }
    throw err;
  }
});
