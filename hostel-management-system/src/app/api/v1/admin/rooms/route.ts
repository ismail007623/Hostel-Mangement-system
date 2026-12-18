// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  createRoomFlexible,
  listAllRooms,
  roomCreateFlexibleSchema,
} from "@/server/services/admin/buildingService";

function queryInt(
  req: Request,
  name: string,
  defaultValue: number,
  min: number,
  max?: number,
): number {
  const raw = new URL(req.url).searchParams.get(name);
  if (raw === null) return defaultValue;
  if (!/^[+-]?\d+$/.test(raw)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [{ field: `query.${name}`, message: "Input should be a valid integer" }],
    });
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || (max !== undefined && value > max)) {
    throw new ApiError(422, "Invalid data, please check fields", {
      errors: [
        {
          field: `query.${name}`,
          message:
            value < min
              ? `Input should be greater than or equal to ${min}`
              : `Input should be less than or equal to ${max}`,
        },
      ],
    });
  }
  return value;
}

export const POST = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const payload = await parseBody(req, roomCreateFlexibleSchema);
  try {
    const data = await createRoomFlexible(currentUser.hostelId, payload);
    return ok(data, "Room created successfully", 201);
  } catch (error) {
    if (error instanceof ZodError) throw error;
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError(404, "Building or portion not found");
    }
    if (error instanceof ApiError && error.status === 400) {
      throw new ApiError(
        400,
        error.message.includes("pick a building")
          ? error.message
          : "Room number already exists in this building",
      );
    }
    console.error("Failed to create room:", error);
    throw new ApiError(500, "Failed to create room");
  }
});

export const GET = handle(async (req) => {
  const currentUser = await requireAdmin(req);
  const page = queryInt(req, "page", 1, 1);
  const pageSize = queryInt(req, "page_size", 20, 1, 100);
  try {
    const data = await listAllRooms(currentUser.hostelId, page, pageSize);
    return ok(data, "Rooms fetched successfully");
  } catch (error) {
    if (error instanceof ZodError) throw error;
    console.error("Failed to fetch rooms:", error);
    throw new ApiError(500, "Failed to fetch rooms");
  }
});
