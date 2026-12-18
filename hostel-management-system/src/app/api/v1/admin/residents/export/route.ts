// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { requireAdmin } from "@/server/auth";
import { ApiError, fail, handle } from "@/server/envelope";
import { exportResidentsCsv } from "@/server/services/admin/residentService";

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const search = new URL(req.url).searchParams.get("search");
  try {
    const csvText = await exportResidentsCsv(currentUser.hostelId, search);
    return new NextResponse(csvText, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": "attachment; filename=taqwa-residents.csv",
      },
    });
  } catch (err) {
    if (err instanceof ApiError) throw err;
    console.error("Failed to export residents", err);
    return fail(500, "Failed to export residents");
  }
});
