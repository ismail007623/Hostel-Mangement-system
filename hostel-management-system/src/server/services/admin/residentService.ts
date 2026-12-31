import { randomBytes } from "crypto";
import type {
  Application,
  Prisma,
  PrismaClient,
  Resident,
} from "@prisma/client";
import { z } from "zod";
import { hashPassword } from "@/server/auth";
import { prisma } from "@/server/db";
import { nextDueDate, parseDate, toISODate, today } from "@/server/dates";
import { ApiError } from "@/server/envelope";
import { phoneSchema } from "@/lib/phone";
import {
  activeExtrasTotal,
  createExtrasForResident,
  extraChargeInputSchema,
  serialize as serializeExtra,
  type ExtraChargeInput,
} from "./extraChargeService";

// Admin resident logic, ported from
// app/services/admin/resident_service.py: manual add, list, person
// card, transfer/checkout, invites and applications.
//
// Invite links stay usable INVITE_VALID_DAYS after creation; expiry
// is always created_at + this many days (no extra column).

export const INVITE_VALID_DAYS = 7;

/** Residents have no login for now: the DB column still needs a hash,
 * so store a random one nobody knows or ever sees. */
async function internalPasswordHash(): Promise<string> {
  return hashPassword(randomBytes(32).toString("hex"));
}

const PHONE_PATTERN = /^03\d{9}$/;
const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

type DbClient = PrismaClient | Prisma.TransactionClient;

const dateInput = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(?:T.*)?$/)
  .refine((value) => {
    const date = parseDate(value.slice(0, 10));
    return !Number.isNaN(date.getTime()) && toISODate(date) === value.slice(0, 10);
  })
  .transform((value) => parseDate(value.slice(0, 10)));

export const residentCreateSchema = z.object({
  full_name: z.string().min(3).max(200),
  father_name: z.string().min(3).max(200),
  phone: phoneSchema,
  guardian_phone: phoneSchema,
  cnic_number: z.string().regex(CNIC_PATTERN),
  start_date: dateInput,
  monthly_rent: z.number().int().gt(0),
  security_paid: z.number().int().min(0).default(0),
  seat_id: z.number().int(),
  extras: z.array(extraChargeInputSchema).default([]),
});

export const residentUpdateSchema = z.object({
  full_name: z.string().min(3).max(200),
  father_name: z.string().min(3).max(200),
  phone: phoneSchema,
  guardian_phone: phoneSchema,
  cnic_number: z.string().regex(CNIC_PATTERN),
  password: z.string().min(6).max(100).nullish(),
  start_date: dateInput,
  monthly_rent: z.number().int().gt(0),
  security_paid: z.number().int().min(0).default(0),
  seat_id: z.number().int().nullish(),
});

export const residentTransferSchema = z.object({
  seat_id: z.number().int(),
});

export const inviteCreateSchema = z.object({
  phone: phoneSchema,
  full_name: z.string().max(200).nullish(),
});

export const onboardingRequestSchema = z.object({
  full_name: z.string().min(3).max(200),
  father_name: z.string().min(3).max(200),
  phone: phoneSchema,
  guardian_phone: phoneSchema,
  cnic_number: z.string().regex(CNIC_PATTERN),
  start_date: dateInput,
  // Rent/security are decided by the admin at approval, not stated
  // by the applicant; absent values are stored as 0.
  monthly_rent: z.number().int().min(0).default(0),
  security_paid: z.number().int().min(0).default(0),
  preferred_room_type: z.string().max(20).nullish(),
});

export type ResidentCreateInput = {
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number: string;
  start_date: Date | string;
  monthly_rent: number;
  security_paid?: number;
  seat_id: number;
  extras?: ExtraChargeInput[];
};

export type ResidentUpdateInput = {
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number: string;
  password?: string | null;
  start_date: Date | string;
  monthly_rent: number;
  security_paid?: number;
  seat_id?: number | null;
};

export type InviteCreateInput = {
  phone: string;
  full_name?: string | null;
};

