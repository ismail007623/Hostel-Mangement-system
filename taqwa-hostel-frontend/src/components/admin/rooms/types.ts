import type { ExtraCharge } from "@/components/ExtraCharges";

export interface RoomResident {
  id: number;
  full_name: string;
  phone: string;
  monthly_rent: number;
  extras_total: number;
  monthly_total: number;
  seat_id: number | null;
}

export interface RoomCard {
  id: number;
  building_id: number;
  portion_id: number | null;
  room_number: string;
  room_type: string;
  seat_count: number | null;
  default_rent: number | null;
  has_ac: boolean;
  has_cooler: boolean;
  has_geyser: boolean;
  building_name: string | null;
  total_seats: number;
  vacant_seats: number;
  occupied_seats: number;
  blocked_seats: number;
  seat_statuses: string[];
  residents: RoomResident[];
}

export interface Seat {
  id: number;
  room_id: number;
  seat_label: string;
  status: string;
}

export interface RoomDetail extends RoomCard {
  seats: Seat[];
  residents: (RoomResident & { extras?: ExtraCharge[] })[];
}

export type AvailabilityFilter = "all" | "vacant" | "full";
export type FacilityFilter = "all" | "ac" | "cooler" | "geyser";
export type RoomSort = "number" | "occupancy" | "vacant";

export const FACILITY_LABELS: Record<Exclude<FacilityFilter, "all">, string> = {
  ac: "AC",
  cooler: "Cooler",
  geyser: "Geyser",
};

export function occupancy(room: RoomCard): { status: string; label: string } {
  if (room.vacant_seats === room.total_seats) return { status: "vacant", label: "Vacant" };
  if (room.vacant_seats === 0) return { status: "occupied", label: "Full" };
  return { status: "active", label: "Partly occupied" };
}

export function occupancyPct(room: Pick<RoomCard, "occupied_seats" | "total_seats">): number {
  if (!room.total_seats) return 0;
  return Math.round((room.occupied_seats / room.total_seats) * 100);
}
