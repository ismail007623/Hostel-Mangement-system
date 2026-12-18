// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle, ok, parseBody } from "@/server/envelope";
import {
  createResidentManual,
  listResidents,
  residentCreateSchema,
} from "@/server/services/admin/residentService";

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().nullish(),
});

async function route(
  failureMessage: string,
  fn: () => Promise<NextResponse>,
): Promise<NextResponse> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error(failureMessage, err);
    return fail(500, failureMessage);
  }
}

export const POST = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const payload = await parseBody(req, residentCreateSchema);
  try {
    const data = await createResidentManual(currentUser.hostelId, payload);
    return ok(data, "Resident created successfully", 201);
  } catch (err) {
    if (err instanceof ApiError && err.status === 400) {
      return fail(
        400,
        "Phone or CNIC already registered, or seat is not vacant",
      );
    }
    if (err instanceof ApiError || err instanceof ZodError) throw err;
    console.error("Failed to create resident", err);
    return fail(500, "Failed to create resident");
  }
});

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const url = new URL(req.url);
  const query = listQuerySchema.parse({
    page: url.searchParams.get("page") ?? undefined,
    page_size: url.searchParams.get("page_size") ?? undefined,
    search: url.searchParams.get("search"),
  });
  return route("Failed to fetch residents", async () => {
    const data = await listResidents(
      currentUser.hostelId,
      query.page,
      query.page_size,
      query.search,
    );
    return ok(data, "Residents fetched successfully");
  });
});
