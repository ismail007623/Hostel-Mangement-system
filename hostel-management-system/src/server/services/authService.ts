import { z } from "zod";
import type { User } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { phoneSchema } from "@/lib/phone";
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

export const loginRequestSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(6, "Enter your password").max(100),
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

/** Verify phone + password and issue access + refresh tokens. */
export async function login(phone: string, password: string): Promise<TokenResponse> {
  const user = await prisma.user.findUnique({ where: { phone } });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Invalid phone or password");
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new ApiError(401, "Invalid phone or password");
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
    throw new ApiError(400, "This phone number already has an account, please login");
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
        phone: input.phone, passwordHash,
      },
    });
  });
  const tokens = await issueTokens(user);
  return { ...tokens, hostel_slug: slug };
}

export const forgotPasswordSchema = z.object({
  phone: phoneSchema,
});

/**
 * No email/SMS OTP in the POC: record the request and tell the user
 * to WhatsApp support. Never reveals whether the phone exists.
 */
export async function requestPasswordReset(phone: string): Promise<void> {
  await prisma.passwordResetRequest.create({ data: { phone } });
}
