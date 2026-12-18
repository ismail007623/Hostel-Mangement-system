// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  deleteResident,
  getResident,
  residentUpdateSchema,
  updateResident,
} from "@/server/services/admin/residentService";

function parseId(value: string, field: string): number {
  if (!/^-?\d+$/.test(value)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field, message: "Input should be a valid integer" }],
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
  const residentId = parseId(ctx.params.residentId, "resident_id");
  return route("Failed to fetch resident", async () => {
    const data = await getResident(currentUser.hostelId, residentId);
    return ok(data, "Resident fetched successfully");
  });
});

export const PUT = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId, "resident_id");
  const payload = await parseBody(req, residentUpdateSchema);
  return route("Failed to update resident", async () => {
    const data = await updateResident(
      currentUser.hostelId,
      residentId,
      payload,
      currentUser.id,
    );
    return ok(data, "Resident updated successfully");
  });
});

export const DELETE = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const residentId = parseId(ctx.params.residentId, "resident_id");
  return route("Failed to delete resident", async () => {
    const data = await deleteResident(currentUser.hostelId, residentId);
    return ok(data, "Resident checked out successfully");
  });
});
