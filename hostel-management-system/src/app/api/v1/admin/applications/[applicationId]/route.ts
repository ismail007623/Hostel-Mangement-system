// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok } from "@/server/envelope";
import { getApplication } from "@/server/services/admin/residentService";

function parseId(value: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [
        { field: "application_id", message: "Input should be a valid integer" },
      ],
    });
  }
  return Number(value);
}

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const applicationId = parseId(ctx.params.applicationId);
  try {
    const data = await getApplication(currentUser.hostelId, applicationId);
    return ok(data, "Application fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Application not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to fetch application", err);
    return fail(500, "Failed to fetch application");
  }
});
