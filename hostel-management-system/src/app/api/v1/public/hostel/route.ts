// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ApiError, handle, ok } from "@/server/envelope";
import { getHostel } from "@/server/services/public/hostelService";

// GET /api/v1/public/hostel — public hostel info (no login, no
// private data).
export const GET = handle(async () => {
  try {
    const data = await getHostel();
    return ok(data, "Hostel fetched successfully");
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to fetch hostel:", err);
    throw new ApiError(500, "Failed to fetch hostel");
  }
});
