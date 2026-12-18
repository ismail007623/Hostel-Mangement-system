// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok } from "@/server/envelope";
import { listRequests } from "@/server/services/resident/editProfileService";

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const status = new URL(req.url).searchParams.get("status");
  try {
    const data = await listRequests(currentUser.hostelId, status);
    return ok(data, "Edit requests fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      return fail(400, "Invalid status filter");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to fetch edit requests", err);
    return fail(500, "Failed to fetch edit requests");
  }
});
