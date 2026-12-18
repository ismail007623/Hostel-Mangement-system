// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/envelope";
import { listRoomResidents } from "@/server/services/admin/buildingService";

function pathInt(value: string): number {
  if (!/^\d+$/.test(value)) throw new ApiError(404, "Not Found");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ApiError(404, "Not Found");
  return parsed;
}

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const roomId = pathInt(ctx.params.roomId);
  try {
    const data = await listRoomResidents(currentUser.hostelId, roomId);
    return ok(data, "Room residents fetched successfully");
  } catch (error) {
    if (error instanceof ZodError) throw error;
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(404, "Room not found");
    }
    console.error("Failed to fetch room residents:", error);
    throw new ApiError(500, "Failed to fetch room residents");
  }
});
