import { z } from "zod";
import { prisma } from "@/server/db";
import { toISODate, today } from "@/server/dates";
import { getRentCounts } from "@/server/services/admin/paymentService";
import { getRentSummary } from "@/server/services/resident/rentService";

// Admin dashboard aggregation: KPIs, monthly series, recent activity.
// Ported 1:1 from app/services/admin/dashboard_service.py and
// app/schemas/admin/dashboard.py. Response keys stay snake_case.

export const dashboardPeriodSchema = z.object({
  from: z.string(),
  to: z.string(),
  label: z.string(),
});

export const dashboardResponseSchema = z.object({
  total_residents: z.number().int(),
  total_seats: z.number().int(),
  vacant_seats: z.number().int(),
  occupied_seats: z.number().int(),
  total_buildings: z.number().int(),
  total_rooms: z.number().int(),
  paid_this_month: z.number().int(),
  paid_amount_this_month: z.number().int(),
  due_count: z.number().int(),
  overdue_count: z.number().int(),
  new_residents_this_month: z.number().int(),
  departed_residents_this_month: z.number().int(),
  occupancy_rate: z.number().int().nullable(),
  period: dashboardPeriodSchema,
  total_expected: z.number().int(),
  collected: z.number().int(),
  pending: z.number().int(),
  overdue: z.number().int(),
  pending_applications_count: z.number().int(),
  pending_payments_count: z.number().int(),
  pending_edit_requests_count: z.number().int(),
});

export const monthlySeriesPointSchema = z.object({
  key: z.string(),
  label: z.string(),
  new_residents: z.number().int(),
  departed_residents: z.number().int(),
  rent_collected: z.number().int(),
});

export const monthlySeriesResponseSchema = z.object({
  months: z.array(monthlySeriesPointSchema),
});

export const activityItemSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string(),
  detail: z.string(),
  at: z.string(),
  href: z.string(),
});

export const recentActivityResponseSchema = z.object({
  items: z.array(activityItemSchema),
});

export type DashboardPeriod = z.infer<typeof dashboardPeriodSchema>;
export type DashboardResponse = z.infer<typeof dashboardResponseSchema>;
export type MonthlySeriesPoint = z.infer<typeof monthlySeriesPointSchema>;
export type MonthlySeriesResponse = z.infer<typeof monthlySeriesResponseSchema>;
export type ActivityItem = z.infer<typeof activityItemSchema>;
export type RecentActivityResponse = z.infer<typeof recentActivityResponseSchema>;

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function utcDate(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}

function monthBounds(current: Date): [Date, Date] {
  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  return [utcDate(year, month, 1), utcDate(year, month + 1, 0)];
}

function periodLabel(start: Date): string {
  return `${MONTH_LABELS[start.getUTCMonth()]} ${start.getUTCFullYear()}`;
}

