import type { Prisma, ProfileEditRequest, Resident, User } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";

// Resident edit-profile requests, ported from
// app/services/resident/edit_profile_service.py.
//
// - Guardian-only changes are applied immediately.
// - full_name / father_name / phone / cnic_number changes are stored
//   PENDING and are not applied until the admin approves them.
// - No-op values are dropped; overlapping pending fields are refused.
// - Approval locks the request, skips stale fields, and revalidates
//   phone/CNIC format and uniqueness.

const PHONE_PATTERN = /^03\d{9}$/;
const CNIC_PATTERN = /^\d{5}-\d{7}-\d$/;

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
    (value) =>
      [
        value.full_name,
        value.father_name,
        value.phone,
        value.guardian_name,
        value.guardian_phone,
        value.cnic_number,
      ].some((field) => field !== undefined && field !== null),
    { message: "At least one field is required" },
  );

export type EditProfileRequestInput = z.infer<typeof editProfileRequestSchema>;

const GUARDIAN_ONLY_FIELDS = new Set(["guardian_phone", "guardian_name"]);
const NEEDS_APPROVAL_FIELDS = new Set([
  "full_name",
  "father_name",
  "phone",
  "cnic_number",
]);
const EDITABLE_FIELDS = new Set([...NEEDS_APPROVAL_FIELDS, ...GUARDIAN_ONLY_FIELDS]);

// Pydantic model_dump() order, preserved in requested_changes JSON.
const FIELD_ORDER = [
  "full_name",
  "father_name",
  "phone",
  "guardian_name",
  "guardian_phone",
  "cnic_number",
] as const;

type EditableField = (typeof FIELD_ORDER)[number];
type RequestedChanges = Partial<Record<EditableField, string>>;

export const FIELD_LABELS: Record<EditableField, string> = {
  full_name: "Full name",
  father_name: "Father's name",
  phone: "Phone",
  guardian_name: "Guardian name",
  guardian_phone: "Guardian phone",
  cnic_number: "CNIC",
};

type DbClient = typeof prisma | Prisma.TransactionClient;

function isoDateTime(value: Date | null): string | null {
  if (!value) return null;
  const iso = value.toISOString();
  const milliseconds = value.getUTCMilliseconds();
  const base = iso.slice(0, 19);
  return milliseconds
    ? `${base}.${String(milliseconds * 1000).padStart(6, "0")}+00:00`
    : `${base}+00:00`;
}

