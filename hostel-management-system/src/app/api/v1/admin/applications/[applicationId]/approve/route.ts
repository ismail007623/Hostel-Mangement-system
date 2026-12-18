// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { z, ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { parseDate, toISODate } from "@/server/dates";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import { extraChargeInputSchema } from "@/server/services/admin/extraChargeService";
import { approveApplication } from "@/server/services/admin/residentService";

const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
  .refine((value) => {
    const date = parseDate(value.slice(0, 10));
    return !Number.isNaN(date.getTime()) && toISODate(date) === value.slice(0, 10);
  })
  .transform((value) => parseDate(value.slice(0, 10)));

const approveRequestSchema = z.object({
  seat_id: z.number().int(),
  extras: z.array(extraChargeInputSchema).default([]),
  monthly_rent: z.number().int().gt(0).nullish(),
  security_paid: z.number().int().min(0).nullish(),
  start_date: dateInput.nullish(),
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
  const payload = await parseBody(req, approveRequestSchema);
  try {
    const data = await approveApplication(
      currentUser.hostelId,
      applicationId,
      payload.seat_id,
      payload.extras,
      {
        monthly_rent: payload.monthly_rent,
        security_paid: payload.security_paid,
        start_date: payload.start_date,
      },
    );
    return ok(data, "Application approved successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Application not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to approve application", err);
    return fail(500, "Failed to approve application");
  }
});
