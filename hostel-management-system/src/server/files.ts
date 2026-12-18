import { createHmac, timingSafeEqual } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";

// File helpers for rent-screenshot uploads, ported from
// app/utils/file_utils.py and the signed-proof-URL logic in
// app/services/admin/payment_service.py.
//
// Payment proofs are NOT public static files: a proof is only
// reachable through a short-lived signed URL (HMAC over file name +
// expiry, keyed by the JWT secret), issued by the payment APIs to
// the admin or to the resident who owns the payment.
//
// Storage backend: when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// are set (Vercel deployment — serverless disk is temporary), files
// go to Supabase Storage bucket SUPABASE_STORAGE_BUCKET (default
// "uploads"). Otherwise they are saved on local disk under
// UPLOAD_DIR (laptop development). The stored path format and the
// signed-URL flow are identical either way.

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? "uploads";
export const PROOF_URL_TTL_SECONDS = 15 * 60;

const ALLOWED_IMAGE_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

export function isAllowedImage(filename: string): boolean {
  return ALLOWED_IMAGE_EXTENSIONS.has(path.extname(filename ?? "").toLowerCase());
}

export function safeFilename(filename: string): string {
  return path.basename(filename ?? "").replace(/ /g, "_");
}

function supabaseStorage(): { url: string; key: string; bucket: string } | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return {
    url: url.replace(/\/$/, ""),
    key,
    bucket: process.env.SUPABASE_STORAGE_BUCKET ?? "uploads",
  };
}

function contentTypeFor(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

/** Save an uploaded file, return its stored path. */
export async function saveUpload(
  folder: string,
  filename: string,
  data: Buffer,
): Promise<string> {
  const safe = safeFilename(filename);
  const storage = supabaseStorage();
  if (storage) {
    const objectPath = `${folder}/${safe}`;
    const res = await fetch(
      `${storage.url}/storage/v1/object/${storage.bucket}/${objectPath}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${storage.key}`,
          apikey: storage.key,
          "Content-Type": contentTypeFor(safe),
          "x-upsert": "true",
        },
        body: new Uint8Array(data),
      },
    );
    if (!res.ok) {
      throw new Error(`Storage upload failed (${res.status})`);
    }
    return `${UPLOAD_DIR}/${folder}/${safe}`;
  }
  const dir = path.join(process.cwd(), UPLOAD_DIR, folder);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, safe), data);
  return `${UPLOAD_DIR}/${folder}/${safe}`;
}

/** Read a stored upload, or null when it does not exist. */
export async function readUpload(
  folder: string,
  filename: string,
): Promise<Buffer | null> {
  const safe = safeFilename(filename);
  const storage = supabaseStorage();
  if (storage) {
    const res = await fetch(
      `${storage.url}/storage/v1/object/${storage.bucket}/${folder}/${safe}`,
      {
        headers: {
          Authorization: `Bearer ${storage.key}`,
          apikey: storage.key,
        },
      },
    );
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  }
  try {
    return await readFile(path.join(process.cwd(), UPLOAD_DIR, folder, safe));
  } catch {
    return null;
  }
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
