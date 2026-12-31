import { randomBytes } from "crypto";
import { z } from "zod";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { hashPassword } from "@/server/auth";
import { parseDate, toISODate } from "@/server/dates";
import { CNIC_PATTERN } from "@/server/services/authService";
import { phoneSchema } from "@/lib/phone";

// Public hostel logic: info and vacant-seat counts only.
// Ported 1:1 from app/services/public/hostel_service.py.
// No names, phone numbers, or CNICs are ever returned here.

function jsonStringList(raw: string | null): string[] {
  // Mirrors Hostel.facilities_list() / image_url_list() in Python:
  // stored as a JSON array; anything unparsable becomes [].
  try {
    const data: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(data)) return [];
    return data.map((item) => String(item)).filter((item) => item.trim() !== "");
  } catch {
    return [];
  }
}

async function getFirstHostel() {
  return prisma.hostel.findFirst({ orderBy: { id: "asc" } });
}

/** Return public info for the first hostel (Taqwa in Phase 1). */
export async function getHostel() {
  const hostel = await getFirstHostel();
  if (!hostel) {
    throw new ApiError(404, "Hostel not found");
  }
  return {
    id: hostel.id,
    name: hostel.name,
    address: hostel.address,
    contact_phone: hostel.contactPhone,
    description: hostel.description,
    whatsapp_number: hostel.whatsappNumber,
    email: hostel.email,
    logo_url: hostel.logoUrl,
    facilities: jsonStringList(hostel.facilities),
    image_urls: jsonStringList(hostel.imageUrls),
    rules_text: hostel.rulesText,
    admission_requirements: hostel.admissionRequirements,
    payment_policy: hostel.paymentPolicy,
    hostel_timings: hostel.hostelTimings,
  };
}

/** Return vacant seat counts per building and room type. */
export async function getVacantSeats() {
  const hostel = await getFirstHostel();
  if (!hostel) return [];
  const buildings = await prisma.building.findMany({
    where: { hostelId: hostel.id },
    orderBy: { id: "asc" },
    include: {
      rooms: {
        orderBy: { id: "asc" },
        include: { seats: { select: { status: true } } },
      },
    },
  });
  const out: {
    building: string;
    room_type: string;
    vacant_seats: number;
    total_seats: number;
  }[] = [];
  for (const building of buildings) {
    const byType = new Map<string, { vacant: number; total: number }>();
    for (const room of building.rooms) {
      const entry = byType.get(room.roomType) ?? { vacant: 0, total: 0 };
      entry.total += room.seats.length;
      entry.vacant += room.seats.filter((s) => s.status === "vacant").length;
      byType.set(room.roomType, entry);
    }
    for (const [roomType, counts] of byType) {
      out.push({
        building: building.name,
        room_type: roomType,
        vacant_seats: counts.vacant,
        total_seats: counts.total,
      });
    }
  }
  return out;
}

/** Return vacant seat counts per room (public, Phase 3 landing). */
export async function getVacantSeatsByRoom() {
  const hostel = await getFirstHostel();
  if (!hostel) return [];
  const buildings = await prisma.building.findMany({
    where: { hostelId: hostel.id },
    orderBy: { id: "asc" },
    include: {
      rooms: {
        orderBy: { id: "asc" },
        include: {
          seats: { select: { status: true } },
          portion: { select: { name: true } },
        },
      },
    },
  });
  const out: {
    building: string;
    portion: string | null;
    room_number: string;
    room_type: string;
    vacant_seats: number;
    total_seats: number;
  }[] = [];
  for (const building of buildings) {
    for (const room of building.rooms) {
      out.push({
        building: building.name,
        portion: room.portionId ? (room.portion?.name ?? null) : null,
        room_number: room.roomNumber,
        room_type: room.roomType,
        vacant_seats: room.seats.filter((s) => s.status === "vacant").length,
        total_seats: room.seats.length,
      });
    }
  }
  return out;
}

// --- Public onboarding apply -------------------------------------------
// Mirrors OnboardingRequest (app/schemas/public/apply.py) and
// resident_service.create_application, which the public apply route
// delegates to in Python.

export const onboardingRequestSchema = z.object({
  full_name: z.string().min(3).max(200),
  father_name: z.string().min(3).max(200),
  phone: phoneSchema,
  guardian_phone: phoneSchema,
  cnic_number: z.string().regex(CNIC_PATTERN),
  start_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((v) => toISODate(parseDate(v)) === v, { message: "Invalid date" }),
  // Rent/security are decided by the admin at approval, not stated
  // by the applicant; absent values are stored as 0.
  monthly_rent: z.number().int().min(0).default(0),
  security_paid: z.number().int().min(0).default(0),
  preferred_room_type: z
    .string()
    .max(20)
    .nullish()
    .transform((v) => v ?? null),
});

export type OnboardingRequest = z.infer<typeof onboardingRequestSchema>;

const INVITE_VALID_DAYS = 7;

/**
 * Create a pending onboarding application from the public form.
 * When the form came from an invite link, the token is validated:
 * it must belong to a still-unused invite, and it must not be
 * expired (7 days). The invite is consumed at once — the same link
 * can never file a second application. The used token is kept on
 * the real application so its source stays "Invite link".
 */
export async function createApplication(
  hostelId: number,
  payload: OnboardingRequest,
  token: string | null = null,
) {
  const existingUser = await prisma.user.findUnique({
    where: { phone: payload.phone },
    select: { id: true },
  });
  if (existingUser) {
    throw new ApiError(400, "Phone already registered");
  }
  const existingResident = await prisma.resident.findUnique({
    where: { cnicNumber: payload.cnic_number },
    select: { id: true },
  });
  if (existingResident) {
    throw new ApiError(400, "CNIC already registered");
  }
  const pending = await prisma.application.findFirst({
    where: { cnicNumber: payload.cnic_number, status: "pending" },
    select: { id: true },
  });
  if (pending) {
    throw new ApiError(400, "An application with this CNIC is already pending");
  }

  let storedToken: string | null = null;
  let inviteId: number | null = null;
  if (token) {
    const invite = await prisma.application.findFirst({
      where: {
        hostelId,
        inviteToken: token,
        cnicNumber: "",
        status: "pending",
      },
    });
    if (!invite) {
      throw new ApiError(400, "This invite link is invalid or has already been used");
    }
    const expiresAt = invite.createdAt.getTime() + INVITE_VALID_DAYS * 86_400_000;
    if (Date.now() > expiresAt) {
      throw new ApiError(400, "This invite link has expired");
    }
    // One-time use: the placeholder is gone once the real
    // application exists, so the link can never be reused.
    inviteId = invite.id;
    storedToken = token;
  }

  // No resident login for now: random internal hash, never shown.
  const passwordHash = await hashPassword(randomBytes(32).toString("hex"));
  const application = await prisma.$transaction(async (tx) => {
    if (inviteId !== null) {
      await tx.application.delete({ where: { id: inviteId } });
    }
    return tx.application.create({
      data: {
        hostelId,
        inviteToken: storedToken,
        fullName: payload.full_name,
        fatherName: payload.father_name,
        phone: payload.phone,
        guardianPhone: payload.guardian_phone,
        cnicNumber: payload.cnic_number,
        passwordHash,
        startDate: parseDate(payload.start_date),
        monthlyRent: payload.monthly_rent,
        securityPaid: payload.security_paid,
        preferredRoomType: payload.preferred_room_type,
        status: "pending",
      },
    });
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
}