function monthKeys(
  months: number,
  current: Date,
): Array<{ key: string; label: string; start: Date; end: Date }> {
  const keys: Array<{ key: string; label: string; start: Date; end: Date }> = [];
  let year = current.getUTCFullYear();
  let month = current.getUTCMonth() + 1;
  for (let i = 0; i < months; i += 1) {
    const start = utcDate(year, month - 1, 1);
    const end = utcDate(year, month, 0);
    keys.push({
      key: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}`,
      label: MONTH_LABELS[month - 1],
      start,
      end,
    });
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  keys.reverse();
  return keys;
}

/** Python round(): ties go to the even integer. */
function pythonRound(value: number): number {
  const floor = Math.floor(value);
  const fraction = value - floor;
  if (fraction < 0.5) return floor;
  if (fraction > 0.5) return floor + 1;
  return floor % 2 === 0 ? floor : floor + 1;
}

/**
 * Python datetime.isoformat() shape for a UTC datetime:
 * 2026-12-17T00:00:00+00:00 (fraction only when non-zero).
 */
function pythonIsoformat(date: Date): string {
  const iso = date.toISOString();
  const [base, fractionWithZ] = iso.split(".");
  const fraction = (fractionWithZ ?? "").replace(/Z$/, "").replace(/0+$/, "");
  return fraction ? `${base}.${fraction}+00:00` : `${base}+00:00`;
}

function dateAtMidnightUtc(date: Date): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function asRecord(value: unknown): Record<string, unknown> {
  return value as Record<string, unknown>;
}

function intValue(value: unknown): number {
  return Number(value || 0);
}

/** Return full dashboard counts, finance KPIs, and pending attention. */
export async function getDashboard(hostelId: number): Promise<DashboardResponse> {
  const current = today();
  const [monthStart, monthEnd] = monthBounds(current);

  // All independent counts in parallel; seats via one groupBy through
  // the room->building relation instead of building/room/seat id chains.
  const [
    totalResidents,
    totalBuildings,
    totalRooms,
    seatGroups,
    newResidentsThisMonth,
    departedResidentsThisMonth,
    pendingApplicationsCount,
    pendingPaymentsCount,
    pendingEditRequestsCount,
  ] = await Promise.all([
    prisma.resident.count({ where: { hostelId, status: "active" } }),
    prisma.building.count({ where: { hostelId } }),
    prisma.room.count({ where: { building: { hostelId } } }),
    prisma.seat.groupBy({
      by: ["status"],
      where: { room: { building: { hostelId } } },
      _count: { _all: true },
    }),
    prisma.resident.count({
      where: { hostelId, startDate: { gte: monthStart, lte: monthEnd } },
    }),
    prisma.resident.count({
      where: {
        hostelId,
        status: "checked_out",
        checkoutDate: { gte: monthStart, lte: monthEnd },
      },
    }),
    // Invite placeholders (cnicNumber "") are not real applications;
    // listApplications excludes them, so the count must too.
    prisma.application.count({
      where: { hostelId, status: "pending", cnicNumber: { not: "" } },
    }),
    prisma.payment.count({ where: { hostelId, status: "pending" } }),
    prisma.profileEditRequest.count({ where: { hostelId, status: "pending" } }),
  ]);

  const seatCount = (status: string) =>
    seatGroups.find((g) => g.status === status)?._count._all ?? 0;
  const totalSeats = seatGroups.reduce((sum, g) => sum + g._count._all, 0);
  const vacant = seatCount("vacant");
  const occupied = seatCount("occupied");
  const occupancyRate = totalSeats
    ? pythonRound((occupied / totalSeats) * 100)
    : null;

  // Order matches Python: rent counts first, then the rent summary
  // (whose cycle catch-up can create cycles for the summary).
  const rentCounts = asRecord(await getRentCounts(hostelId));
  const rentSummary = asRecord(
    await getRentSummary(hostelId, monthStart, monthEnd),
  );
  const outstanding = intValue(rentSummary.outstanding);
  const overdue = intValue(rentSummary.overdue);
  const pending = Math.max(0, outstanding - overdue);

  return {
    total_residents: totalResidents,
    total_seats: totalSeats,
    vacant_seats: vacant,
    occupied_seats: occupied,
    total_buildings: totalBuildings,
    total_rooms: totalRooms,
    paid_this_month: intValue(rentCounts.paid_this_month),
    paid_amount_this_month: intValue(rentCounts.paid_amount_this_month),
    due_count: intValue(rentCounts.due_count),
    overdue_count: intValue(rentCounts.overdue_count),
    new_residents_this_month: newResidentsThisMonth,
    departed_residents_this_month: departedResidentsThisMonth,
    occupancy_rate: occupancyRate,
    period: {
      from: toISODate(monthStart),
      to: toISODate(monthEnd),
      label: periodLabel(monthStart),
    },
    total_expected: intValue(rentSummary.total_expected),
    collected: intValue(rentSummary.collected),
    pending,
    overdue,
    pending_applications_count: pendingApplicationsCount,
    pending_payments_count: pendingPaymentsCount,
    pending_edit_requests_count: pendingEditRequestsCount,
  };
}

/** Last N months of new/departed residents and rent collected. */
export async function getMonthlySeries(
  hostelId: number,
  months = 6,
): Promise<MonthlySeriesResponse> {
  const clampedMonths = Math.max(1, Math.min(24, months));
  const window = monthKeys(clampedMonths, today());
  const seriesStart = window[0].start;

  const [joinRows, departureRows, payments] = await Promise.all([
    prisma.resident.findMany({
      where: { hostelId, startDate: { gte: seriesStart } },
      select: { startDate: true },
    }),
    prisma.resident.findMany({
      where: {
        hostelId,
        status: "checked_out",
        checkoutDate: { not: null, gte: seriesStart },
      },
      select: { checkoutDate: true },
    }),
    // Only payments that can fall in the window (paidOn = paymentDate,
    // falling back to createdAt date) and only needed fields.
    prisma.payment.findMany({
      where: {
        hostelId,
        status: "approved",
        OR: [
          { paymentDate: { gte: seriesStart } },
          { paymentDate: null, createdAt: { gte: seriesStart } },
        ],
      },
      select: { amount: true, paymentDate: true, createdAt: true },
    }),
  ]);
  const joins = joinRows.map((row) => row.startDate);
  const departures = departureRows
    .map((row) => row.checkoutDate)
    .filter((date): date is Date => date !== null);

  const points: MonthlySeriesPoint[] = window.map(({ key, label, start, end }) => {
    const newCount = joins.filter((date) => date >= start && date <= end).length;
    const departedCount = departures.filter(
      (date) => date >= start && date <= end,
    ).length;
    let rentCollected = 0;
    for (const payment of payments) {
      const paidOn =
        payment.paymentDate ??
        (payment.createdAt ? dateAtMidnightUtc(payment.createdAt) : null);
      if (paidOn !== null && paidOn >= start && paidOn <= end) {
        rentCollected += payment.amount || 0;
      }
    }
    return {
      key,
      label,
      new_residents: newCount,
      departed_residents: departedCount,
      rent_collected: rentCollected,
    };
  });

  return { months: points };
}

/** Merge recent joins, departures, and approved payments. */
export async function getRecentActivity(
  hostelId: number,
  limit = 10,
): Promise<RecentActivityResponse> {
  const clampedLimit = Math.max(1, Math.min(50, limit));
  const fetchN = Math.max(clampedLimit, 20);

  const [joinRows, departRows, paymentRows] = await Promise.all([
    prisma.resident.findMany({
      where: { hostelId },
      select: {
        id: true,
        startDate: true,
        checkoutDate: true,
        user: { select: { fullName: true } },
      },
      orderBy: [{ startDate: "desc" }, { id: "desc" }],
      take: fetchN,
    }),
    prisma.resident.findMany({
      where: {
        hostelId,
        status: "checked_out",
        checkoutDate: { not: null },
      },
      select: {
        id: true,
        startDate: true,
        checkoutDate: true,
        user: { select: { fullName: true } },
      },
      orderBy: [{ checkoutDate: "desc" }, { id: "desc" }],
      take: fetchN,
    }),
    prisma.payment.findMany({
      where: { hostelId, status: "approved" },
      select: {
        id: true,
        amount: true,
        paymentDate: true,
        createdAt: true,
        resident: { select: { user: { select: { fullName: true } } } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: fetchN,
    }),
  ]);

  const items: ActivityItem[] = [];

  for (const resident of joinRows) {
    const at = dateAtMidnightUtc(resident.startDate);
    items.push({
      id: `join-${resident.id}`,
      type: "resident_joined",
      title: `New resident joined: ${resident.user.fullName}`,
      detail: `Started ${toISODate(resident.startDate)}`,
      at: pythonIsoformat(at),
      href: "/admin/residents",
    });
  }

  for (const resident of departRows) {
    if (!resident.checkoutDate) continue;
    const at = dateAtMidnightUtc(resident.checkoutDate);
    items.push({
      id: `depart-${resident.id}`,
      type: "resident_departed",
      title: `Resident departed: ${resident.user.fullName}`,
      detail: `Checked out ${toISODate(resident.checkoutDate)}`,
      at: pythonIsoformat(at),
      href: "/admin/residents",
    });
  }

  for (const payment of paymentRows) {
    const paidOn =
      payment.paymentDate ??
      (payment.createdAt ? dateAtMidnightUtc(payment.createdAt) : null);
    let atDate: Date | null = payment.createdAt;
    if (!atDate && paidOn) atDate = dateAtMidnightUtc(paidOn);
    if (!atDate) continue;

    const amount = payment.amount || 0;
    items.push({
      id: `pay-${payment.id}`,
      type: "payment_approved",
      title: `Payment approved: Rs ${amount.toLocaleString("en-US")}`,
      detail: payment.resident.user.fullName || "Resident",
      at: pythonIsoformat(atDate),
      href: "/admin/payments",
    });
  }

  // Python sorts by the ISO string itself, descending.
  items.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  return { items: items.slice(0, clampedLimit) };
}
