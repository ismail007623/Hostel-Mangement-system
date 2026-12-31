import { z } from "zod";

export const EMAIL_MESSAGE = "Enter a valid email address, e.g. you@example.com";
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(value: string): string | null {
  const email = value.trim().toLowerCase();
  return EMAIL_PATTERN.test(email) ? email : null;
}

export const emailSchema = z
  .string()
  .transform((v) => v.trim().toLowerCase())
  .refine((v) => EMAIL_PATTERN.test(v), EMAIL_MESSAGE);