function parseChanges(request: ProfileEditRequest): Record<string, unknown> {
  try {
    const data: unknown = JSON.parse(request.requestedChanges || "{}");
    return data && typeof data === "object" && !Array.isArray(data)
      ? (data as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

async function residentForUser(user: User): Promise<Resident | null> {
  return prisma.resident.findUnique({ where: { userId: user.id } });
}

function currentValues(
  resident: Resident,
  user: User | null,
): Record<EditableField, string | null> {
  return {
    full_name: user ? user.fullName : "",
    father_name: resident.fatherName,
    phone: user ? user.phone : "",
    guardian_name: resident.guardianName,
    guardian_phone: resident.guardianPhone,
    cnic_number: resident.cnicNumber,
  };
}

function comparison(
  current: Record<EditableField, string | null>,
  requested: Record<string, unknown>,
) {
  const rows: Array<{
    field: EditableField;
    label: string;
    current: string | null;
    requested: unknown;
    stale: boolean;
  }> = [];
  for (const [field, requestedValue] of Object.entries(requested)) {
    if (!(field in FIELD_LABELS)) continue;
    const editableField = field as EditableField;
    rows.push({
      field: editableField,
      label: FIELD_LABELS[editableField],
      current: current[editableField],
      requested: requestedValue,
      stale: current[editableField] === requestedValue,
    });
  }
  return rows;
}

async function reviewerName(
  userId: number | null,
  db: DbClient = prisma,
): Promise<string | null> {
  if (!userId) return null;
  const reviewer = await db.user.findUnique({ where: { id: userId } });
  return reviewer ? reviewer.fullName : null;
}

async function accommodation(resident: Resident) {
  const seat = resident.seatId
    ? await prisma.seat.findUnique({
        where: { id: resident.seatId },
        include: { room: { include: { building: true, portion: true } } },
      })
    : null;
  return {
    building_name: seat?.room.building.name ?? null,
    portion_name: seat?.room.portion?.name ?? null,
    room_number: seat?.room.roomNumber ?? null,
    seat_label: seat?.seatLabel ?? null,
  };
}

function serialize(
  request: ProfileEditRequest,
  reviewedByName: string | null = null,
) {
  return {
    id: request.id,
    resident_id: request.residentId,
    requested_changes: parseChanges(request),
    status: request.status,
    reason: request.reason,
    request_reason: request.requestReason,
    reviewed_by: request.reviewedBy,
    reviewed_by_name: reviewedByName,
    reviewed_at: isoDateTime(request.reviewedAt),
    created_at: isoDateTime(request.createdAt),
  };
}

async function loadResidentUser(
  residentId: number,
  db: DbClient = prisma,
): Promise<{ resident: Resident | null; user: User | null }> {
  const resident = await db.resident.findUnique({ where: { id: residentId } });
  const user = resident
    ? await db.user.findUnique({ where: { id: resident.userId } })
    : null;
  return { resident, user };
}

export async function submitEditRequest(
  user: User,
  payload: EditProfileRequestInput,
) {
  const resident = await residentForUser(user);
  if (!resident) throw new ApiError(404, "Resident profile not found");

  const changes: RequestedChanges = {};
  for (const field of FIELD_ORDER) {
    const value = payload[field];
    if (value !== undefined && value !== null) changes[field] = value;
  }
  const requestReason = payload.reason ?? null;
  if (Object.keys(changes).length === 0) {
    throw new ApiError(400, "At least one field is required");
  }

  const current = currentValues(resident, user);
  for (const field of FIELD_ORDER) {
    if (field in changes && current[field] === changes[field]) {
      delete changes[field];
    }
  }
  if (Object.keys(changes).length === 0) {
    throw new ApiError(
      400,
      "The requested values already match the current profile",
    );
  }

  const keys = Object.keys(changes) as EditableField[];
  if (keys.every((field) => GUARDIAN_ONLY_FIELDS.has(field))) {
    const updated = await prisma.resident.update({
      where: { id: resident.id },
      data: {
        ...(changes.guardian_phone !== undefined
          ? { guardianPhone: changes.guardian_phone }
          : {}),
        ...(changes.guardian_name !== undefined
          ? { guardianName: changes.guardian_name }
          : {}),
      },
    });
    return {
      applied: true,
      guardian_phone: updated.guardianPhone,
      guardian_name: updated.guardianName,
    };
  }

  const pending = await prisma.profileEditRequest.findMany({
    where: { residentId: resident.id, status: "pending" },
  });
  for (const existing of pending) {
    const overlap = keys.filter((field) => field in parseChanges(existing));
    if (overlap.length > 0) {
      const labels = [...overlap]
        .sort()
        .map((field) => FIELD_LABELS[field])
        .join(", ");
      throw new ApiError(400, `You already have a pending request for: ${labels}`);
    }
  }

  const request = await prisma.profileEditRequest.create({
    data: {
      residentId: resident.id,
      hostelId: user.hostelId,
      requestedChanges: JSON.stringify(changes),
      requestReason,
    },
  });
  return { applied: false, request: serialize(request) };
}

export async function listOwnRequests(user: User) {
  const resident = await residentForUser(user);
  if (!resident) throw new ApiError(404, "Resident profile not found");
  const rows = await prisma.profileEditRequest.findMany({
    where: { residentId: resident.id },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const request of rows) {
    const data = {
      ...serialize(request, await reviewerName(request.reviewedBy)),
      requested_fields: Object.keys(parseChanges(request))
        .filter((field) => field in FIELD_LABELS)
        .map((field) => FIELD_LABELS[field as EditableField]),
    };
    out.push(data);
  }
  return out;
}

export async function listRequests(hostelId: number, status?: string | null) {
  if (status && !["pending", "approved", "rejected"].includes(status)) {
    throw new ApiError(400, "Invalid status filter");
  }
  const rows = await prisma.profileEditRequest.findMany({
    where: { hostelId, ...(status ? { status } : {}) },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const out = [];
  for (const request of rows) {
    const { resident, user } = await loadResidentUser(request.residentId);
    const changes = parseChanges(request);
    const data: Record<string, unknown> = {
      ...serialize(request, await reviewerName(request.reviewedBy)),
      full_name: user ? user.fullName : "",
      phone: user ? user.phone : "",
      requested_fields: Object.keys(changes)
        .filter((field) => field in FIELD_LABELS)
        .map((field) => FIELD_LABELS[field as EditableField]),
      ...(resident
        ? await accommodation(resident)
        : {
            building_name: null,
            portion_name: null,
            room_number: null,
            seat_label: null,
          }),
    };
    if (resident && user) {
      const current = currentValues(resident, user);
      data.stale = Object.entries(changes).every(
        ([field, value]) => current[field as EditableField] === value,
      );
    } else {
      data.stale = false;
    }
    out.push(data);
  }
  return out;
}

export async function getRequestDetail(hostelId: number, requestId: number) {
  const request = await prisma.profileEditRequest.findFirst({
    where: { id: requestId, hostelId },
  });
  if (!request) throw new ApiError(404, "Edit request not found");
  const { resident, user } = await loadResidentUser(request.residentId);
  if (!resident || !user) throw new ApiError(404, "Resident not found");

  const current = currentValues(resident, user);
  const rows = comparison(current, parseChanges(request));
  return {
    ...serialize(request, await reviewerName(request.reviewedBy)),
    full_name: user.fullName,
    phone: user.phone,
    father_name: resident.fatherName,
    guardian_name: resident.guardianName,
    guardian_phone: resident.guardianPhone,
    cnic_number: resident.cnicNumber,
    ...(await accommodation(resident)),
    comparison: rows,
    stale: rows.length > 0 ? rows.every((row) => row.stale) : false,
  };
}

async function lockRequest(
  tx: Prisma.TransactionClient,
  hostelId: number,
  requestId: number,
): Promise<ProfileEditRequest | null> {
  const rows = await tx.$queryRaw<Array<{ id: number }>>`
    SELECT id FROM profile_edit_requests
    WHERE id = ${requestId} AND hostel_id = ${hostelId}
    FOR UPDATE
  `;
  if (rows.length === 0) return null;
  return tx.profileEditRequest.findUnique({ where: { id: requestId } });
}

function uniqueViolationField(err: unknown): string {
  const target = (err as { meta?: { target?: unknown } })?.meta?.target;
  return Array.isArray(target) ? target.join(",") : String(target ?? "");
}

export async function approveRequest(
  hostelId: number,
  requestId: number,
  adminId: number,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const request = await lockRequest(tx, hostelId, requestId);
      if (!request) throw new ApiError(404, "Edit request not found");
      if (request.status !== "pending") {
        throw new ApiError(400, "Edit request is not pending");
      }
      const { resident, user } = await loadResidentUser(request.residentId, tx);
      if (!resident || !user || resident.hostelId !== hostelId) {
        throw new ApiError(404, "Resident not found");
      }

      const changes = parseChanges(request);
      for (const field of Object.keys(changes)) {
        if (!EDITABLE_FIELDS.has(field)) {
          throw new ApiError(400, `Field is not editable: ${field}`);
        }
      }
      if (
        "phone" in changes &&
        !PHONE_PATTERN.test(String(changes.phone ?? ""))
      ) {
        throw new ApiError(400, "Requested phone number is not valid");
      }
      if (
        "cnic_number" in changes &&
        !CNIC_PATTERN.test(String(changes.cnic_number ?? ""))
      ) {
        throw new ApiError(400, "Requested CNIC is not valid");
      }

      const current = currentValues(resident, user);
      const rows = comparison(current, changes);
      const fresh = rows.filter((row) => !row.stale);
      if (fresh.length === 0) {
        throw new ApiError(
          400,
          "All requested changes are already applied to the profile",
        );
      }

      if ("phone" in changes && changes.phone !== user.phone) {
        const existing = await tx.user.findFirst({
          where: { phone: String(changes.phone), id: { not: user.id } },
        });
        if (existing) throw new ApiError(400, "Phone already registered");
      }
      if ("cnic_number" in changes && changes.cnic_number !== resident.cnicNumber) {
        const existing = await tx.resident.findFirst({
          where: {
            cnicNumber: String(changes.cnic_number),
            id: { not: resident.id },
          },
        });
        if (existing) throw new ApiError(400, "CNIC already registered");
      }

      const values = Object.fromEntries(
        fresh.map((row) => [row.field, String(row.requested)]),
      ) as RequestedChanges;
      if (values.full_name !== undefined || values.phone !== undefined) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ...(values.full_name !== undefined
              ? { fullName: values.full_name }
              : {}),
            ...(values.phone !== undefined ? { phone: values.phone } : {}),
          },
        });
      }
      if (
        values.father_name !== undefined ||
        values.guardian_name !== undefined ||
        values.guardian_phone !== undefined ||
        values.cnic_number !== undefined
      ) {
        await tx.resident.update({
          where: { id: resident.id },
          data: {
            ...(values.father_name !== undefined
              ? { fatherName: values.father_name }
              : {}),
            ...(values.guardian_name !== undefined
              ? { guardianName: values.guardian_name }
              : {}),
            ...(values.guardian_phone !== undefined
              ? { guardianPhone: values.guardian_phone }
              : {}),
            ...(values.cnic_number !== undefined
              ? { cnicNumber: values.cnic_number }
              : {}),
          },
        });
      }

      const updated = await tx.profileEditRequest.update({
        where: { id: request.id },
        data: {
          status: "approved",
          reviewedBy: adminId,
          reviewedAt: new Date(),
        },
      });
      return {
        ...serialize(updated, await reviewerName(adminId, tx)),
        applied_fields: fresh.map((row) => row.label),
        skipped_fields: rows.filter((row) => row.stale).map((row) => row.label),
      };
    });
  } catch (err) {
    if ((err as { code?: string })?.code === "P2002") {
      const target = uniqueViolationField(err);
      if (target.includes("phone")) {
        throw new ApiError(400, "Phone already registered");
      }
      if (target.includes("cnic")) {
        throw new ApiError(400, "CNIC already registered");
      }
    }
    throw err;
  }
}

export async function rejectRequest(
  hostelId: number,
  requestId: number,
  adminId: number,
  reason: string,
) {
  return prisma.$transaction(async (tx) => {
    const request = await lockRequest(tx, hostelId, requestId);
    if (!request) throw new ApiError(404, "Edit request not found");
    if (request.status !== "pending") {
      throw new ApiError(400, "Edit request is not pending");
    }
    if (!reason || !reason.trim()) {
      throw new ApiError(400, "A rejection reason is required");
    }
    const updated = await tx.profileEditRequest.update({
      where: { id: request.id },
      data: {
        status: "rejected",
        reason: reason.trim(),
        reviewedBy: adminId,
        reviewedAt: new Date(),
      },
    });
    return serialize(updated, await reviewerName(adminId, tx));
  });
}
