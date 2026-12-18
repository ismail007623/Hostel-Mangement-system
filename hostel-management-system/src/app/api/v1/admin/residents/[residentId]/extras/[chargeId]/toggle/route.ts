// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z, ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { toggleExtra } from "@/server/services/admin/extraChargeService";

const toggleRequestSchema = z.object({ is_active: z.boolean() });

function parseId(value: string, field: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field, message: "Input should be a valid integer" }],
    });
  }
  return Number(value);
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId, "resident_id");
  const chargeId = parseId(ctx.params.chargeId, "charge_id");
  const payload = await parseBody(req, toggleRequestSchema);
  try {
    const data = await toggleExtra(
      currentUser.hostelId,
      residentId,
      chargeId,
      payload.is_active,
    );
    return ok(data, "Extra charge updated successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Extra charge not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to toggle extra charge", err);
    return fail(500, "Failed to toggle extra charge");
  }
});
