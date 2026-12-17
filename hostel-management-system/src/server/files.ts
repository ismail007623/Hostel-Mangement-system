import { createHmac, timingSafeEqual } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

// File helpers for rent-screenshot uploads, ported from
// app/utils/file_utils.py and the signed-proof-URL logic in
// app/services/admin/payment_service.py.
//
// Payment proofs are NOT public static files: a proof is only
// reachable through a short-lived signed URL (HMAC over file name +
// expiry, keyed by the JWT secret), issued by the payment APIs to
// the admin or to the resident who owns the payment.

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "uploads";
export const PROOF_URL_TTL_SECONDS = 15 * 60;

const ALLOWED_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export function isAllowedImage(filename: string): boolean {
  return ALLOWED_IMAGE_EXTENSIONS.has(path.extname(filename ?? "").toLowerCase());
}

export function safeFilename(filename: string): string {
  return path.basename(filename ?? "").replace(/ /g, "_");
}

/** Save an uploaded file under UPLOAD_DIR/<folder>/, return its path. */
export async function saveUpload(
  folder: string,
  filename: string,
  data: Buffer,
): Promise<string> {
  const dir = path.join(process.cwd(), UPLOAD_DIR, folder);
  await mkdir(dir, { recursive: true });
  const safe = safeFilename(filename);
  const fullPath = path.join(dir, safe);
  await writeFile(fullPath, data);
  return `${UPLOAD_DIR}/${folder}/${safe}`;
}

function proofSignature(filename: string, expires: number): string {
  const key = process.env.JWT_SECRET_KEY ?? "dev-only-change-me-before-deploy";
  return createHmac("sha256", key).update(`${filename}:${expires}`).digest("hex");
}

/** A short-lived signed URL for a payment proof, or null. */
export function signedProofUrl(screenshotPath: string | null): string | null {
  if (!screenshotPath) return null;
  const filename = path.basename(screenshotPath);
  if (!filename) return null;
  const expires = Math.floor(Date.now() / 1000) + PROOF_URL_TTL_SECONDS;
  const sig = proofSignature(filename, expires);
  return `/uploads/payments/${encodeURIComponent(filename)}?sig=${sig}&exp=${expires}`;
}

/** Check a signed proof URL: signature matches and not expired. */
export function verifyProofSignature(
  filename: string,
  sig: string,
  expires: number,
): boolean {
  if (!sig || expires < Math.floor(Date.now() / 1000)) return false;
  const expected = proofSignature(filename, expires);
  const a = Buffer.from(expected);
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}
