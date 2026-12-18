// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, handle, ok } from "@/server/envelope";
import { getVacantSeats } from "@/server/services/public/hostelService";

// GET /api/v1/public/seats — vacant-seat counts per building and
// room type (no login, no names or phones).
export const GET = handle(async () => {
  try {
    const data = await getVacantSeats();
    return ok(data, "Seats fetched successfully");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to fetch seats:", err);
    throw new ApiError(500, "Failed to fetch seats");
  }
});
