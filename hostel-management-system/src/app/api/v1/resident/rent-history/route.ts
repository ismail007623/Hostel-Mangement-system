// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { handle, ok, ApiError } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { prisma } from "@/server/db";
import * as rentService from "@/server/services/resident/rentService";
import * as paymentService from "@/server/services/admin/paymentService";

// Resident rent history. The resident id is always taken from the
// JWT. Ported from app/api/v1/resident/rent.py.
export const GET = handle(async (req) => {
  const user = await requireResident(req);
  const resident = await prisma.resident.findFirst({ where: { userId: user.id } });
  if (!resident) throw new ApiError(404, "Resident profile not found");
  const cycles = await rentService.listCyclesForResident(resident.id);
  const payments = await paymentService.listPaymentsForResident(resident.id);
  return ok({ cycles, payments }, "Rent history fetched successfully");
});
