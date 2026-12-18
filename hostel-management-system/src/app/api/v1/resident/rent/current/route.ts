// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { prisma } from "@/server/db";
import * as rentService from "@/server/services/resident/rentService";

// The resident's current rent cycle (due date, remaining, status).
export const GET = handle(async (req) => {
  const user = await requireResident(req);
  const resident = await prisma.resident.findFirst({ where: { userId: user.id } });
  if (!resident) throw new ApiError(404, "Resident profile not found");
  const cycle = await rentService.getCurrentCycle(resident.id);
  if (!cycle) throw new ApiError(404, "No rent cycle found");
  return ok(await rentService.serializeCycle(cycle), "Current rent fetched successfully");
});
