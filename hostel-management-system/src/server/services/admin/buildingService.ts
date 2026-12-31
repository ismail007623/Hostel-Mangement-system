import { z } from "zod";
import type { Building, Prisma, Room, Seat } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { toISODate } from "@/server/dates";
import { listExtras } from "@/server/services/admin/extraChargeService";
import { getDashboard as getDashboardSnapshot } from "@/server/services/admin/dashboardService";

// Admin building / portion / room / seat business logic.
// Ported 1:1 from app/services/admin/building_service.py and
// app/schemas/admin/building.py. Response dictionaries keep the
// Python snake_case keys exactly.

export const buildingCreateSchema = z.object({
  name: z.string().min(1).max(200),
});

export const buildingUpdateSchema = z.object({
  name: z.string().min(1).max(200),
});

export const portionCreateSchema = z.object({
  name: z.string().min(1).max(200),
});

const nullableInt = (min?: number, max?: number) => {
  let schema = z.number().int();
  if (min !== undefined) schema = schema.min(min);
  if (max !== undefined) schema = schema.max(max);
  return schema.nullish().transform((value) => value ?? null);
};

const nullableString = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .nullish()
    .transform((value) => value ?? null);

export const roomCreateSchema = z.object({
  room_number: z.string().min(1).max(50),
  room_type: nullableString(1, 20),
  seat_count: nullableInt(1, 12),
  default_rent: nullableInt(0),
  portion_id: nullableInt(),
  has_ac: z.boolean().default(false),
  has_cooler: z.boolean().default(false),
  has_geyser: z.boolean().default(false),
});

export const roomCreateFlexibleSchema = z.object({
  room_number: z.string().min(1).max(50),
  room_type: nullableString(1, 20),
  seat_count: nullableInt(1, 12),
  default_rent: nullableInt(0),
  building_id: nullableInt(),
  portion_id: nullableInt(),
  has_ac: z.boolean().default(false),
  has_cooler: z.boolean().default(false),
  has_geyser: z.boolean().default(false),
});

export const roomUpdateSchema = z.object({
  room_number: nullableString(1, 50),
  room_type: nullableString(1, 20),
  seat_count: nullableInt(1, 12),
  default_rent: nullableInt(0),
  portion_id: nullableInt(),
  has_ac: z
    .boolean()
    .nullish()
    .transform((value) => value ?? null),
  has_cooler: z
    .boolean()
    .nullish()
    .transform((value) => value ?? null),
  has_geyser: z
    .boolean()
    .nullish()
    .transform((value) => value ?? null),
});

export type BuildingCreate = z.infer<typeof buildingCreateSchema>;
export type BuildingUpdate = z.infer<typeof buildingUpdateSchema>;
export type PortionCreate = z.infer<typeof portionCreateSchema>;
export type RoomCreate = z.infer<typeof roomCreateSchema>;
export type RoomCreateFlexible = z.infer<typeof roomCreateFlexibleSchema>;
export type RoomUpdate = z.infer<typeof roomUpdateSchema>;

export const buildingResponseSchema = z.object({
  id: z.number().int(),
  hostel_id: z.number().int(),
  name: z.string(),
});

export const roomResponseSchema = z.object({
  id: z.number().int(),
  building_id: z.number().int(),
  portion_id: z.number().int().nullable(),
  room_number: z.string(),
  room_type: z.string(),
});

export const seatResponseSchema = z.object({
  id: z.number().int(),
  room_id: z.number().int(),
  seat_label: z.string(),
  status: z.string(),
});

const ROOM_SEAT_COUNT: Record<string, number> = {
  "2-seater": 2,
  "3-seater": 3,
  "4-seater": 4,
};

type DbClient = Prisma.TransactionClient | typeof prisma;

function toDictBuilding(building: Building): Record<string, unknown> {
  return { id: building.id, hostel_id: building.hostelId, name: building.name };
}

