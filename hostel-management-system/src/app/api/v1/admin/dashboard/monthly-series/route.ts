// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok } from "@/server/envelope";
import { getMonthlySeries } from "@/server/services/admin/dashboardService";

function queryInt(
  req: Request,
  name: string,
  defaultValue: number,
  min: number,
  max: number,
): number {
  const raw = new URL(req.url).searchParams.get(name);
  if (raw === null) return defaultValue;
  if (!/^[+-]?\d+$/.test(raw)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field: `query.${name}`, message: "Input should be a valid integer" }],
    });
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [
        {
          field: `query.${name}`,
          message:
            value < min
              ? `Input should be greater than or equal to ${min}`
              : `Input should be less than or equal to ${max}`,
        },
      ],
    });
  }
  return value;
}

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const months = queryInt(req, "months", 6, 1, 24);
  try {
    const data = await getMonthlySeries(currentUser.hostelId, months);
    return ok(data, "Monthly series fetched successfully");
  } catch (error) {
    console.error("Failed to fetch monthly series:", error);
    throw new ApiError(500, "Failed to fetch monthly series");
  }
});