export type OnboardingRequestInput = {
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number: string;
  start_date: Date | string;
  monthly_rent?: number;
  security_paid?: number;
  preferred_room_type?: string | null;
};

export type ApproveApplicationOverrides = {
  monthly_rent?: number | null;
  security_paid?: number | null;
  start_date?: Date | string | null;
};

function normalizeDate(value: Date | string): Date {
  return typeof value === "string" ? parseDate(value.slice(0, 10)) : value;
}

function isoDateTime(value: Date | null): string | null {
  if (!value) return null;
  const base = value.toISOString().slice(0, 19);
  const milliseconds = value.getUTCMilliseconds();
  return milliseconds
    ? `${base}.${String(milliseconds * 1000).padStart(6, "0")}+00:00`
    : `${base}+00:00`;
}

function inviteExpiresAt(createdAt: Date | null): Date | null {
  if (!createdAt) return null;
  return new Date(createdAt.getTime() + INVITE_VALID_DAYS * 86_400_000);
}

function inviteExpired(createdAt: Date | null): boolean {
  const expires = inviteExpiresAt(createdAt);
  return expires !== null && Date.now() > expires.getTime();
}

function uniqueTarget(err: unknown): string {
  const target = (err as { meta?: { target?: unknown } })?.meta?.target;
  return Array.isArray(target) ? target.join(",") : String(target ?? "");
}

function mapUniqueError(err: unknown): unknown {
  if ((err as { code?: string })?.code !== "P2002") return err;
  const target = uniqueTarget(err);
  if (target.includes("phone")) return new ApiError(400, "Phone already registered");
  if (target.includes("cnic")) return new ApiError(400, "CNIC already registered");
  if (target.includes("seat")) return new ApiError(400, "Seat is not vacant");
  return err;
}

async function dueFor(
  db: DbClient,
  hostelId: number,
  start: Date,
): Promise<Date> {
  const hostel = await db.hostel.findUnique({ where: { id: hostelId } });
  return nextDueDate(start, hostel?.rentDurationDays ?? 30);
}

async function personCard(db: DbClient, hostelId: number, resident: Resident) {
  const user = await db.user.findUnique({ where: { id: resident.userId } });
  const seat = resident.seatId
    ? await db.seat.findUnique({
        where: { id: resident.seatId },
        include: { room: { include: { building: true, portion: true } } },
      })
    : null;
  const extras = await db.residentExtraCharge.findMany({
    where: { residentId: resident.id },
    orderBy: { id: "asc" },
  });
  const serializedExtras = extras.map(serializeExtra);
  const extrasTotal = serializedExtras
    .filter((extra) => extra.is_active)
    .reduce((sum, extra) => sum + extra.monthly_amount, 0);
  return {
    id: resident.id,
    full_name: user ? user.fullName : "",
    father_name: resident.fatherName,
    phone: user ? user.phone : "",
    guardian_phone: resident.guardianPhone,
    cnic_number: resident.cnicNumber,
    start_date: toISODate(resident.startDate),
    next_due_date: toISODate(await dueFor(db, hostelId, resident.startDate)),
    monthly_rent: resident.monthlyRent,
    extras: serializedExtras,
    extras_total: extrasTotal,
    monthly_total: resident.monthlyRent + extrasTotal,
    security_paid: resident.securityPaid,
    status: resident.status,
    seat_id: resident.seatId,
    building_name: seat?.room.building.name ?? null,
    portion_name: seat?.room.portion?.name ?? null,
    room_number: seat?.room.roomNumber ?? null,
    seat_label: seat?.seatLabel ?? null,
  };
}

async function seatLocation(
  db: DbClient,
  seatId: number,
): Promise<[string | null, string | null, string | null]> {
  const seat = await db.seat.findUnique({
    where: { id: seatId },
    include: { room: { include: { building: true } } },
  });
  if (!seat) return [null, null, null];
  if (!seat.room) return [null, null, seat.seatLabel];
  return [seat.room.building?.name ?? null, seat.room.roomNumber, seat.seatLabel];
}

