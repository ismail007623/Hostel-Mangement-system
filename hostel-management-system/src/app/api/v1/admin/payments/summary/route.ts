// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import { parseDate, today } from "@/server/dates";
import * as paymentService from "@/server/services/admin/paymentService";

// Period totals for the Payments KPI cards (by payment date).
// Defaults to the current calendar month.
export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const url = new URL(req.url);
  const t = today();
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");
  const parse = (value: string): Date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      // FastAPI date query parsing rejects with 422.
      throw new ApiError(422, "Invalid data, please check fields", { errors: [] });
    }
    return parseDate(value);
  };
  const dateFrom = fromParam
    ? parse(fromParam)
    : new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), 1));
  const dateTo = toParam
    ? parse(toParam)
    : new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0));
  if (dateFrom > dateTo) {
    throw new ApiError(400, "From date must not be after To date");
  }
  const data = await paymentService.getPaymentsSummary(user.hostelId, dateFrom, dateTo);
  return ok(data, "Payments summary fetched successfully");
});
