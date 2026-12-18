// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as rentService from "@/server/services/resident/rentService";

export const GET = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const residentId = Number(ctx.params.residentId);
  try {
    const data = await rentService.getResidentLedger(user.hostelId, residentId);
    return ok(data, "Resident ledger fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Resident not found");
    }
    throw err;
  }
});
