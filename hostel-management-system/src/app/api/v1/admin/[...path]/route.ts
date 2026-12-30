export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { dispatcherExports } from "@/server/dispatch";
import { adminRoutes } from "@/server/handlers/admin";
import { decodeToken } from "@/server/auth";
import { fail } from "@/server/envelope";
import { isHostelLocked } from "@/server/services/subscriptionService";

// Expired trial/plan => read-only: write methods blocked except
// billing (so the owner can pay). Hostels without a subscription
// row (Taqwa) are never locked. Auth itself is checked in handlers.
async function subscriptionGuard(
  req: Request,
  segments: string[],
): Promise<NextResponse | null> {
  if (req.method === "GET" || segments[0] === "billing") return null;
  const header = req.headers.get("authorization") ?? "";
  const token = header.split(" ")[1];
  if (!token) return null; // handler will return 401
  try {
    const payload = await decodeToken(token);
    if (payload.hostel_id && (await isHostelLocked(payload.hostel_id))) {
      return fail(402, "Your trial/plan has ended. Please pay from Billing to continue");
    }
  } catch {
    return null; // handler will return 401
  }
  return null;
}

export const { GET, POST, PUT, PATCH, DELETE } = dispatcherExports(
  adminRoutes,
  subscriptionGuard,
);
