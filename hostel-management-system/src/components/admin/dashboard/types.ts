/** Shared types for the admin dashboard (live API shapes). */

export interface DashboardPeriod {
  from: string;
  to: string;
  label: string;
}

export interface DashboardData {
  total_residents: number;
  total_seats: number;
  vacant_seats: number;
  occupied_seats: number;
  total_buildings: number;
  total_rooms: number;
  paid_this_month: number;
  paid_amount_this_month: number;
  due_count: number;
  overdue_count: number;
  new_residents_this_month: number;
  departed_residents_this_month: number;
  occupancy_rate: number | null;
  period: DashboardPeriod;
  total_expected: number;
  collected: number;
  pending: number;
  overdue: number;
  pending_applications_count: number;
  pending_payments_count: number;
  pending_edit_requests_count: number;
}

export interface MonthPoint {
  key: string;
  label: string;
  new_residents: number;
  departed_residents: number;
  rent_collected: number;
}

export type ActivityType = "resident_joined" | "resident_departed" | "payment_approved";

export interface ActivityItem {
  id: string;
  type: ActivityType | string;
  title: string;
  detail: string;
  at: string;
  href: string;
}