function toDictRoom(room: Room): Record<string, unknown> {
  return {
    id: room.id,
    building_id: room.buildingId,
    portion_id: room.portionId,
    room_number: room.roomNumber,
    room_type: room.roomType,
    seat_count: room.seatCount,
    default_rent: room.defaultRent,
    has_ac: Boolean(room.hasAc),
    has_cooler: Boolean(room.hasCooler),
    has_geyser: Boolean(room.hasGeyser),
  };
}

/** Seats a room has: explicit seat_count wins, otherwise room_type. */
export function effectiveSeatCount(room: Room): number {
  if (room.seatCount) return room.seatCount;
  return ROOM_SEAT_COUNT[room.roomType] ?? 2;
}

function pageParams(page: number, pageSize: number): [number, number] {
  return [Math.max(1, page), Math.min(100, Math.max(1, pageSize))];
}

function paginated(
  items: Array<Record<string, unknown>>,
  total: number,
  page: number,
  pageSize: number,
): Record<string, unknown> {
  const [clampedPage, clampedPageSize] = pageParams(page, pageSize);
  const pages = total ? Math.ceil(total / clampedPageSize) : 0;
  return {
    items,
    total,
    page: clampedPage,
    page_size: clampedPageSize,
    pages,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

/**
 * Enriched cards for many rooms in 5 queries total (seats, residents
 * with user, extras groupBy, buildings) instead of 3 + 2-per-resident
 * queries per room.
 */
async function roomCards(rooms: Room[]): Promise<Array<Record<string, unknown>>> {
  if (rooms.length === 0) return [];
  const roomIds = rooms.map((room) => room.id);
  const buildingIds = [...new Set(rooms.map((room) => room.buildingId))];
  const [seats, buildings] = await Promise.all([
    prisma.seat.findMany({
      where: { roomId: { in: roomIds } },
      orderBy: { id: "asc" },
    }),
    prisma.building.findMany({
      where: { id: { in: buildingIds } },
      select: { id: true, name: true },
    }),
  ]);
  const buildingName = new Map(buildings.map((b) => [b.id, b.name]));
  const seatsByRoom = new Map<number, typeof seats>();
  for (const seat of seats) {
    const list = seatsByRoom.get(seat.roomId) ?? [];
    list.push(seat);
    seatsByRoom.set(seat.roomId, list);
  }
  const seatIds = seats.map((seat) => seat.id);
  const residentRows = seatIds.length
    ? await prisma.resident.findMany({
        where: { seatId: { in: seatIds } },
        include: { user: { select: { fullName: true, phone: true } } },
      })
    : [];
  const extrasGroups = residentRows.length
    ? await prisma.residentExtraCharge.groupBy({
        by: ["residentId"],
        where: { residentId: { in: residentRows.map((r) => r.id) }, isActive: true },
        _sum: { monthlyAmount: true },
      })
    : [];
  const extrasByResident = new Map(
    extrasGroups.map((g) => [g.residentId, g._sum.monthlyAmount ?? 0]),
  );
  const residentsBySeat = new Map<number, typeof residentRows>();
  for (const resident of residentRows) {
    if (resident.seatId === null) continue;
    const list = residentsBySeat.get(resident.seatId) ?? [];
    list.push(resident);
    residentsBySeat.set(resident.seatId, list);
  }

  return rooms.map((room) => {
    const roomSeats = seatsByRoom.get(room.id) ?? [];
    const residents: Array<Record<string, unknown>> = [];
    for (const seat of roomSeats) {
      for (const resident of residentsBySeat.get(seat.id) ?? []) {
        const extrasTotal = extrasByResident.get(resident.id) ?? 0;
        residents.push({
          id: resident.id,
          full_name: resident.user ? resident.user.fullName : "",
          phone: resident.user ? resident.user.phone : "",
          monthly_rent: resident.monthlyRent,
          extras_total: extrasTotal,
          monthly_total: resident.monthlyRent + extrasTotal,
          seat_id: resident.seatId,
        });
      }
    }
    return {
      ...toDictRoom(room),
      building_name: buildingName.get(room.buildingId) ?? null,
      total_seats: roomSeats.length,
      vacant_seats: roomSeats.filter((seat) => seat.status === "vacant").length,
      occupied_seats: roomSeats.filter((seat) => seat.status === "occupied").length,
      blocked_seats: roomSeats.filter((seat) => seat.status === "blocked").length,
      seat_statuses: roomSeats.map((seat) => seat.status),
      residents,
    };
  });
}

async function roomCard(room: Room): Promise<Record<string, unknown>> {
  return (await roomCards([room]))[0];
}

async function getBuilding(
  db: DbClient,
  hostelId: number,
  buildingId: number,
): Promise<Building | null> {
  return db.building.findFirst({ where: { id: buildingId, hostelId } });
}

/** Create a building in the admin's hostel. */
export async function createBuilding(
  hostelId: number,
  payload: BuildingCreate,
): Promise<Record<string, unknown>> {
  const existing = await prisma.building.findFirst({
    where: { hostelId, name: payload.name },
  });
  if (existing) throw new ApiError(400, "Building already exists");

  try {
    const building = await prisma.building.create({
      data: { hostelId, name: payload.name },
    });
    return toDictBuilding(building);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(400, "Building already exists");
    }
    throw error;
  }
}

/** List buildings in the hostel, paginated, with live seat counts. */
export async function listBuildings(
  hostelId: number,
  page = 1,
  pageSize = 20,
): Promise<Record<string, unknown>> {
  const [clampedPage, clampedPageSize] = pageParams(page, pageSize);
  const [total, rows] = await Promise.all([
    prisma.building.count({ where: { hostelId } }),
    prisma.building.findMany({
      where: { hostelId },
      orderBy: { id: "asc" },
      skip: (clampedPage - 1) * clampedPageSize,
      take: clampedPageSize,
    }),
  ]);
  const buildingIds = rows.map((b) => b.id);
  const rooms = buildingIds.length
    ? await prisma.room.findMany({
        where: { buildingId: { in: buildingIds } },
        select: { id: true, buildingId: true },
      })
    : [];
  const roomBuilding = new Map(rooms.map((r) => [r.id, r.buildingId]));
  const seatGroups = rooms.length
    ? await prisma.seat.groupBy({
        by: ["roomId", "status"],
        where: { roomId: { in: rooms.map((r) => r.id) } },
        _count: { _all: true },
      })
    : [];
  const counts = new Map<number, { total: number; vacant: number; occupied: number; blocked: number }>();
  for (const b of rows) counts.set(b.id, { total: 0, vacant: 0, occupied: 0, blocked: 0 });
  const roomCountByBuilding = new Map<number, number>();
  for (const room of rooms) {
    roomCountByBuilding.set(room.buildingId, (roomCountByBuilding.get(room.buildingId) ?? 0) + 1);
  }
  for (const group of seatGroups) {
    const buildingId = roomBuilding.get(group.roomId);
    if (buildingId === undefined) continue;
    const entry = counts.get(buildingId);
    if (!entry) continue;
    entry.total += group._count._all;
    if (group.status === "vacant") entry.vacant += group._count._all;
    else if (group.status === "occupied") entry.occupied += group._count._all;
    else if (group.status === "blocked") entry.blocked += group._count._all;
  }
  const out = rows.map((building) => {
    const entry = counts.get(building.id) ?? { total: 0, vacant: 0, occupied: 0, blocked: 0 };
    return {
      ...toDictBuilding(building),
      room_count: roomCountByBuilding.get(building.id) ?? 0,
      total_seats: entry.total,
      vacant_seats: entry.vacant,
      occupied_seats: entry.occupied,
      blocked_seats: entry.blocked,
    };
  });
  return paginated(out, total, clampedPage, clampedPageSize);
}

/** Rename a building. Duplicate names in the hostel are rejected. */
export async function updateBuilding(
  hostelId: number,
  buildingId: number,
  name: string,
): Promise<Record<string, unknown>> {
  const building = await getBuilding(prisma, hostelId, buildingId);
  if (!building) throw new ApiError(404, "Building not found");

  const duplicate = await prisma.building.findFirst({
    where: { hostelId, name, id: { not: buildingId } },
  });
  if (duplicate) throw new ApiError(400, "Building already exists");

  try {
    const updated = await prisma.building.update({
      where: { id: buildingId },
      data: { name },
    });
    return toDictBuilding(updated);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(400, "Building already exists");
    }
    throw error;
  }
}