async function summary(db: DbClient, hostelId: number, resident: Resident) {
  const user = await db.user.findUnique({ where: { id: resident.userId } });
  const extrasTotal = await activeExtrasTotal(resident.id, db);
  const due = await dueFor(db, hostelId, resident.startDate);
  return {
    id: resident.id,
    full_name: user ? user.fullName : "",
    phone: user ? user.phone : "",
    cnic_number: resident.cnicNumber,
    monthly_rent: resident.monthlyRent,
    extras_total: extrasTotal,
    monthly_total: resident.monthlyRent + extrasTotal,
    security_paid: resident.securityPaid,
    start_date: toISODate(resident.startDate),
    next_due_date: toISODate(due),
    status: resident.status,
    seat_id: resident.seatId,
    ...(await seatSummaryFields(db, resident.seatId)),
  };
}

async function seatSummaryFields(db: DbClient, seatId: number | null) {
  if (!seatId) return { building_name: null, room_number: null, seat_label: null };
  const [building, room, seat] = await seatLocation(db, seatId);
  return { building_name: building, room_number: room, seat_label: seat };
}

/**
 * Lock and occupy a vacant seat in this hostel, inside the caller's
 * transaction. The conditional update is the race guard: only one
 * transaction can move the seat from vacant to occupied.
 */
async function occupyVacantSeat(
  tx: Prisma.TransactionClient,
  hostelId: number,
  seatId: number,
) {
  await tx.$queryRaw`SELECT id FROM seats WHERE id = ${seatId} FOR UPDATE`;
  const seat = await tx.seat.findUnique({
    where: { id: seatId },
    include: { room: { include: { building: true } } },
  });
  if (!seat || seat.status !== "vacant") {
    throw new ApiError(400, "Seat is not vacant");
  }
  const room = seat.room;
  const building = room?.building ?? null;
  if (!building || building.hostelId !== hostelId) {
    throw new ApiError(400, "Seat is not in this hostel");
  }
  const claimed = await tx.seat.updateMany({
    where: { id: seatId, status: "vacant" },
    data: { status: "occupied" },
  });
  if (claimed.count !== 1) throw new ApiError(400, "Seat is not vacant");
  return { seat: { ...seat, status: "occupied" }, room, building };
}

async function createFirstCycle(
  tx: Prisma.TransactionClient,
  resident: Resident,
) {
  const existing = await tx.rentCycle.findFirst({
    where: { residentId: resident.id },
    orderBy: { startDate: "asc" },
  });
  if (existing) return existing;
  const hostel = await tx.hostel.findUnique({
    where: { id: resident.hostelId },
  });
  const extrasTotal = await activeExtrasTotal(resident.id, tx);
  return tx.rentCycle.create({
    data: {
      residentId: resident.id,
      hostelId: resident.hostelId,
      startDate: resident.startDate,
      dueDate: nextDueDate(resident.startDate, hostel?.rentDurationDays ?? 30),
      totalAmount: resident.monthlyRent + extrasTotal,
      baseAmount: resident.monthlyRent,
      extrasAmount: extrasTotal,
      paidAmount: 0,
      status: "due",
    },
  });
}

