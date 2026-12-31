export interface Application {
  id: number;
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number: string;
  start_date: string;
  monthly_rent: number;
  security_paid: number;
  preferred_room_type: string | null;
  status: string;
  reject_reason: string | null;
  source: string;
  created_at: string | null;
  reviewed_at: string | null;
  resident_id: number | null;
}

export interface Invite {
  id: number;
  phone: string;
  full_name: string | null;
  created_at: string | null;
  expires_at: string | null;
  expired: boolean;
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

export interface Seat {
  id: number;
  seat_label: string;
  status: string;
}

export type StatusTab = "all" | "pending" | "approved" | "rejected";

export const TABS: { value: StatusTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

export const PAGE_SIZE = 10;

export const PHONE_RE = /^03\d{9}$/;

export function maskPhone(raw: string): string {
  return raw.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "").slice(0, 13);
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}
