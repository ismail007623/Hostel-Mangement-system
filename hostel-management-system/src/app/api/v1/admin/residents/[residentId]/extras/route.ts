// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  addExtra,
  extraChargeCreateSchema,
  listExtras,
} from "@/server/services/admin/extraChargeService";

function parseId(value: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field: "resident_id", message: "Input should be a valid integer" }],
    });
  }
  return Number(value);
}

async function route(
  failureMessage: string,
  fn: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return fail(404, "Resident not found");
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error(failureMessage, err);
    return fail(500, failureMessage);
  }
}

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId);
  return route("Failed to fetch extra charges", async () => {
    const data = await listExtras(currentUser.hostelId, residentId);
    return ok(data, "Extra charges fetched successfully");
  });
});

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId);
  const payload = await parseBody(req, extraChargeCreateSchema);
  return route("Failed to add extra charge", async () => {
    const data = await addExtra(currentUser.hostelId, residentId, payload);
    return ok(data, "Extra charge added successfully", 201);
  });
});
