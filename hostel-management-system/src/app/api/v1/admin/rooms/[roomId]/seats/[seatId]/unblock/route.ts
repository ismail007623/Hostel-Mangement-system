// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/envelope";
import { unblockSeat } from "@/server/services/admin/buildingService";

function pathInt(value: string): number {
  if (!/^\d+$/.test(value)) throw new ApiError(404, "Not Found");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ApiError(404, "Not Found");
  return parsed;
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const roomId = pathInt(ctx.params.roomId);
  const seatId = pathInt(ctx.params.seatId);
  try {
    const data = await unblockSeat(currentUser.hostelId, roomId, seatId);
    return ok(data, "Seat unblocked successfully");
  } catch (error) {
    if (error instanceof ZodError) throw error;
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(404, "Room or seat not found");
    }
    if (error instanceof ApiError && error.status === 400) {
      throw new ApiError(400, error.message);
    }
    console.error("Failed to unblock seat:", error);
    throw new ApiError(500, "Failed to unblock seat");
  }
});
