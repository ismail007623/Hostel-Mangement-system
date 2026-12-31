import { handle, ok, parseBody } from "@/server/envelope";
import { resetPasswordSchema, resetPasswordWithOtp } from "@/server/services/authService";
import { clientIp, rateLimit } from "@/server/rateLimit";

// POST /api/v1/auth/reset-password — verify email OTP, set password.
export const POST = handle(async (req) => {
  rateLimit(`reset:${clientIp(req)}`, 10, 60 * 60 * 1000);
  const payload = await parseBody(req, resetPasswordSchema);
  await resetPasswordWithOtp(payload.email, payload.code, payload.new_password);
  return ok(null, "Password reset. Please login with your new password");
});
