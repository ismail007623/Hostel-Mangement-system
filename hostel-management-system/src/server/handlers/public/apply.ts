
import { prisma } from "@/server/db";
import { clientIp, rateLimit } from "@/server/rateLimit";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  createApplication,
  onboardingRequestSchema,
} from "@/server/services/public/hostelService";

// POST /api/v1/public/apply — submit an onboarding application
// (no login). Creates a PENDING application; login is only after
// approval. Invite-link submissions pass ?token=...
export const POST = handle(async (req) => {
  rateLimit(`apply:${clientIp(req)}`, 10, 60 * 60 * 1000);
  const payload = await parseBody(req, onboardingRequestSchema);
  try {
    const hostel = await prisma.hostel.findFirst({ orderBy: { id: "asc" } });
    if (!hostel) {
      throw new ApiError(404, "Hostel not found");
    }
    const token = new URL(req.url).searchParams.get("token");
    const data = await createApplication(hostel.id, payload, token);
    return ok(data, "Application submitted successfully", 201);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to submit application:", err);
    throw new ApiError(500, "Failed to submit application");
  }
});
