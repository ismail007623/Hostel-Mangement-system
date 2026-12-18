// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as settingsService from "@/server/services/admin/settingsService";

export const PUT = handle(async (req) => {
  const user = await requireAdmin(req);
  const payload = await parseBody(req, settingsService.securitySettingsSchema);
  try {
    const data = await settingsService.updateSecurity(user.hostelId, user, payload);
    return ok(data, "Security settings saved");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Hostel not found");
    }
    throw err;
  }
});
