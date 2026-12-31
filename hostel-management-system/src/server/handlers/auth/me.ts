
import { requireUser } from "@/server/auth";
import { prisma } from "@/server/db";
import { ApiError, handle, ok } from "@/server/envelope";

// GET /api/v1/auth/me — the logged-in user's info
// (role decided by the backend).
export const GET = handle(async (req) => {
  try {
    const currentUser = await requireUser(req);
    const hostel = await prisma.hostel.findUnique({
      where: { id: currentUser.hostelId },
      select: { name: true },
    });
    return ok(
      {
        user_id: currentUser.id,
        hostel_id: currentUser.hostelId,
        role: currentUser.role,
        full_name: currentUser.fullName,
        phone: currentUser.phone,
        email: currentUser.email,
        hostel_name: hostel?.name ?? "",
      },
      "User fetched successfully",
    );
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to fetch user:", err);
    throw new ApiError(500, "Failed to fetch user");
  }
});
