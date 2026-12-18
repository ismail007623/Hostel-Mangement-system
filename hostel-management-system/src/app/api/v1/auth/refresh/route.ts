// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import { refresh, refreshRequestSchema } from "@/server/services/authService";

// POST /api/v1/auth/refresh — rotate a refresh token and get a new pair.
export const POST = handle(async (req) => {
  const payload = await parseBody(req, refreshRequestSchema);
  try {
    const data = await refresh(payload.refresh_token);
    return ok(data, "Token refreshed successfully");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to refresh token:", err);
    throw new ApiError(500, "Failed to refresh token");
  }
});
