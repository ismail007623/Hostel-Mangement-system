
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import { login, loginRequestSchema } from "@/server/services/authService";
import { clearRateLimit, clientIp, rateLimit } from "@/server/rateLimit";

// POST /api/v1/auth/login — single login for admin and resident.
// The backend decides the role from the database; the client never
// sends a role. Frontend redirects by the returned role.
export const POST = handle(async (req) => {
  const payload = await parseBody(req, loginRequestSchema);
  const key = `login:${clientIp(req)}:${payload.identifier}`;
  rateLimit(key, 5, 15 * 60 * 1000); // 5 attempts / 15 min per IP+identifier
  try {
    const data = await login(payload.identifier, payload.password);
    clearRateLimit(key);
    return ok(data, "Login successful");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to login:", err);
    throw new ApiError(500, "Failed to login");
  }
});
