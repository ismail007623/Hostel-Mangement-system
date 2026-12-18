// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok } from "@/server/envelope";
import { approveRequest } from "@/server/services/resident/editProfileService";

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
  try {
    const data = await approveRequest(
      currentUser.hostelId,
      requestId,
      currentUser.id,
    );
    return ok(data, "Edit request approved successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Edit request not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to approve edit request", err);
    return fail(500, "Failed to approve edit request");
  }
});