async function lockResident(
  tx: Prisma.TransactionClient,
  hostelId: number,
  residentId: number,
): Promise<Resident | null> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM residents
    WHERE id = ${residentId} AND hostel_id = ${hostelId}
    FOR UPDATE
  `;
  if (rows.length === 0) return null;
  return tx.resident.findUnique({ where: { id: residentId } });
}

export async function createResidentManual(
  hostelId: number,
  payload: ResidentCreateInput,
) {
  const passwordHash = await internalPasswordHash();
  try {
    return await prisma.$transaction(async (tx) => {
      if (await tx.user.findUnique({ where: { phone: payload.phone } })) {
        throw new ApiError(400, "Phone already registered");
      }
      if (
        await tx.resident.findUnique({
          where: { cnicNumber: payload.cnic_number },
        })
      ) {
        throw new ApiError(400, "CNIC already registered");
      }
      if (
        await tx.application.findFirst({
          where: { cnicNumber: payload.cnic_number },
        })
      ) {
        throw new ApiError(400, "CNIC already registered");
      }
      const { seat } = await occupyVacantSeat(tx, hostelId, payload.seat_id);
      const user = await tx.user.create({
        data: {
          hostelId,
          role: "resident",
          fullName: payload.full_name,
          phone: payload.phone,
          passwordHash,
          isActive: true,
        },
      });
      const resident = await tx.resident.create({
        data: {
          userId: user.id,
          hostelId,
          seatId: seat.id,
          fatherName: payload.father_name,
          guardianPhone: payload.guardian_phone,
          cnicNumber: payload.cnic_number,
          startDate: normalizeDate(payload.start_date),
          monthlyRent: payload.monthly_rent,
          securityPaid: payload.security_paid ?? 0,
          status: "active",
        },
      });
      // Extras BEFORE the first cycle, so its total includes them.
      await createExtrasForResident(resident.id, payload.extras ?? [], tx);
      await createFirstCycle(tx, resident);
      return summary(tx, hostelId, resident);
    });
  } catch (err) {
    throw mapUniqueError(err);
  }
}

export async function transferResident(
  hostelId: number,
  residentId: number,
  seatId: number,
  adminId: number | null = null,
) {
  return prisma.$transaction(async (tx) => {
    const resident = await lockResident(tx, hostelId, residentId);
    if (!resident) throw new ApiError(404, "Resident not found");
    if (resident.status !== "active") {
      throw new ApiError(400, "Only an active resident can be moved");
    }
    if (resident.seatId === seatId) {
      throw new ApiError(400, "Resident is already on this seat");
    }
    const { seat, room, building } = await occupyVacantSeat(tx, hostelId, seatId);
    const oldLocation: [string | null, string | null, string | null] =
      resident.seatId !== null
        ? await seatLocation(tx, resident.seatId)
        : [null, null, null];
    if (resident.seatId !== null) {
      await tx.seat.updateMany({
        where: { id: resident.seatId, status: "occupied" },
        data: { status: "vacant" },
      });
    }
    const updated = await tx.resident.update({
      where: { id: resident.id },
      data: { seatId: seat.id },
    });
    await tx.residentTransfer.create({
      data: {
        residentId: resident.id,
        hostelId,
        fromBuildingName: oldLocation[0],
        fromRoomNumber: oldLocation[1],
        fromSeatLabel: oldLocation[2],
        toBuildingName: building ? building.name : null,
        toRoomNumber: room ? room.roomNumber : null,
        toSeatLabel: seat.seatLabel,
        transferredBy: adminId,
      },
    });
    return personCard(tx, hostelId, updated);
  });
}

export async function listResidents(
  hostelId: number,
  page = 1,
  pageSize = 20,
  search?: string | null,
) {
  page = Math.max(1, page);
  pageSize = Math.min(100, Math.max(1, pageSize));
  const term = search?.trim();
  const where: Prisma.ResidentWhereInput = {
    hostelId,
    ...(term
      ? {
          OR: [
            { user: { fullName: { contains: term, mode: "insensitive" } } },
            { user: { phone: { contains: term, mode: "insensitive" } } },
            { cnicNumber: { contains: term, mode: "insensitive" } },
          ],
        }
      : {}),
  };
  const [total, rows] = await Promise.all([
    prisma.resident.count({ where }),
    prisma.resident.findMany({
      where,
      orderBy: { id: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const items = [];
  for (const resident of rows) {
    items.push(await summary(prisma, hostelId, resident));
  }
  return {
    items,
    total,
    page,
    page_size: pageSize,
    pages: total ? Math.ceil(total / pageSize) : 0,
  };
}

function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function exportResidentsCsv(
  hostelId: number,
  search?: string | null,
): Promise<string> {
  const pageData = await listResidents(hostelId, 1, 10000, search);
  const lines = [
    [
      "name",
      "father_name",
      "phone",
      "cnic",
      "room",
      "seat",
      "base_rent",
      "extras",
      "total",
      "due_date",
      "status",
    ]
      .map(csvCell)
      .join(","),
  ];
  for (const row of pageData.items) {
    const card = await getResident(hostelId, row.id);
    const extrasText = card.extras
      .filter((extra) => extra.is_active)
      .map((extra) => `${extra.name} ${extra.monthly_amount}`)
      .join("; ");
    lines.push(
      [
        card.full_name,
        card.father_name,
        card.phone,
        card.cnic_number,
        card.room_number ?? "",
        card.seat_label ?? "",
        card.monthly_rent,
        extrasText,
        card.monthly_total,
        card.next_due_date,
        card.status,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}

export async function getResident(hostelId: number, residentId: number) {
  const resident = await prisma.resident.findFirst({
    where: { id: residentId, hostelId },
  });
  if (!resident) throw new ApiError(404, "Resident not found");
  return personCard(prisma, hostelId, resident);
}

export async function updateResident(
  hostelId: number,
  residentId: number,
  payload: ResidentUpdateInput,
  adminId: number | null = null,
) {
  const passwordHash = payload.password
    ? await hashPassword(payload.password)
    : null;
  try {
    return await prisma.$transaction(async (tx) => {
      const resident = await lockResident(tx, hostelId, residentId);
      if (!resident) throw new ApiError(404, "Resident not found");
      if (resident.status === "checked_out") {
        throw new ApiError(400, "Checked-out residents cannot be edited");
      }
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${resident.userId} FOR UPDATE`;
      const user = await tx.user.findUnique({ where: { id: resident.userId } });
      if (!user) throw new ApiError(404, "Resident user not found");

      if (
        await tx.user.findFirst({
          where: { phone: payload.phone, id: { not: user.id } },
        })
      ) {
        throw new ApiError(400, "Phone already registered");
      }
      if (
        await tx.resident.findFirst({
          where: {
            cnicNumber: payload.cnic_number,
            id: { not: resident.id },
          },
        })
      ) {
        throw new ApiError(400, "CNIC already registered");
      }

      await tx.user.update({
        where: { id: user.id },
        data: {
          fullName: payload.full_name,
          phone: payload.phone,
          ...(passwordHash ? { passwordHash } : {}),
        },
      });
      let updated = await tx.resident.update({
        where: { id: resident.id },
        data: {
          fatherName: payload.father_name,
          guardianPhone: payload.guardian_phone,
          cnicNumber: payload.cnic_number,
          startDate: normalizeDate(payload.start_date),
          monthlyRent: payload.monthly_rent,
          securityPaid: payload.security_paid ?? 0,
        },
      });

      if (payload.seat_id !== undefined && payload.seat_id !== null && payload.seat_id !== resident.seatId) {
        if (resident.status !== "active") {
          throw new ApiError(400, "Only an active resident can be moved");
        }
        const { seat, room, building } = await occupyVacantSeat(
          tx,
          hostelId,
          payload.seat_id,
        );
        const oldLocation: [string | null, string | null, string | null] =
          resident.seatId !== null
            ? await seatLocation(tx, resident.seatId)
            : [null, null, null];
        if (resident.seatId !== null) {
          await tx.seat.updateMany({
            where: { id: resident.seatId, status: "occupied" },
            data: { status: "vacant" },
          });
        }
        updated = await tx.resident.update({
          where: { id: resident.id },
          data: { seatId: seat.id },
        });
        await tx.residentTransfer.create({
          data: {
            residentId: resident.id,
            hostelId,
            fromBuildingName: oldLocation[0],
            fromRoomNumber: oldLocation[1],
            fromSeatLabel: oldLocation[2],
            toBuildingName: building ? building.name : null,
            toRoomNumber: room ? room.roomNumber : null,
            toSeatLabel: seat.seatLabel,
            transferredBy: adminId,
          },
        });
      }
      return personCard(tx, hostelId, updated);
    });
  } catch (err) {
    throw mapUniqueError(err);
  }
}

