// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  createInvite,
  inviteCreateSchema,
} from "@/server/services/admin/residentService";

export const POST = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const payload = await parseBody(req, inviteCreateSchema);
  try {
    const data = await createInvite(currentUser.hostelId, payload);
    return ok(data, "Invite created successfully", 201);
  } catch (err) {
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to create invite", err);
    return fail(500, "Failed to create invite");
  }
});
