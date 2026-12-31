import { handle, ok, parseBody } from "@/server/envelope";
import { forgotPasswordSchema, requestEmailOtp } from "@/server/services/authService";
import { clientIp, rateLimit } from "@/server/rateLimit";

// POST /api/v1/auth/forgot-password — email OTP reset.
// Same generic response whether or not the email has an account.
export const POST = handle(async (req) => {
  rateLimit(`forgot:${clientIp(req)}`, 3, 60 * 60 * 1000);
  const payload = await parseBody(req, forgotPasswordSchema);
  rateLimit(`forgot-email:${payload.email}`, 5, 60 * 60 * 1000);
  await requestEmailOtp(payload.email);
  return ok(
    { whatsapp: process.env.SUPPORT_WHATSAPP_NUMBER ?? null },
    "If this email has an account, a 6-digit code has been sent to it",
  );
});