export async function deleteResident(hostelId: number, residentId: number) {
  return prisma.$transaction(async (tx) => {
    const resident = await lockResident(tx, hostelId, residentId);
    if (!resident) throw new ApiError(404, "Resident not found");
    if (resident.status === "checked_out") {
      throw new ApiError(400, "Resident is already checked out");
    }
    if (resident.seatId !== null) {
      await tx.seat.updateMany({
        where: { id: resident.seatId, status: "occupied" },
        data: { status: "vacant" },
      });
    }
    await tx.resident.update({
      where: { id: resident.id },
      data: { seatId: null, status: "checked_out", checkoutDate: today() },
    });
    await tx.user.updateMany({
      where: { id: resident.userId },
      data: { isActive: false },
    });
    return { id: residentId, status: "checked_out" };
  });
}

export async function createInvite(
  hostelId: number,
  payload: InviteCreateInput,
) {
  const temporaryHash = await hashPassword("temporary");
  return prisma.$transaction(async (tx) => {
    // One live invite per phone, even under concurrent requests.
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${`invite:${hostelId}:${payload.phone}`}))
    `;
    if (await tx.user.findUnique({ where: { phone: payload.phone } })) {
      throw new ApiError(400, "Phone already registered");
    }
    const existing = await tx.application.findFirst({
      where: {
        hostelId,
        phone: payload.phone,
        cnicNumber: "",
        status: "pending",
      },
      orderBy: { id: "asc" },
    });
    if (existing && !inviteExpired(existing.createdAt)) {
      throw new ApiError(400, "An invite for this phone already exists");
    }
    if (existing) await tx.application.delete({ where: { id: existing.id } });

    const token = randomBytes(24).toString("base64url");
    const application = await tx.application.create({
      data: {
        hostelId,
        inviteToken: token,
        fullName: payload.full_name || "",
        fatherName: "",
        phone: payload.phone,
        guardianPhone: payload.phone,
        cnicNumber: "",
        passwordHash: temporaryHash,
        startDate: today(),
        monthlyRent: 0,
        securityPaid: 0,
        status: "pending",
      },
    });
    return {
      application_id: application.id,
      invite_token: token,
      invite_link: `/apply?token=${token}`,
      phone: application.phone,
      created_at: isoDateTime(application.createdAt),
      expires_at: isoDateTime(inviteExpiresAt(application.createdAt)),
    };
  });
}

async function unusedInvite(
  db: DbClient,
  hostelId: number,
  inviteId: number,
): Promise<Application | null> {
  return db.application.findFirst({
    where: { id: inviteId, hostelId, cnicNumber: "", status: "pending" },
  });
}

function inviteDict(application: Application) {
  return {
    id: application.id,
    phone: application.phone,
    full_name: application.fullName || null,
    created_at: isoDateTime(application.createdAt),
    expires_at: isoDateTime(inviteExpiresAt(application.createdAt)),
    expired: inviteExpired(application.createdAt),
  };
}

export async function listInvites(hostelId: number) {
  return prisma.$transaction(async (tx) => {
    const rows = await tx.application.findMany({
      where: { hostelId, cnicNumber: "", status: "pending" },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    const out = [];
    for (const application of rows) {
      if (inviteExpired(application.createdAt)) {
        await tx.application.delete({ where: { id: application.id } });
        continue;
      }
      out.push(inviteDict(application));
    }
    return out;
  });
}

export async function regenerateInvite(hostelId: number, inviteId: number) {
  const token = randomBytes(24).toString("base64url");
  const updated = await prisma.application.updateMany({
    where: { id: inviteId, hostelId, cnicNumber: "", status: "pending" },
    data: { inviteToken: token, createdAt: new Date() },
  });
  if (updated.count !== 1) throw new ApiError(404, "Invite not found");
  const invite = await prisma.application.findUnique({ where: { id: inviteId } });
  if (!invite) throw new ApiError(404, "Invite not found");
  return {
    ...inviteDict(invite),
    invite_token: invite.inviteToken,
    invite_link: `/apply?token=${invite.inviteToken}`,
  };
}

export async function revokeInvite(hostelId: number, inviteId: number) {
  const deleted = await prisma.application.deleteMany({
    where: { id: inviteId, hostelId, cnicNumber: "", status: "pending" },
  });
  if (deleted.count !== 1) throw new ApiError(404, "Invite not found");
  return { id: inviteId, deleted: true };
}

export async function createApplication(
  hostelId: number,
  payload: OnboardingRequestInput,
  token?: string | null,
) {
  const passwordHash = await internalPasswordHash();
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(hashtext(${`application:${payload.cnic_number}`}))
    `;
    if (await tx.user.findUnique({ where: { phone: payload.phone } })) {
      throw new ApiError(400, "Phone already registered");
    }
    if (
      await tx.resident.findUnique({
        where: { cnicNumber: payload.cnic_number },
      })
    ) {
      throw new ApiError(400, "CNIC already registered");
    }
    if (
      await tx.application.findFirst({
        where: { cnicNumber: payload.cnic_number, status: "pending" },
      })
    ) {
      throw new ApiError(400, "An application with this CNIC is already pending");
    }

    let storedToken: string | null = null;
    if (token) {
      const rows = await tx.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM applications
        WHERE hostel_id = ${hostelId}
          AND invite_token = ${token}
          AND cnic_number = ''
          AND status = 'pending'
        FOR UPDATE
      `;
      const invite =
        rows.length > 0
          ? await tx.application.findUnique({ where: { id: rows[0].id } })
          : null;
      if (!invite) {
        throw new ApiError(
          400,
          "This invite link is invalid or has already been used",
        );
      }
      if (inviteExpired(invite.createdAt)) {
        await tx.application.delete({ where: { id: invite.id } });
        throw new ApiError(400, "This invite link has expired");
      }
      // One-time use: the placeholder is gone once the real
      // application exists, so the link can never be reused.
      await tx.application.delete({ where: { id: invite.id } });
      storedToken = token;
    }

    const application = await tx.application.create({
      data: {
        hostelId,
        inviteToken: storedToken,
        fullName: payload.full_name,
        fatherName: payload.father_name,
        phone: payload.phone,
        guardianPhone: payload.guardian_phone,
        cnicNumber: payload.cnic_number,
        passwordHash,
        startDate: normalizeDate(payload.start_date),
        monthlyRent: payload.monthly_rent ?? 0,
        securityPaid: payload.security_paid ?? 0,
        preferredRoomType: payload.preferred_room_type ?? null,
        status: "pending",
      },
    });
    return {
      id: application.id,
      full_name: application.fullName,
      phone: application.phone,
      cnic_number: application.cnicNumber,
      start_date: toISODate(application.startDate),
      monthly_rent: application.monthlyRent,
      security_paid: application.securityPaid,
      status: application.status,
    };
  });
}

async function residentIdForApplication(
  hostelId: number,
  application: Application,
): Promise<number | null> {
  if (application.status !== "approved") return null;
  const user = await prisma.user.findFirst({
    where: { phone: application.phone, hostelId },
  });
  if (!user) return null;
  const resident = await prisma.resident.findFirst({
    where: { userId: user.id, hostelId },
  });
  return resident ? resident.id : null;
}

function applicationDict(
  application: Application,
  residentId: number | null = null,
) {
  return {
    id: application.id,
    full_name: application.fullName,
    father_name: application.fatherName,
    phone: application.phone,
    guardian_phone: application.guardianPhone,
    cnic_number: application.cnicNumber,
    start_date: toISODate(application.startDate),
    monthly_rent: application.monthlyRent,
    security_paid: application.securityPaid,
    preferred_room_type: application.preferredRoomType,
    status: application.status,
    reject_reason: application.rejectReason,
    source: application.inviteToken ? "Invite link" : "Website",
    created_at: isoDateTime(application.createdAt),
    reviewed_at: isoDateTime(application.reviewedAt),
    resident_id: residentId,
  };
}

export async function listApplications(hostelId: number) {
  const rows = await prisma.application.findMany({
    where: { hostelId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const application of rows) {
    if (!application.cnicNumber) continue;
    out.push(
      applicationDict(
        application,
        await residentIdForApplication(hostelId, application),
      ),
    );
  }
  return out;
}

export async function getApplication(hostelId: number, applicationId: number) {
  const application = await prisma.application.findFirst({
    where: { id: applicationId, hostelId },
  });
  if (!application || !application.cnicNumber) {
    throw new ApiError(404, "Application not found");
  }
  return applicationDict(
    application,
    await residentIdForApplication(hostelId, application),
  );
}

async function lockApplication(
  tx: Prisma.TransactionClient,
  hostelId: number,
  applicationId: number,
): Promise<Application | null> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM applications
    WHERE id = ${applicationId} AND hostel_id = ${hostelId}
    FOR UPDATE
  `;
  if (rows.length === 0) return null;
  return tx.application.findUnique({ where: { id: applicationId } });
}

export async function approveApplication(
  hostelId: number,
  applicationId: number,
  seatId: number,
  extras: ExtraChargeInput[] | null = null,
  overrides: ApproveApplicationOverrides = {},
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const application = await lockApplication(tx, hostelId, applicationId);
      if (!application) throw new ApiError(404, "Application not found");
      if (application.status !== "pending") {
        throw new ApiError(400, "Application is not pending");
      }
      // Rent is decided by the admin at approval (the applicant no
      // longer states it), so it must be a real amount here.
      if (!((overrides.monthly_rent ?? application.monthlyRent) > 0)) {
        throw new ApiError(400, "Enter the monthly rent for this resident first");
      }
      if (await tx.user.findUnique({ where: { phone: application.phone } })) {
        throw new ApiError(400, "Phone already registered");
      }
      if (
        await tx.resident.findUnique({
          where: { cnicNumber: application.cnicNumber },
        })
      ) {
        throw new ApiError(400, "CNIC already registered");
      }
      const { seat } = await occupyVacantSeat(tx, hostelId, seatId);
      const user = await tx.user.create({
        data: {
          hostelId,
          role: "resident",
          fullName: application.fullName,
          phone: application.phone,
          passwordHash: application.passwordHash,
          isActive: true,
        },
      });
      const resident = await tx.resident.create({
        data: {
          userId: user.id,
          hostelId,
          seatId: seat.id,
          fatherName: application.fatherName,
          guardianPhone: application.guardianPhone,
          cnicNumber: application.cnicNumber,
          startDate: overrides.start_date
            ? normalizeDate(overrides.start_date)
            : application.startDate,
          monthlyRent: overrides.monthly_rent ?? application.monthlyRent,
          securityPaid: overrides.security_paid ?? application.securityPaid,
          status: "active",
        },
      });
      await tx.application.update({
        where: { id: application.id },
        data: { status: "approved", reviewedAt: new Date() },
      });
      // Extras BEFORE the first cycle, so its total includes them.
      await createExtrasForResident(resident.id, extras, tx);
      await createFirstCycle(tx, resident);
      return summary(tx, hostelId, resident);
    });
  } catch (err) {
    throw mapUniqueError(err);
  }
}

export async function rejectApplication(
  hostelId: number,
  applicationId: number,
  reason?: string | null,
) {
  return prisma.$transaction(async (tx) => {
    const application = await lockApplication(tx, hostelId, applicationId);
    if (!application) throw new ApiError(404, "Application not found");
    if (application.status !== "pending") {
      throw new ApiError(400, "Application is not pending");
    }
    const updated = await tx.application.update({
      where: { id: application.id },
      data: {
        status: "rejected",
        rejectReason: reason ?? null,
        reviewedAt: new Date(),
      },
    });
    return { id: updated.id, status: updated.status };
  });
}
