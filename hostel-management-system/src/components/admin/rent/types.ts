export interface CycleRow {
  id: number;
  resident_id: number;
  start_date: string;
  due_date: string;
  final_deadline: string;
  grace_days: number;
  total_amount: number;
  base_amount: number;
  extras_amount: number;
  adjustments_amount: number;
  adjusted_total: number;
  paid_amount: number;
  remaining: number;
  status: string;
  payment_status: string;
  timing_status: string;
  is_overdue: boolean;
  is_partial: boolean;
  display_status: string;
}

export interface AdjustmentRow {
  id: number;
  kind: string;
  amount: number;
  reason: string;
  effective_date: string;
  created_by: string | null;
  created_at: string | null;
}

export interface PaymentRow {
  id: number;
  amount: number;
  method: string;
  payment_date: string | null;
  status: string;
  reject_reason: string | null;
  created_at: string | null;
}

export type LedgerCycle = CycleRow & { adjustments: AdjustmentRow[]; payments: PaymentRow[] };

export interface OverviewRow {
  resident_id: number;
  full_name: string;
  phone: string;
  resident_status: string;
  security_paid: number;
  building_name: string | null;
  building_id: number | null;
  portion_name: string | null;
  room_number: string | null;
  room_id: number | null;
  seat_label: string | null;
  cycles: CycleRow[];
  open_cycles_count: number;
  total_payable: number;
  total_paid: number;
  total_outstanding: number;
  earliest_due_date: string | null;
  latest_due_date: string | null;
  worst_timing: string;
  has_partial: boolean;
  whatsapp_url: string | null;
}

export interface Summary {
  period: { from: string; to: string };
  total_expected: number;
  collected: number;
  outstanding: number;
  overdue: number;
  cycles_count: number;
  residents_count: number;
  overdue_cycles_count: number;
}

export interface Ledger {
  resident_id: number;
  full_name: string;
  phone: string;
  guardian_phone: string | null;
  resident_status: string;
  start_date: string;
  monthly_rent: number;
  security_paid: number;
  building_name: string | null;
  room_number: string | null;
  seat_label: string | null;
  cycles: LedgerCycle[];
  total_expected: number;
  total_paid: number;
  total_outstanding: number;
  previous_unpaid: number;
  open_cycles_count: number;
}

export const PAGE_SIZE = 10;

export type RentFilter = "all" | "open" | "overdue" | "partial" | "paid" | "upcoming";

export const RENT_FILTERS: { value: RentFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Outstanding" },
  { value: "overdue", label: "Overdue" },
  { value: "partial", label: "Partially paid" },
  { value: "paid", label: "Paid" },
  { value: "upcoming", label: "Upcoming" },
];

export function monthBounds(d: Date): [string, string] {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function reminderText(row: OverviewRow): string {
  return (
    `Assalam-o-Alaikum ${row.full_name}, aapka hostel rent Rs ${row.total_outstanding} due hai, ` +
    `due date ${row.earliest_due_date ?? ""} hai. Please jald pay kar dein.`
  );
}

export function matchesRentFilter(r: OverviewRow, rentFilter: RentFilter): boolean {
  if (rentFilter === "open") return r.total_outstanding > 0;
  if (rentFilter === "overdue") return r.total_outstanding > 0 && r.worst_timing === "overdue";
  if (rentFilter === "partial") return r.has_partial;
  if (rentFilter === "paid") return r.total_outstanding === 0;
  if (rentFilter === "upcoming") return r.total_outstanding > 0 && r.worst_timing === "upcoming";
  return true;
}

export function residentStatusLabel(status: string): string {
  if (status === "active") return "Active";
  if (status === "on_notice") return "On Notice";
  if (status === "checked_out") return "Checked Out";
  return status;
}
