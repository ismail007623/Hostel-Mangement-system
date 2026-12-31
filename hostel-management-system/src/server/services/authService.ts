import { z } from "zod";
import type { User } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { normalizePhone, phoneSchema } from "@/lib/phone";
import { emailSchema, normalizeEmail } from "@/lib/email";
import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import { sendOtpEmail } from "@/server/email";
import {
  createAccessToken,
  createRefreshToken,
  decodeToken,
  hashPassword,
  hashRefreshToken,
  verifyPassword,
} from "@/server/auth";

// Auth service: login and refresh-token rotation.
// Ported 1:1 from app/services/auth_service.py (+ app/schemas/auth.py).
// Login decides the role from the database row. The client never
// sends a role. Refresh tokens are stored only as a SHA-256 hash.

export const PHONE_PATTERN = /^03\d{9}$/;
export const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

export const IDENTIFIER_MESSAGE =
  "Enter a valid mobile number or email, e.g. 03001234567 or you@example.com";

/** Login identifier: mobile number (any +92/03 format) OR email.
    Normalized to canonical 03XXXXXXXXX or lowercase email.
    Legacy `phone` field still accepted. */
export const loginRequestSchema = z
  .object({
    identifier: z.string().optional(),
    phone: z.string().optional(),
    password: z.string().min(6, "Enter your password").max(100),
  })
  .transform((v, ctx) => {
    const raw = (v.identifier ?? v.phone ?? "").trim();
    const normalized = raw.includes("@") ? normalizeEmail(raw) : normalizePhone(raw);
    if (!normalized) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["identifier"], message: IDENTIFIER_MESSAGE });
      return z.NEVER;
    }
    return { identifier: normalized, password: v.password };
  });

export const refreshRequestSchema = z.object({
  refresh_token: z.string().min(10),
});

export const changePasswordRequestSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(8).max(128),
});

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  role: string;
  user_id: number;
  hostel_id: number;
  full_name: string;
}

async function issueTokens(user: User): Promise<TokenResponse> {
  const access = await createAccessToken(user.id, user.hostelId, user.role);
  const refresh = await createRefreshToken(user.id);
  await prisma.user.update({
    where: { id: user.id },
    data: { refreshTokenHash: hashRefreshToken(refresh) },
  });
  return {
    access_token: access,
    refresh_token: refresh,
    role: user.role,
    user_id: user.id,
    hostel_id: user.hostelId,
    full_name: user.fullName,
  };
}

/** Verify mobile-or-email + password and issue tokens. */
export async function login(identifier: string, password: string): Promise<TokenResponse> {
  const user = identifier.includes("@")
    ? await prisma.user.findUnique({ where: { email: identifier } })
    : await prisma.user.findUnique({ where: { phone: identifier } });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Invalid mobile number/email or password");
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, "Invalid mobile number/email or password");
  }
  return issueTokens(user);
}

/** Rotate a refresh token and issue a new token pair. */
export async function refresh(refreshToken: string): Promise<TokenResponse> {
  const payload = await decodeToken(refreshToken);
  if (payload.type !== "refresh") {
    throw new ApiError(401, "Invalid refresh token");
  }
  const userId = Number(payload.sub);
  if (!Number.isInteger(userId)) {
    throw new ApiError(401, "Invalid refresh token");
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Invalid refresh token");
  }
  if (user.refreshTokenHash !== hashRefreshToken(refreshToken)) {
    throw new ApiError(401, "Invalid refresh token");
  }
  return issueTokens(user);
}

/**
 * Check a new password's strength: at least 8 characters with a
 * letter and a digit. Throws ApiError(400) with a plain message
 * the frontend can show.
 */
export function validateNewPassword(password: string): void {
  if (password.length < 8) {
    throw new ApiError(400, "New password must be at least 8 characters");
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    // Python str.isalpha()/isdigit() also accept non-ASCII letters/digits.
    const hasLetter = [...password].some((c) => /\p{L}/u.test(c));
    const hasDigit = [...password].some((c) => /\p{Nd}/u.test(c));
    if (!hasLetter || !hasDigit) {
      throw new ApiError(400, "New password must contain a letter and a digit");
    }
  }
}

/**
 * Change the logged-in user's own password. The current password
 * must be correct and the new one must differ. The stored refresh
 * token is cleared, so every other session must log in again; the
 * current access token keeps working until its short expiry.
 */
export async function changePassword(
  user: User,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    throw new ApiError(400, "Current password is not correct");
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, "New password must be different from the current password");
  }
  validateNewPassword(newPassword);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(newPassword),
      refreshTokenHash: null,
    },
  });
}

// ---- Hostel Munshi owner signup ----
// A new owner creates an account and becomes admin of THEIR OWN new
// hostel only, with a 14-day trial. Residents can never self-signup;
// they join by invite. Existing hostels are untouched.

export const signupRequestSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your name").max(200),
  phone: phoneSchema,
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  email: emailSchema,
  hostel_name: z.string().trim().min(2, "Enter your hostel name").max(200),
});

