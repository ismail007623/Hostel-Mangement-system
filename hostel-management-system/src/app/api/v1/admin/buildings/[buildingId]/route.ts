// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  buildingUpdateSchema,
  deleteBuilding,
  updateBuilding,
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
  if (error instanceof ApiError && error.status === 400) {
    throw new ApiError(400, valueMessage ?? error.message);
  }
  console.error(`${failure}:`, error);
  throw new ApiError(500, failure);
}

export const PUT = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  const payload = await parseBody(req, buildingUpdateSchema);
  try {
    const data = await updateBuilding(
      currentUser.hostelId,
      buildingId,
      payload.name.trim(),
    );
    return ok(data, "Building updated successfully");
  } catch (error) {
    return mapError(error, "Failed to update building", "Building already exists");
  }
});

export const DELETE = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  try {
    const data = await deleteBuilding(currentUser.hostelId, buildingId);
    return ok(data, "Building deleted successfully");
  } catch (error) {
    return mapError(error, "Failed to delete building");
  }
});