/** Delete a building that has no rooms left. */
export async function deleteBuilding(
  hostelId: number,
  buildingId: number,
): Promise<Record<string, unknown>> {
  return prisma.$transaction(async (tx) => {
    const building = await getBuilding(tx, hostelId, buildingId);
    if (!building) throw new ApiError(404, "Building not found");

    const roomCount = await tx.room.count({ where: { buildingId } });
    if (roomCount > 0) {
      throw new ApiError(400, "Cannot delete a building that still has rooms");
    }
    await tx.portion.deleteMany({ where: { buildingId } });
    await tx.building.delete({ where: { id: buildingId } });
    return { id: buildingId, deleted: true };
  });
}

/** Delete a room with no occupied seats. */
export async function deleteRoom(
  hostelId: number,
  roomId: number,
): Promise<Record<string, unknown>> {
  return prisma.$transaction(async (tx) => {
    const room = await getRoomInHostel(tx, hostelId, roomId);
    if (!room) throw new ApiError(404, "Room not found");

    const seats = await tx.$queryRaw<
      Array<{ id: number; status: string }>
    >`SELECT id, status FROM seats WHERE room_id = ${room.id} FOR UPDATE`;
    if (seats.some((seat) => seat.status === "occupied")) {
      throw new ApiError(400, "Cannot delete a room that has residents in it");
    }
    await tx.seat.deleteMany({ where: { roomId: room.id } });
    await tx.room.delete({ where: { id: room.id } });
    return { id: roomId, deleted: true };
  });
}

