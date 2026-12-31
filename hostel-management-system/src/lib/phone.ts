import { z } from "zod";

// Pakistani mobile numbers: users type +923001234567, 923001234567,
// 03001234567, or with spaces/dashes. Everything is stored and
// compared in one canonical form: 03XXXXXXXXX (11 digits).

export const PHONE_MESSAGE =
  "Enter a valid mobile number, e.g. 03001234567 or +923001234567";

/** Normalize any accepted format to 03XXXXXXXXX, or null if invalid. */
export function normalizePhone(raw: string): string | null {
  const compact = raw.replace(/[\s\-()]/g, "");
  let digits: string;
  if (compact.startsWith("+92")) digits = "0" + compact.slice(3);
  else if (/^92\d{10}$/.test(compact)) digits = "0" + compact.slice(2);
  else digits = compact;
  return /^03\d{9}$/.test(digits) ? digits : null;
}

export function isValidPhone(raw: string): boolean {
  return normalizePhone(raw) !== null;
}

/** Zod schema: accepts +92/92/03 formats, outputs 03XXXXXXXXX. */
export const phoneSchema = z
  .string()
  .transform((v) => normalizePhone(v) ?? v.trim())
  .refine((v) => /^03\d{9}$/.test(v), { message: PHONE_MESSAGE });
