// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as rentService from "@/server/services/resident/rentService";

export const POST = handle(async (req) => {
  const user = await requireAdmin(req);
  const data = await rentService.ensureCycles(user.hostelId);
  return ok(data, "Rent cycles generated successfully");
});
