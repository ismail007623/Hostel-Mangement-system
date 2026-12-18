// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok } from "@/server/envelope";
import { listApplications } from "@/server/services/admin/residentService";

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  try {
    const data = await listApplications(currentUser.hostelId);
    return ok(data, "Applications fetched successfully");
  } catch (err) {
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to fetch applications", err);
    return fail(500, "Failed to fetch applications");
  }
});
