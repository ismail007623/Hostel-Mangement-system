// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import * as settingsService from "@/server/services/admin/settingsService";

// Active payment methods with the account details and instructions
// the resident needs to pay (set in Settings).
export const GET = handle(async (req) => {
  const user = await requireResident(req);
  const data = await settingsService.listActivePaymentMethods(user.hostelId);
  return ok(data, "Payment methods fetched successfully");
});
