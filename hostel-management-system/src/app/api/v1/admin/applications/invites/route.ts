// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok } from "@/server/envelope";
import { listInvites } from "@/server/services/admin/residentService";

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  try {
    const data = await listInvites(currentUser.hostelId);
    return ok(data, "Invites fetched successfully");
  } catch (err) {
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to fetch invites", err);
    return fail(500, "Failed to fetch invites");
  }
});
