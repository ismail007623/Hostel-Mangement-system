// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z, ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { rejectApplication } from "@/server/services/admin/residentService";

const rejectRequestSchema = z.object({
  reason: z.string().max(500).nullish(),
});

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

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const applicationId = parseId(ctx.params.applicationId);
  const payload = await parseBody(req, rejectRequestSchema);
  try {
    const data = await rejectApplication(
      currentUser.hostelId,
      applicationId,
      payload.reason,
    );
    return ok(data, "Application rejected successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Application not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to reject application", err);
    return fail(500, "Failed to reject application");
  }
});
