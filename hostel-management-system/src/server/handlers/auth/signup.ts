import { handle, ok, parseBody } from "@/server/envelope";
import { signupOwner, signupRequestSchema } from "@/server/services/authService";
import { clientIp, rateLimit } from "@/server/rateLimit";

// POST /api/v1/auth/signup — new hostel owner: creates their hostel,
// makes them its admin, starts 14-day trial, returns login tokens.
export const POST = handle(async (req) => {
  rateLimit(`signup:${clientIp(req)}`, 3, 60 * 60 * 1000); // 3/hour/IP
  const payload = await parseBody(req, signupRequestSchema);
  const data = await signupOwner(payload);
  return ok(data, "Account created, your 14-day free trial has started", 201);
});
