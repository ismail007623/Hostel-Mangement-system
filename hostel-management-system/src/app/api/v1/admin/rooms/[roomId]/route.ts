// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  deleteRoom,
  getRoomDetail,
  roomUpdateSchema,
  updateRoom,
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
  lookupMessage: string,
): never {
  if (error instanceof ZodError) throw error;
  if (error instanceof ApiError && error.status === 404) {
    throw new ApiError(404, lookupMessage);
  }
  if (error instanceof ApiError && error.status === 400) {
    throw new ApiError(400, error.message);
  }
  console.error(`${failure}:`, error);
  throw new ApiError(500, failure);
}

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const roomId = pathInt(ctx.params.roomId);
  try {
    const data = await getRoomDetail(currentUser.hostelId, roomId);
    return ok(data, "Room fetched successfully");
  } catch (error) {
    return mapError(error, "Failed to fetch room", "Room not found");
  }
});

export const PUT = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const roomId = pathInt(ctx.params.roomId);
  const payload = await parseBody(req, roomUpdateSchema);
  try {
    const data = await updateRoom(currentUser.hostelId, roomId, payload);
    return ok(data, "Room updated successfully");
  } catch (error) {
    return mapError(error, "Failed to update room", "Room or portion not found");
  }
});

export const DELETE = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const roomId = pathInt(ctx.params.roomId);
  try {
    const data = await deleteRoom(currentUser.hostelId, roomId);
    return ok(data, "Room deleted successfully");
  } catch (error) {
    return mapError(error, "Failed to delete room", "Room not found");
  }
});
