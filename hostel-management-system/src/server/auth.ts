import { createHash } from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "@prisma/client";
import { prisma } from "./db";
import { ApiError } from "./envelope";

// Authentication, ported 1:1 from the FastAPI backend
// (app/core/security.py + app/api/deps.py):
// - bcrypt password hashes (compatible with the Python hashes)
// - HS256 JWTs: access 60 minutes, refresh 7 days
// - claims: sub = user id, hostel_id, role, type
// - role is read from the database user row, never from the client
// - refresh tokens are stored only as a SHA-256 hash

const JWT_SECRET = process.env.JWT_SECRET_KEY ?? "dev-only-change-me-before-deploy";
if (JWT_SECRET === "dev-only-change-me-before-deploy") {
  console.error("JWT_SECRET_KEY is not configured, using dev-only default");
}
const secretKey = new TextEncoder().encode(JWT_SECRET);

const ACCESS_EXPIRE_MINUTES = Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES ?? 60);
const REFRESH_EXPIRE_DAYS = Number(process.env.REFRESH_TOKEN_EXPIRE_DAYS ?? 7);

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  try {
    return await bcrypt.compare(password, passwordHash);
  } catch {
    return false;
  }
}

export function hashRefreshToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

async function createToken(
  claims: Record<string, unknown>,
  expiresIn: string,
): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime(expiresIn)
    .sign(secretKey);
}

export function createAccessToken(
  userId: number,
  hostelId: number,
  role: string,
): Promise<string> {
  return createToken(
    { sub: String(userId), hostel_id: hostelId, role, type: "access" },
    `${ACCESS_EXPIRE_MINUTES}m`,
  );
}

export function createRefreshToken(userId: number): Promise<string> {
  return createToken({ sub: String(userId), type: "refresh" }, `${REFRESH_EXPIRE_DAYS}d`);
}

export interface TokenPayload {
  sub?: string;
  hostel_id?: number;
  role?: string;
  type?: string;
  exp?: number;
}

export async function decodeToken(token: string): Promise<TokenPayload> {
  try {
    const { payload } = await jwtVerify(token, secretKey, { algorithms: ["HS256"] });
    return payload as TokenPayload;
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "ERR_JWT_EXPIRED") {
      throw new ApiError(401, "Token expired");
    }
    throw new ApiError(401, "Invalid token");
  }
}

function bearerToken(req: Request): string {
  const header = req.headers.get("authorization") ?? "";
  const [scheme, token] = header.split(" ");
  if (!token || scheme.toLowerCase() !== "bearer") {
    throw new ApiError(401, "Authorization header missing");
  }
  return token;
}

/** Return the logged-in user, or throw 401. */
export async function requireUser(req: Request): Promise<User> {
  const payload = await decodeToken(bearerToken(req));
  const userId = Number(payload.sub ?? 0);
  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ApiError(401, "Unauthorized");
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !user.isActive) {
    throw new ApiError(401, "Unauthorized");
  }
  return user;
}

/** Return the user only when their role is admin, else 403. */
export async function requireAdmin(req: Request): Promise<User> {
  const user = await requireUser(req);
  if (user.role !== "admin") {
    throw new ApiError(403, "Admin only");
  }
  return user;
}

/** Return the user only when their role is resident, else 403. */
export async function requireResident(req: Request): Promise<User> {
  const user = await requireUser(req);
  if (user.role !== "resident") {
    throw new ApiError(403, "Resident only");
  }
  return user;
}
