export interface ResidentRow {
  id: number;
  full_name: string;
  phone: string;
  cnic_number?: string;
  monthly_rent: number;
  extras_total?: number;
  monthly_total?: number;
  security_paid: number;
  start_date: string;
  next_due_date: string;
  status: string;
  seat_id: number | null;
  building_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
}

export interface Building {
  id: number;
  name: string;
}

export interface Room {
  id: number;
  room_number: string;
  room_type: string;
  default_rent?: number | null;
}

export interface RoomEx extends Room {
  buildingId: number;
  buildingName: string;
}

export interface Seat {
  id: number;
  seat_label: string;
  status: string;
}

export interface SeatLocation {
  building: string;
  room: string;
  seat: string;
  buildingId: number;
  roomId: number;
}

export const EMPTY_FORM = {
  full_name: "",
  father_name: "",
  phone: "",
  guardian_phone: "",
  cnic_number: "",
  password: "",
  start_date: new Date().toISOString().slice(0, 10),
  monthly_rent: 8000,
  security_paid: 0,
};

export type ResidentForm = typeof EMPTY_FORM;

export const PHONE_RE = /^03\d{9}$/;
export const CNIC_RE = /^\d{5}-\d{7}-\d$/;

export const WIZARD_STEPS = ["Personal information", "Accommodation", "Rent & charges"] as const;

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function formatAccommodation(loc?: SeatLocation | null): string {
  if (!loc) return "—";
  return [loc.building, loc.room ? `Room ${loc.room}` : "", loc.seat].filter(Boolean).join(" · ");
}

/** Mask phone to 03XXXXXXXXX digits only. */
export function maskPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "").slice(0, 13);
}

/** Mask CNIC as 12345-1234567-1 while typing. */
export function maskCnic(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export function statusLabel(status: string): string {
  return status.replaceAll("_", " ");
}