interface LockedSeat {
  id: number;
  room_id: number;
  seat_label: string;
  status: string;
}

async function getSeatInHostelForUpdate(
  tx: Prisma.TransactionClient,
  hostelId: number,
  roomId: number,
  seatId: number,
): Promise<LockedSeat> {
  const room = await getRoomInHostel(tx, hostelId, roomId);
  if (!room) throw new ApiError(404, "Room not found");

  const rows = await tx.$queryRaw<LockedSeat[]>`
    SELECT id, room_id, seat_label, status
    FROM seats
    WHERE id = ${seatId} AND room_id = ${roomId}
    FOR UPDATE
  `;
  if (rows.length === 0) throw new ApiError(404, "Seat not found");
  return rows[0];
}

function seatDict(seat: Seat | LockedSeat): Record<string, unknown> {
  if ("roomId" in seat) {
    return {
      id: seat.id,
      room_id: seat.roomId,
      seat_label: seat.seatLabel,
      status: seat.status,
    };
  }
  return {
    id: seat.id,
    room_id: seat.room_id,
    seat_label: seat.seat_label,
    status: seat.status,
  };
}

/** Block a vacant seat. Occupied seats cannot be blocked. */
export async function blockSeat(
  hostelId: number,
  roomId: number,
  seatId: number,
): Promise<Record<string, unknown>> {
  return prisma.$transaction(async (tx) => {
    const seat = await getSeatInHostelForUpdate(tx, hostelId, roomId, seatId);
    if (seat.status === "occupied") {
      throw new ApiError(400, "Cannot block an occupied seat");
    }
    const updated = await tx.seat.update({
      where: { id: seat.id },
      data: { status: "blocked" },
    });
    return seatDict(updated);
  });
}

/** Unblock a blocked seat, making it vacant again. */
export async function unblockSeat(
  hostelId: number,
  roomId: number,
  seatId: number,
): Promise<Record<string, unknown>> {
  return prisma.$transaction(async (tx) => {
    const seat = await getSeatInHostelForUpdate(tx, hostelId, roomId, seatId);
    if (seat.status !== "blocked") {
      throw new ApiError(400, "Only a blocked seat can be unblocked");
    }
    const updated = await tx.seat.update({
      where: { id: seat.id },
      data: { status: "vacant" },
    });
    return seatDict(updated);
  });
}

