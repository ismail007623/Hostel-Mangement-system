import { ApiError } from "./envelope";

// In-memory rate limiter for login / signup / public endpoints.
// NOTE: state resets per serverless instance and is not shared
// across instances — good enough for the POC to stop casual
// brute-force. Move to Upstash Redis when paying hostels arrive.

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip") ?? "unknown";
}

/**
 * Count one attempt for `key`; throw 429 (generic message) when
 * `limit` attempts inside `windowMs` are exceeded.
 */
export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    throw new ApiError(429, "Too many attempts, please try again later");
  }
}

/** Clear a key after a successful login so typos don't lock users out. */
export function clearRateLimit(key: string): void {
  buckets.delete(key);
}
