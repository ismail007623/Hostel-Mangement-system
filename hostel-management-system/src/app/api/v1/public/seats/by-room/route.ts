// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, handle, ok } from "@/server/envelope";
import { getVacantSeatsByRoom } from "@/server/services/public/hostelService";

// GET /api/v1/public/seats/by-room — vacant-seat counts per room
// (Phase 3 landing seat map).
export const GET = handle(async () => {
  try {
    const data = await getVacantSeatsByRoom();
    return ok(data, "Seats fetched successfully");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to fetch seats by room:", err);
    throw new ApiError(500, "Failed to fetch seats");
  }
});
