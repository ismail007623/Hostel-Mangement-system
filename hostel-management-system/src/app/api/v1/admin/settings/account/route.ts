// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, parseBody } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as settingsService from "@/server/services/admin/settingsService";

export const PUT = handle(async (req) => {
  const user = await requireAdmin(req);
  const payload = await parseBody(req, settingsService.accountSchema);
  const data = await settingsService.updateAccount(user, payload);
  return ok(data, "Account updated successfully");
});
