// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  extraChargeUpdateSchema,
  removeExtra,
  updateExtra,
} from "@/server/services/admin/extraChargeService";

function parseId(value: string, field: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field, message: "Input should be a valid integer" }],
    });
  }
  return Number(value);
}

async function route(
  failureMessage: string,
  fn: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Extra charge not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error(failureMessage, err);
    return fail(500, failureMessage);
  }
}

export const PUT = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId, "resident_id");
  const chargeId = parseId(ctx.params.chargeId, "charge_id");
  const payload = await parseBody(req, extraChargeUpdateSchema);
  return route("Failed to update extra charge", async () => {
    const data = await updateExtra(
      currentUser.hostelId,
      residentId,
      chargeId,
      payload,
    );
    return ok(data, "Extra charge updated successfully");
  });
});

export const DELETE = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId, "resident_id");
  const chargeId = parseId(ctx.params.chargeId, "charge_id");
  return route("Failed to remove extra charge", async () => {
    const data = await removeExtra(currentUser.hostelId, residentId, chargeId);
    return ok(data, "Extra charge removed successfully");
  });
});
