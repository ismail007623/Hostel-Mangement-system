// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z, ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { rejectRequest } from "@/server/services/resident/editProfileService";

const rejectEditRequestSchema = z.object({
  reason: z.string().min(1).max(500),
});

function parseId(value: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field: "request_id", message: "Input should be a valid integer" }],
    });
  }
  return Number(value);
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const requestId = parseId(ctx.params.requestId);
  const payload = await parseBody(req, rejectEditRequestSchema);
  try {
    const data = await rejectRequest(
      currentUser.hostelId,
      requestId,
      currentUser.id,
      payload.reason,
    );
    return ok(data, "Edit request rejected successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Edit request not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to reject edit request", err);
    return fail(500, "Failed to reject edit request");
  }
});
