// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { prisma } from "@/server/db";
import * as rentService from "@/server/services/resident/rentService";

// The resident's own full rent ledger (backend totals).
export const GET = handle(async (req) => {
  const user = await requireResident(req);
  const resident = await prisma.resident.findFirst({ where: { userId: user.id } });
  if (!resident) throw new ApiError(404, "Resident profile not found");
  await rentService.ensureCyclesForResident(resident);
  try {
    const data = await rentService.getResidentLedger(user.hostelId, resident.id);
    return ok(data, "Rent ledger fetched successfully");
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Resident profile not found");
    }
    throw err;
  }
});
