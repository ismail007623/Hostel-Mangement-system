// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { requireUser } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  changePassword,
  changePasswordRequestSchema,
} from "@/server/services/authService";

// POST /api/v1/auth/change-password — change the logged-in user's
// own password. Other sessions are signed out (their refresh token
// is revoked); this session's access token keeps working until its
// short expiry.
export const POST = handle(async (req) => {
  const currentUser = await requireUser(req);
  const payload = await parseBody(req, changePasswordRequestSchema);
  try {
    await changePassword(currentUser, payload.current_password, payload.new_password);
    return ok(null, "Password changed successfully");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to change password:", err);
    throw new ApiError(500, "Failed to change password");
  }
});
