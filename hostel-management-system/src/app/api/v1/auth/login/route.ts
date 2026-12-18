// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import { login, loginRequestSchema } from "@/server/services/authService";

// POST /api/v1/auth/login — single login for admin and resident.
// The backend decides the role from the database; the client never
// sends a role. Frontend redirects by the returned role.
export const POST = handle(async (req) => {
  const payload = await parseBody(req, loginRequestSchema);
  try {
    const data = await login(payload.phone, payload.password);
    return ok(data, "Login successful");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to login:", err);
    throw new ApiError(500, "Failed to login");
  }
});
