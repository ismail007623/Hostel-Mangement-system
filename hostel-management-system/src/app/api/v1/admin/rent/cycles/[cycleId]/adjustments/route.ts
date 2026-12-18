// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z } from "zod";
import { handle, ok, parseBody, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import { parseDate } from "@/server/dates";
import * as rentService from "@/server/services/resident/rentService";

// One-time discount or extra charge on a rent cycle
// (AdjustmentRequest in app/api/v1/admin/rent.py).
const adjustmentSchema = z.object({
  kind: z.string().regex(/^(discount|charge)$/),
  amount: z.number().int().gt(0),
  reason: z.string().min(3).max(500),
  effective_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullish(),
});

export const POST = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const cycleId = Number(ctx.params.cycleId);
  const payload = await parseBody(req, adjustmentSchema);
  try {
    const data = await rentService.createAdjustment(
      user.hostelId,
      cycleId,
      user.id,
      payload.kind,
      payload.amount,
      payload.reason,
      payload.effective_date ? parseDate(payload.effective_date) : null,
    );
    return ok(data, "Adjustment created successfully", 201);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Rent cycle not found");
    }
    throw err;
  }
});

export const GET = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const cycleId = Number(ctx.params.cycleId);
  try {
    const data = await rentService.listAdjustments(user.hostelId, cycleId);
    return ok(data, "Adjustments fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Rent cycle not found");
    }
    throw err;
  }
});
