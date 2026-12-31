export interface Cycle {
  id: number;
  start_date: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  remaining: number;
  status: string;
  display_status?: string;
}

export interface Payment {
  id: number;
  reference: string | null;
  resident_id: number;
  full_name: string;
  phone: string;
  rent_cycle_id: number | null;
  amount: number;
  method: string;
  method_detail: string | null;
  screenshot_url: string | null;
  has_proof: boolean;
  payment_date: string | null;
  status: string;
  reject_reason: string | null;
  source: string | null;
  transaction_ref: string | null;
  remarks: string | null;
  balance_after: number | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  created_at: string | null;
  building_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
  cycle?: Cycle;
}

export interface Summary {
  period: { from: string; to: string };
  total_collected: number;
  approved_count: number;
  approved_amount: number;
  pending_count: number;
  pending_amount: number;
  rejected_count: number;
  rejected_amount: number;
  reversed_count: number;
  reversed_amount: number;
  payments_count: number;
}

export interface LedgerCycle extends Cycle {
  base_amount: number | null;
  extras_amount: number | null;
}

export interface ResidentRow {
  id: number;
  full_name: string;
  phone: string;
  room_number?: string | null;
  seat_label?: string | null;
}

export const METHODS = ["JazzCash", "Easypaisa", "Bank", "Cash", "Other"];
export const STATUSES = ["all", "pending", "approved", "rejected", "reversed"] as const;
export type StatusFilter = (typeof STATUSES)[number];
export const DIGITAL_METHODS = ["JazzCash", "Easypaisa", "Bank"];
export const PAGE_SIZE = 10;

export function validStatus(v: string | null): StatusFilter | null {
  return v !== null && (STATUSES as readonly string[]).includes(v) ? (v as StatusFilter) : null;
}

export function monthRange(d: Date): { from: string; to: string } {
  const from = new Date(d.getFullYear(), d.getMonth(), 1);
  const to = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return { from: iso(from), to: iso(to) };
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

export function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}