function slugify(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "hostel";
}

export async function signupOwner(
  input: z.infer<typeof signupRequestSchema>,
): Promise<TokenResponse & { hostel_slug: string }> {
  validateNewPassword(input.password);
  const existing = await prisma.user.findUnique({ where: { phone: input.phone } });
  if (existing) {
    throw new ApiError(400, "This phone number already has an account, please login", {
      errors: [{ field: "phone", message: "This phone number already has an account, please login" }],
    });
  }
  const emailTaken = await prisma.user.findUnique({ where: { email: input.email } });
  if (emailTaken) {
    throw new ApiError(400, "This email already has an account, please login", {
      errors: [{ field: "email", message: "This email already has an account, please login" }],
    });
  }
  const passwordHash = await hashPassword(input.password);

  // Unique-ify slug and display name (both are unique in schema).
  let slug = slugify(input.hostel_name);
  let name = input.hostel_name;
  for (let n = 2; ; n++) {
    const clash = await prisma.hostel.findFirst({
      where: { OR: [{ slug }, { name }] },
      select: { id: true },
    });
    if (!clash) break;
    slug = `${slugify(input.hostel_name)}-${n}`;
    name = `${input.hostel_name} (${n})`;
  }

  const trialEndsAt = new Date(Date.now() + 14 * 86400000);
  const user = await prisma.$transaction(async (tx) => {
    const hostel = await tx.hostel.create({
      data: { name, slug, contactPhone: input.phone, whatsappNumber: input.phone },
    });
    await tx.subscription.create({
      data: {
        hostelId: hostel.id, plan: "growth", status: "trial",
        trialEndsAt, seatLimit: 120,
      },
    });
    return tx.user.create({
      data: {
        hostelId: hostel.id, role: "admin", fullName: input.full_name,
        phone: input.phone, email: input.email, passwordHash,
      },
    });
  });
  const tokens = await issueTokens(user);
  return { ...tokens, hostel_slug: slug };
}

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const forgotWhatsappSchema = z.object({
  phone: phoneSchema,
});

export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email"),
  new_password: z.string().min(8, "Password must be at least 8 characters"),
});

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 3;

function hashOtp(userId: number, code: string): string {
  const pepper = process.env.JWT_SECRET_KEY ?? "dev-otp-pepper";
  return createHash("sha256").update(`${userId}:${code}:${pepper}`).digest("hex");
}

/**
 * Email OTP password reset. Always succeeds silently from the
 * caller's view: whether the email exists is never revealed, and
 * a code is only created/sent for a real active account. A 60s
 * per-account cooldown stops resend spam; asking again invalidates
 * the previous code.
 */
export async function requestEmailOtp(email: string): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) return;
  const latest = await prisma.otpCode.findFirst({
    where: { userId: user.id, purpose: "password_reset", consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (latest && Date.now() - latest.createdAt.getTime() < OTP_RESEND_COOLDOWN_MS) return;
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  await prisma.$transaction([
    prisma.otpCode.updateMany({
      where: { userId: user.id, purpose: "password_reset", consumedAt: null },
      data: { consumedAt: new Date() },
    }),
    prisma.otpCode.create({
      data: {
        userId: user.id, email, codeHash: hashOtp(user.id, code),
        purpose: "password_reset", expiresAt: new Date(Date.now() + OTP_TTL_MS),
      },
    }),
  ]);
  await sendOtpEmail(email, code);
}

/**
 * Verify the code and set the new password. One generic error for
 * unknown email / wrong / expired / locked code. Max 3 attempts;
 * success consumes the code and revokes refresh sessions.
 */
export async function resetPasswordWithOtp(
  email: string, code: string, newPassword: string,
): Promise<void> {
  validateNewPassword(newPassword);
  const invalid = new ApiError(400, "Code is invalid or expired. Please request a new code.");
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) throw invalid;
  const otp = await prisma.otpCode.findFirst({
    where: {
      userId: user.id, purpose: "password_reset",
      consumedAt: null, expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.attempts >= OTP_MAX_ATTEMPTS) throw invalid;
  const expected = Buffer.from(otp.codeHash);
  const actual = Buffer.from(hashOtp(user.id, code));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await prisma.otpCode.update({
      where: { id: otp.id },
      data: {
        attempts: { increment: 1 },
        ...(otp.attempts + 1 >= OTP_MAX_ATTEMPTS ? { consumedAt: new Date() } : {}),
      },
    });
    throw invalid;
  }
  await prisma.$transaction([
    prisma.otpCode.update({ where: { id: otp.id }, data: { consumedAt: new Date() } }),
    prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(newPassword), refreshTokenHash: null },
    }),
  ]);
}

/**
 * Fallback for accounts without email: record the request and tell
 * the user to WhatsApp support. Never reveals whether phone exists.
 */
export async function requestPasswordReset(phone: string): Promise<void> {
  await prisma.passwordResetRequest.create({ data: { phone } });
}
