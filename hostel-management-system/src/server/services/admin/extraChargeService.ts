import type { Prisma, PrismaClient, Resident, ResidentExtraCharge } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/server/db";
import { parseDate, toISODate, today } from "@/server/dates";
import { ApiError } from "@/server/envelope";

// Resident extra-charge logic, ported from
// app/services/admin/extra_charge_service.py.
//
// RULE: monthly total = base monthly_rent + sum of ACTIVE extras.
// A change applies from the NEXT rent cycle only — an already-created
// cycle keeps its total_amount.

export const PRESET_NAMES = ["AC", "Cooler", "Geyser"] as const;

type DbClient = PrismaClient | Prisma.TransactionClient;

const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
  .refine((value) => {
    const date = parseDate(value.slice(0, 10));
    return !Number.isNaN(date.getTime()) && toISODate(date) === value.slice(0, 10);
  })
  .transform((value) => parseDate(value.slice(0, 10)));

export const extraChargeInputSchema = z.object({
  name: z.string().min(1).max(100),
  monthly_amount: z.number().int().gt(0),
  start_date: dateInput.nullish(),
});

export const extraChargeCreateSchema = extraChargeInputSchema;

export const extraChargeUpdateSchema = z.object({
  name: z.string().min(1).max(100).nullish(),
  monthly_amount: z.number().int().gt(0).nullish(),
  start_date: dateInput.nullish(),
  end_date: dateInput.nullish(),
});

export type ExtraChargeInput = {
  name: string;
  monthly_amount: number;
  start_date?: Date | string | null;
};

export type ExtraChargeCreate = ExtraChargeInput;

export type ExtraChargeUpdate = {
  name?: string | null;
  monthly_amount?: number | null;
  start_date?: Date | string | null;
  end_date?: Date | string | null;
};

function normalizeDate(value: Date | string | null | undefined): Date | null | undefined {
  if (value === undefined || value === null) return value;
  return typeof value === "string" ? parseDate(value.slice(0, 10)) : value;
}

export function serialize(charge: ResidentExtraCharge) {
  return {
    id: charge.id,
    resident_id: charge.residentId,
    name: charge.name,
    monthly_amount: charge.monthlyAmount,
    is_active: charge.isActive,
    start_date: charge.startDate ? toISODate(charge.startDate) : null,
    end_date: charge.endDate ? toISODate(charge.endDate) : null,
  };
}

async function residentInHostel(
  db: DbClient,
  hostelId: number,
  residentId: number,
): Promise<Resident | null> {
  return db.resident.findFirst({ where: { id: residentId, hostelId } });
}

export async function listExtras(hostelId: number, residentId: number) {
  const resident = await residentInHostel(prisma, hostelId, residentId);
  if (!resident) throw new ApiError(404, "Resident not found");
  const rows = await prisma.residentExtraCharge.findMany({
    where: { residentId },
    orderBy: { id: "asc" },
  });
  return rows.map(serialize);
}

export async function activeExtras(
  residentId: number,
  db: DbClient = prisma,
): Promise<ResidentExtraCharge[]> {
  return db.residentExtraCharge.findMany({
    where: { residentId, isActive: true },
  });
}

export async function activeExtrasTotal(
  residentId: number,
  db: DbClient = prisma,
): Promise<number> {
  const rows = await activeExtras(residentId, db);
  return rows.reduce((sum, row) => sum + row.monthlyAmount, 0);
}

export async function monthlyTotal(resident: Resident): Promise<number> {
  return resident.monthlyRent + (await activeExtrasTotal(resident.id));
}

export async function createExtrasForResident(
  residentId: number,
  extras: ExtraChargeInput[] | null | undefined,
  db: DbClient = prisma,
) {
  const out: ReturnType<typeof serialize>[] = [];
  for (const item of extras ?? []) {
    if (!item.name.trim() || item.monthly_amount <= 0) continue;
    const charge = await db.residentExtraCharge.create({
      data: {
        residentId,
        name: item.name.trim(),
        monthlyAmount: item.monthly_amount,
        isActive: true,
        startDate: normalizeDate(item.start_date) ?? today(),
        endDate: null,
      },
    });
    out.push(serialize(charge));
  }
  return out;
}

export async function addExtra(
  hostelId: number,
  residentId: number,
  payload: ExtraChargeCreate,
) {
  const resident = await residentInHostel(prisma, hostelId, residentId);
  if (!resident) throw new ApiError(404, "Resident not found");
  const charge = await prisma.residentExtraCharge.create({
    data: {
      residentId,
      name: payload.name.trim(),
      monthlyAmount: payload.monthly_amount,
      isActive: true,
      startDate: normalizeDate(payload.start_date) ?? today(),
      endDate: null,
    },
  });
  return serialize(charge);
}

async function getCharge(
  hostelId: number,
  residentId: number,
  chargeId: number,
): Promise<ResidentExtraCharge | null> {
  const resident = await residentInHostel(prisma, hostelId, residentId);
  if (!resident) return null;
  return prisma.residentExtraCharge.findFirst({
    where: { id: chargeId, residentId },
  });
}

export async function updateExtra(
  hostelId: number,
  residentId: number,
  chargeId: number,
  payload: ExtraChargeUpdate,
) {
  const charge = await getCharge(hostelId, residentId, chargeId);
  if (!charge) throw new ApiError(404, "Extra charge not found");

  const data: Prisma.ResidentExtraChargeUpdateInput = {};
  if (payload.name !== undefined && payload.name !== null) data.name = payload.name.trim();
  if (payload.monthly_amount !== undefined && payload.monthly_amount !== null) {
    data.monthlyAmount = payload.monthly_amount;
  }
  if (payload.start_date !== undefined && payload.start_date !== null) {
    data.startDate = normalizeDate(payload.start_date);
  }
  if (payload.end_date !== undefined && payload.end_date !== null) {
    data.endDate = normalizeDate(payload.end_date);
  }

  const updated = await prisma.residentExtraCharge.update({
    where: { id: charge.id },
    data,
  });
  return serialize(updated);
}

export async function toggleExtra(
  hostelId: number,
  residentId: number,
  chargeId: number,
  isActive: boolean,
) {
  const charge = await getCharge(hostelId, residentId, chargeId);
  if (!charge) throw new ApiError(404, "Extra charge not found");
  const updated = await prisma.residentExtraCharge.update({
    where: { id: charge.id },
    data: {
      isActive,
      endDate: isActive ? null : today(),
    },
  });
  return serialize(updated);
}

export async function removeExtra(
  hostelId: number,
  residentId: number,
  chargeId: number,
) {
  const charge = await getCharge(hostelId, residentId, chargeId);
  if (!charge) throw new ApiError(404, "Extra charge not found");
  await prisma.residentExtraCharge.delete({ where: { id: charge.id } });
  return { id: chargeId, removed: true };
}
