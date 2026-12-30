import { handle, ok, parseBody } from "@/server/envelope";
import { forgotPasswordSchema, requestPasswordReset } from "@/server/services/authService";
import { clientIp, rateLimit } from "@/server/rateLimit";

// POST /api/v1/auth/forgot-password — no email/SMS OTP in POC.
// Records the request; support resets via WhatsApp verification.
export const POST = handle(async (req) => {
  rateLimit(`forgot:${clientIp(req)}`, 3, 60 * 60 * 1000);
  const payload = await parseBody(req, forgotPasswordSchema);
  await requestPasswordReset(payload.phone);
  return ok(
    { whatsapp: process.env.SUPPORT_WHATSAPP_NUMBER ?? null },
    "Request received. Please WhatsApp support from this number to reset your password",
  );
});
