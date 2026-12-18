// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  createPortion,
  listPortions,
  portionCreateSchema,
} from "@/server/services/admin/buildingService";

function pathInt(value: string): number {
  if (!/^\d+$/.test(value)) throw new ApiError(404, "Not Found");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ApiError(404, "Not Found");
  return parsed;
}

function mapError(
  error: unknown,
  failure: string,
  valueMessage?: string,
): never {
  if (error instanceof ZodError) throw error;
  if (error instanceof ApiError && error.status === 404) {
    throw new ApiError(404, "Building not found");
  }
  if (error instanceof ApiError && error.status === 400 && valueMessage) {
    throw new ApiError(400, valueMessage);
  }
  console.error(`${failure}:`, error);
  throw new ApiError(500, failure);
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  const payload = await parseBody(req, portionCreateSchema);
  try {
    const data = await createPortion(currentUser.hostelId, buildingId, payload);
    return ok(data, "Portion created successfully", 201);
  } catch (error) {
    return mapError(error, "Failed to create portion", "Portion already exists");
  }
});

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  try {
    const data = await listPortions(currentUser.hostelId, buildingId);
    return ok(data, "Portions fetched successfully");
  } catch (error) {
    return mapError(error, "Failed to fetch portions");
  }
});