/** Create a portion inside a building of this hostel. */
export async function createPortion(
  hostelId: number,
  buildingId: number,
  payload: PortionCreate,
): Promise<Record<string, unknown>> {
  const building = await getBuilding(prisma, hostelId, buildingId);
  if (!building) throw new ApiError(404, "Building not found");

  const existing = await prisma.portion.findFirst({
    where: { buildingId, name: payload.name },
  });
  if (existing) throw new ApiError(400, "Portion already exists");

  try {
    const portion = await prisma.portion.create({
      data: { buildingId, name: payload.name },
    });
    return { id: portion.id, building_id: portion.buildingId, name: portion.name };
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(400, "Portion already exists");
    }
    throw error;
  }
}

/** List portions of one building. */
export async function listPortions(
  hostelId: number,
  buildingId: number,
): Promise<Array<Record<string, unknown>>> {
  const building = await getBuilding(prisma, hostelId, buildingId);
  if (!building) throw new ApiError(404, "Building not found");

  const rows = await prisma.portion.findMany({ where: { buildingId } });
  return rows.map((row) => ({
    id: row.id,
    building_id: row.buildingId,
    name: row.name,
  }));
}

/** Create a room and auto-create its seats. */
export async function createRoom(
  hostelId: number,
  buildingId: number,
  payload: RoomCreate,
): Promise<Record<string, unknown>> {
  try {
    return await prisma.$transaction(async (tx) => {
      const building = await getBuilding(tx, hostelId, buildingId);
      if (!building) throw new ApiError(404, "Building not found");

      if (payload.portion_id !== null) {
        const portion = await tx.portion.findFirst({
          where: { id: payload.portion_id, buildingId },
        });
        if (!portion) throw new ApiError(404, "Portion not found");
      }

      const duplicate = await tx.room.findFirst({
        where: { buildingId, roomNumber: payload.room_number },
      });
      if (duplicate) {
        throw new ApiError(400, "Room number already exists in this building");
      }

      let count: number;
      let label: string;
      if (payload.seat_count !== null) {
        count = payload.seat_count;
        label = payload.room_type || `${payload.seat_count}-seater`;
      } else if (payload.room_type !== null && payload.room_type in ROOM_SEAT_COUNT) {
        count = ROOM_SEAT_COUNT[payload.room_type];
        label = payload.room_type;
      } else {
        throw new ApiError(400, "Seat count is required for this room type");
      }

      const room = await tx.room.create({
        data: {
          buildingId,
          portionId: payload.portion_id,
          roomNumber: payload.room_number,
          roomType: label,
          seatCount: payload.seat_count,
          defaultRent: payload.default_rent,
          hasAc: payload.has_ac,
          hasCooler: payload.has_cooler,
          hasGeyser: payload.has_geyser,
          seats: {
            create: Array.from({ length: count }, (_, index) => ({
              seatLabel: `Seat ${index + 1}`,
              status: "vacant",
            })),
          },
        },
      });
      return toDictRoom(room);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(400, "Room number already exists in this building");
    }
    throw error;
  }
}

/** List rooms of one building, paginated, as enriched room cards. */
export async function listRooms(
  hostelId: number,
  buildingId: number,
  page = 1,
  pageSize = 20,
): Promise<Record<string, unknown>> {
  const building = await getBuilding(prisma, hostelId, buildingId);
  if (!building) throw new ApiError(404, "Building not found");

  const [clampedPage, clampedPageSize] = pageParams(page, pageSize);
  const [total, rows] = await Promise.all([
    prisma.room.count({ where: { buildingId } }),
    prisma.room.findMany({
      where: { buildingId },
      orderBy: { id: "asc" },
      skip: (clampedPage - 1) * clampedPageSize,
      take: clampedPageSize,
    }),
  ]);
  const items = await roomCards(rows);
  return paginated(items, total, clampedPage, clampedPageSize);
}

/** List all rooms of the hostel, paginated, as room cards. */
export async function listAllRooms(
  hostelId: number,
  page = 1,
  pageSize = 20,
): Promise<Record<string, unknown>> {
  const [clampedPage, clampedPageSize] = pageParams(page, pageSize);
  const buildings = await prisma.building.findMany({
    where: { hostelId },
    select: { id: true },
  });
  const buildingIds = buildings.map((building) => building.id);
  if (buildingIds.length === 0) {
    return paginated([], 0, clampedPage, clampedPageSize);
  }

  const [total, rows] = await Promise.all([
    prisma.room.count({ where: { buildingId: { in: buildingIds } } }),
    prisma.room.findMany({
      where: { buildingId: { in: buildingIds } },
      orderBy: { id: "asc" },
      skip: (clampedPage - 1) * clampedPageSize,
      take: clampedPageSize,
    }),
  ]);
  const items = await roomCards(rows);
  return paginated(items, total, clampedPage, clampedPageSize);
}

/** Resolve the building for a room create with an optional building. */
export async function resolveBuildingForRoom(
  hostelId: number,
  buildingId: number | null,
): Promise<Building> {
  if (buildingId !== null) {
    const building = await getBuilding(prisma, hostelId, buildingId);
    if (!building) throw new ApiError(404, "Building not found");
    return building;
  }

  const buildings = await prisma.building.findMany({ where: { hostelId } });
  if (buildings.length === 1) return buildings[0];
  if (buildings.length === 0) {
    try {
      return await prisma.building.create({
        data: { hostelId, name: "Main Building" },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        const building = await prisma.building.findFirst({
          where: { hostelId, name: "Main Building" },
        });
        if (building) return building;
      }
      throw error;
    }
  }
  throw new ApiError(400, "Please pick a building — there is more than one");
}

/** Create a room, resolving an optional building. */
export async function createRoomFlexible(
  hostelId: number,
  payload: RoomCreateFlexible,
): Promise<Record<string, unknown>> {
  const building = await resolveBuildingForRoom(hostelId, payload.building_id);
  return createRoom(hostelId, building.id, {
    room_number: payload.room_number,
    room_type: payload.room_type,
    seat_count: payload.seat_count,
    default_rent: payload.default_rent,
    portion_id: payload.portion_id,
    has_ac: payload.has_ac,
    has_cooler: payload.has_cooler,
    has_geyser: payload.has_geyser,
  });
}

/** Edit a room's number / capacity / default rent / portion / facilities. */
export async function updateRoom(
  hostelId: number,
  roomId: number,
  payload: RoomUpdate,
): Promise<Record<string, unknown>> {
  let updatedRoom: Room;
  try {
    updatedRoom = await prisma.$transaction(async (tx) => {
      const room = await getRoomInHostel(tx, hostelId, roomId);
      if (!room) throw new ApiError(404, "Room not found");

      const data: Prisma.RoomUpdateInput = {};

      if (payload.room_number !== null && payload.room_number !== room.roomNumber) {
        const duplicate = await tx.room.findFirst({
          where: { buildingId: room.buildingId, roomNumber: payload.room_number },
        });
        if (duplicate) {
          throw new ApiError(400, "Room number already exists in this building");
        }
        data.roomNumber = payload.room_number;
      }

      if (payload.portion_id !== null) {
        const portion = await tx.portion.findFirst({
          where: { id: payload.portion_id, buildingId: room.buildingId },
        });
        if (!portion) throw new ApiError(404, "Portion not found");
        data.portion = { connect: { id: payload.portion_id } };
      }

      if (payload.default_rent !== null) data.defaultRent = payload.default_rent;
      if (payload.has_ac !== null) data.hasAc = payload.has_ac;
      if (payload.has_cooler !== null) data.hasCooler = payload.has_cooler;
      if (payload.has_geyser !== null) data.hasGeyser = payload.has_geyser;

      if (payload.seat_count !== null || payload.room_type !== null) {
        let newCount: number;
        if (payload.seat_count !== null) {
          newCount = payload.seat_count;
          data.roomType = payload.room_type || `${payload.seat_count}-seater`;
          data.seatCount = payload.seat_count;
        } else if (payload.room_type !== null && payload.room_type in ROOM_SEAT_COUNT) {
          newCount = ROOM_SEAT_COUNT[payload.room_type];
          data.roomType = payload.room_type;
          data.seatCount = null;
        } else {
          throw new ApiError(400, "Seat count is required for this room type");
        }

        const seats = await tx.$queryRaw<
          Array<{ id: number; status: string }>
        >`SELECT id, status FROM seats WHERE room_id = ${room.id} ORDER BY id ASC FOR UPDATE`;

        if (newCount > seats.length) {
          await tx.seat.createMany({
            data: Array.from(
              { length: newCount - seats.length },
              (_, index) => ({
                roomId: room.id,
                seatLabel: `Seat ${seats.length + index + 1}`,
                status: "vacant",
              }),
            ),
          });
        } else if (newCount < seats.length) {
          const extra = seats.slice(newCount);
          if (extra.some((seat) => seat.status === "occupied")) {
            throw new ApiError(
              400,
              "Cannot shrink the room — a resident occupies a seat that would be removed",
            );
          }
          await tx.seat.deleteMany({
            where: { id: { in: extra.map((seat) => seat.id) } },
          });
        }
      }

      return tx.room.update({ where: { id: room.id }, data });
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError(400, "Room number already exists in this building");
    }
    throw error;
  }

  return roomCard(updatedRoom);
}

/** Return one room card plus its seats and each resident's extras. */
export async function getRoomDetail(
  hostelId: number,
  roomId: number,
): Promise<Record<string, unknown>> {
  const room = await getRoomInHostel(prisma, hostelId, roomId);
  if (!room) throw new ApiError(404, "Room not found");

  const card = await roomCard(room);
  const seats = await prisma.seat.findMany({ where: { roomId } });
  card.seats = seats.map((seat) => seatDict(seat));

  const residents = card.residents as Array<Record<string, unknown>>;
  await Promise.all(
    residents.map(async (resident) => {
      resident.extras = await listExtras(hostelId, resident.id as number);
    }),
  );
  return card;
}

async function getRoomInHostel(
  db: DbClient,
  hostelId: number,
  roomId: number,
): Promise<Room | null> {
  const room = await db.room.findUnique({ where: { id: roomId } });
  if (!room) return null;
  const building = await db.building.findUnique({
    where: { id: room.buildingId },
  });
  if (!building || building.hostelId !== hostelId) return null;
  return room;
}

/** List seats of one room in this hostel. */
export async function listSeats(
  hostelId: number,
  roomId: number,
): Promise<Array<Record<string, unknown>>> {
  const room = await getRoomInHostel(prisma, hostelId, roomId);
  if (!room) throw new ApiError(404, "Room not found");

  const rows = await prisma.seat.findMany({ where: { roomId } });
  return rows.map((seat) => seatDict(seat));
}

/** Dashboard counts, delegated to dashboardService. */
export async function getDashboard(
  hostelId: number,
): Promise<Record<string, unknown>> {
  return getDashboardSnapshot(hostelId);
}

/** List residents living in one room. */
export async function listRoomResidents(
  hostelId: number,
  roomId: number,
): Promise<Array<Record<string, unknown>>> {
  const room = await getRoomInHostel(prisma, hostelId, roomId);
  if (!room) throw new ApiError(404, "Room not found");

  const seats = await prisma.seat.findMany({
    where: { roomId },
    select: { id: true },
  });
  const seatIds = seats.map((seat) => seat.id);
  const residents =
    seatIds.length > 0
      ? await prisma.resident.findMany({
          where: { seatId: { in: seatIds } },
          include: { user: { select: { fullName: true, phone: true } } },
        })
      : [];

  const out: Array<Record<string, unknown>> = [];
  for (const resident of residents) {
    const user = resident.user;
    out.push({
      id: resident.id,
      full_name: user ? user.fullName : "",
      phone: user ? user.phone : "",
      monthly_rent: resident.monthlyRent,
      security_paid: resident.securityPaid,
      start_date: toISODate(resident.startDate),
      status: resident.status,
      seat_id: resident.seatId,
    });
  }
  return out;
}
