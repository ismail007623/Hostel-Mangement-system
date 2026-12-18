// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { requireUser } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/envelope";

// GET /api/v1/auth/me — the logged-in user's info
// (role decided by the backend).
export const GET = handle(async (req) => {
  try {
    const currentUser = await requireUser(req);
    return ok(
      {
        user_id: currentUser.id,
        hostel_id: currentUser.hostelId,
        role: currentUser.role,
        full_name: currentUser.fullName,
        phone: currentUser.phone,
      },
      "User fetched successfully",
    );
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to fetch user:", err);
    throw new ApiError(500, "Failed to fetch user");
  }
});
