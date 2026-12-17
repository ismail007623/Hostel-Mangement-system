import { z } from "zod";
import type { Resident, User } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { nextDueDate, toISODate } from "@/server/dates";
import { listExtras } from "@/server/services/admin/extraChargeService";

// Resident profile logic: a resident sees ONLY their own record.
// Every query is filtered by the resident's own user id from the JWT.
// Any other id passed by the client is ignored.
// Ported 1:1 from app/services/resident/profile_service.py.

const PHONE_PATTERN = /^03\d{9}$/;
const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

/**
 * Edit-profile request (Phase 2, extended Phase 9), mirroring
 * app/schemas/resident/profile.py EditProfileRequest.
 * All fields are optional, but at least one must be sent.
 */
export const editProfileRequestSchema = z
  .object({
    full_name: z.string().min(3).max(200).nullish(),
    father_name: z.string().min(3).max(200).nullish(),
    phone: z.string().regex(PHONE_PATTERN).nullish(),
    guardian_name: z.string().min(3).max(200).nullish(),
    guardian_phone: z.string().regex(PHONE_PATTERN).nullish(),
    cnic_number: z.string().regex(CNIC_PATTERN).nullish(),
    reason: z.string().min(1).max(500).nullish(),
  })
  .refine(
    (v) =>
      [
        v.full_name,
        v.father_name,
        v.phone,
        v.guardian_name,
        v.guardian_phone,
        v.cnic_number,
      ].some((value) => value != null),
    { message: "At least one field is required" },
  );

export type EditProfileRequest = {
  full_name: string | null;
  father_name: string | null;
  phone: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  cnic_number: string | null;
  reason: string | null;
};

/** Normalize a parsed payload to the Python shape (None defaults). */
export function normalizeEditProfileRequest(
  payload: z.infer<typeof editProfileRequestSchema>,
): EditProfileRequest {
  return {
    full_name: payload.full_name ?? null,
    father_name: payload.father_name ?? null,
    phone: payload.phone ?? null,
    guardian_name: payload.guardian_name ?? null,
    guardian_phone: payload.guardian_phone ?? null,
    cnic_number: payload.cnic_number ?? null,
    reason: payload.reason ?? null,
  };
}

// ROOM_SEAT_COUNT from app/models/room.py.
const ROOM_SEAT_COUNT: Record<string, number> = {
  "2-seater": 2,
  "3-seater": 3,
  "4-seater": 4,
};

/** Return the resident row for this login user, or null. */
export async function residentForUser(user: User): Promise<Resident | null> {
  return prisma.resident.findFirst({ where: { userId: user.id } });
}

/** Return the logged-in resident's own profile (or admin's info). */
export async function getMe(user: User): Promise<Record<string, unknown>> {
  const resident = await residentForUser(user);
  const data: Record<string, unknown> = {
    user_id: user.id,
    hostel_id: user.hostelId,
    role: user.role,
    full_name: user.fullName,
    phone: user.phone,
  };
  if (resident) {
    data.resident_id = resident.id;
    data.start_date = toISODate(resident.startDate);
    data.monthly_rent = resident.monthlyRent;
    data.security_paid = resident.securityPaid;
    data.father_name = resident.fatherName;
    data.guardian_name = resident.guardianName;
    data.guardian_phone = resident.guardianPhone;
    data.cnic_number = resident.cnicNumber;
    data.status = resident.status;
    data.notice_date = resident.noticeDate ? toISODate(resident.noticeDate) : null;
    data.expected_checkout_date = resident.expectedCheckoutDate
      ? toISODate(resident.expectedCheckoutDate)
      : null;
    data.checkout_date = resident.checkoutDate ? toISODate(resident.checkoutDate) : null;
  }
  return data;
}

/** Return the resident's own room. No other resident is visible. */
export async function getMyRoom(user: User): Promise<Record<string, unknown>> {
  const resident = await residentForUser(user);
  if (resident === null) {
    throw new ApiError(404, "Resident profile not found");
  }
  const hostel = await prisma.hostel.findUnique({ where: { id: user.hostelId } });
  const duration = hostel ? hostel.rentDurationDays : 30;
  const seat = resident.seatId
    ? await prisma.seat.findUnique({ where: { id: resident.seatId } })
    : null;
  const room = seat
    ? await prisma.room.findUnique({ where: { id: seat.roomId } })
    : null;
  const building = room
    ? await prisma.building.findUnique({ where: { id: room.buildingId } })
    : null;
  let portionName: string | null = null;
  if (room && room.portionId) {
    const portion = await prisma.portion.findUnique({ where: { id: room.portionId } });
    portionName = portion ? portion.name : null;
  }
  const extras = (await listExtras(user.hostelId, resident.id)) as Array<
    Record<string, unknown>
  >;
  const extrasTotal = extras
    .filter((e) => e.is_active)
    .reduce((sum, e) => sum + (e.monthly_amount as number), 0);
  let seatCount: number | null = null;
  if (room) {
    seatCount = room.seatCount || ROOM_SEAT_COUNT[room.roomType] || null;
  }
  const transfers = await listTransfers(resident.id);
  return {
    full_name: user.fullName,
    hostel_name: hostel ? hostel.name : null,
    building_name: building ? building.name : null,
    portion_name: portionName,
    room_number: room ? room.roomNumber : null,
    seat_label: seat ? seat.seatLabel : null,
    seat_count: seatCount,
    monthly_rent: resident.monthlyRent,
    extras,
    extras_total: extrasTotal,
    monthly_total: resident.monthlyRent + extrasTotal,
    start_date: toISODate(resident.startDate),
    next_due_date: toISODate(nextDueDate(resident.startDate, duration)),
    security_paid: resident.securityPaid,
    status: resident.status,
    notice_date: resident.noticeDate ? toISODate(resident.noticeDate) : null,
    expected_checkout_date: resident.expectedCheckoutDate
      ? toISODate(resident.expectedCheckoutDate)
      : null,
    checkout_date: resident.checkoutDate ? toISODate(resident.checkoutDate) : null,
    transfers,
  };
}

/** Transfer history for one resident, newest first. */
export async function listTransfers(
  residentId: number,
): Promise<Array<Record<string, unknown>>> {
  const rows = await prisma.residentTransfer.findMany({
    where: { residentId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return rows.map((r) => ({
    id: r.id,
    from_building_name: r.fromBuildingName,
    from_room_number: r.fromRoomNumber,
    from_seat_label: r.fromSeatLabel,
    to_building_name: r.toBuildingName,
    to_room_number: r.toRoomNumber,
    to_seat_label: r.toSeatLabel,
    created_at: r.createdAt ? r.createdAt.toISOString() : null,
  }));
}

/** Update only the resident's own guardian phone (low-risk direct edit). */
export async function updateGuardianPhone(
  user: User,
  guardianPhone: string,
): Promise<Record<string, unknown>> {
  const resident = await residentForUser(user);
  if (resident === null) {
    throw new ApiError(404, "Resident profile not found");
  }
  await prisma.resident.update({
    where: { id: resident.id },
    data: { guardianPhone },
  });
  return { guardian_phone: guardianPhone };
}
