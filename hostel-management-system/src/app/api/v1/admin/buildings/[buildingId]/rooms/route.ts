// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { ZodError } from "zod";
import { requireAdmin } from "@/server/auth";
import { ApiError, handle, ok, parseBody } from "@/server/envelope";
import {
  createRoom,
  listRooms,
  roomCreateSchema,
} from "@/server/services/admin/buildingService";

function pathInt(value: string): number {
  if (!/^\d+$/.test(value)) throw new ApiError(404, "Not Found");
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new ApiError(404, "Not Found");
  return parsed;
}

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

function mapError(
  error: unknown,
  failure: string,
  lookupMessage: string,
  valueMessage?: string,
): never {
  if (error instanceof ZodError) throw error;
  if (error instanceof ApiError && error.status === 404) {
    throw new ApiError(404, lookupMessage);
  }
  if (error instanceof ApiError && error.status === 400 && valueMessage) {
    throw new ApiError(400, valueMessage);
  }
  console.error(`${failure}:`, error);
  throw new ApiError(500, failure);
}

export const POST = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  const payload = await parseBody(req, roomCreateSchema);
  try {
    const data = await createRoom(currentUser.hostelId, buildingId, payload);
    return ok(data, "Room created successfully", 201);
  } catch (error) {
    return mapError(
      error,
      "Failed to create room",
      "Building or portion not found",
      "Room number already exists in this building",
    );
  }
});

export const GET = handle(async (req, ctx) => {
  const currentUser = await requireAdmin(req);
  const buildingId = pathInt(ctx.params.buildingId);
  const page = queryInt(req, "page", 1, 1);
  const pageSize = queryInt(req, "page_size", 20, 1, 100);
  try {
    const data = await listRooms(currentUser.hostelId, buildingId, page, pageSize);
    return ok(data, "Rooms fetched successfully");
  } catch (error) {
    return mapError(error, "Failed to fetch rooms", "Building not found");
  }
});
