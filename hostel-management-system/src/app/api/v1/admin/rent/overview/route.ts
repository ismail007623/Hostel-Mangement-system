// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as rentService from "@/server/services/resident/rentService";

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const url = new URL(req.url);
  const [start, end] = rentService.parsePeriod(
    url.searchParams.get("from"),
    url.searchParams.get("to"),
  );
  const data = await rentService.getRentOverview(user.hostelId, start, end);
  return ok(data, "Rent overview fetched successfully");
});
