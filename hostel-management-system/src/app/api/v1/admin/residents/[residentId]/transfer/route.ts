// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  residentTransferSchema,
  transferResident,
} from "@/server/services/admin/residentService";

function parseId(value: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field: "resident_id", message: "Input should be a valid integer" }],
    });
  }
  return Number(value);
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId);
  const payload = await parseBody(req, residentTransferSchema);
  try {
    const data = await transferResident(
      currentUser.hostelId,
      residentId,
      payload.seat_id,
      currentUser.id,
    );
    return ok(data, "Resident transferred successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Resident not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to transfer resident", err);
    return fail(500, "Failed to transfer resident");
  }
});
