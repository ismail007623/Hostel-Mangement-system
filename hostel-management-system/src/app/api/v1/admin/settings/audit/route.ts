// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as settingsService from "@/server/services/admin/settingsService";

export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const data = await settingsService.listAudit(user.hostelId);
  return ok(data, "Audit log fetched successfully");
});
