"use client";

import {
  BedDouble,
  DoorOpen,
  Gauge,
  LogOut,
  UserPlus,
  Users,
} from "lucide-react";
import { MetricCard, Skeleton } from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import type { DashboardData } from "./types";

export function OccupancyKpiGrid({
  data,
  loading,
}: {
  data: DashboardData | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <MetricGrid columns={6}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="rounded-card border border-line bg-white p-3.5 shadow-card">
            <Skeleton lines={3} />
          </div>
        ))}
      </MetricGrid>
    );
  }

  if (!data) return null;

  const occupancy =
    data.occupancy_rate !== null && data.occupancy_rate !== undefined
      ? data.occupancy_rate
      : data.total_seats > 0
        ? Math.round((data.occupied_seats / data.total_seats) * 100)
        : null;

  return (
    <section aria-label="Residents and accommodation">
      <MetricGrid columns={6}>
        <MetricCard
          compact
          compactLayout="stack"
          icon={Users}
          label="Total Residents"
          value={data.total_residents}
          sub="Currently active"
          tooltip="Residents with active status"
        />
        <MetricCard
          compact
          compactLayout="stack"
          icon={UserPlus}
          label="New Residents"
          value={data.new_residents_this_month}
          sub="Joined this month"
          tone="success"
        />
        <MetricCard
          compact
          compactLayout="stack"
          icon={LogOut}
          label="Departed Residents"
          value={data.departed_residents_this_month}
          sub="Left this month"
        />
        <MetricCard
          compact
          compactLayout="stack"
          icon={DoorOpen}
          label="Total Rooms"
          value={data.total_rooms}
          sub={
            data.total_buildings === 1
              ? "1 building"
              : `${data.total_buildings} buildings`
          }
        />
        <MetricCard
          compact
          compactLayout="stack"
          icon={BedDouble}
          label="Vacant Seats"
          value={data.vacant_seats}
          sub={`of ${data.total_seats} total seats`}
          href="/admin/rooms"
          hrefLabel="View rooms"
        />
        <MetricCard
          compact
          compactLayout="stack"
          icon={Gauge}
          label="Occupancy Rate"
          value={occupancy === null ? "—" : `${occupancy}%`}
          sub={
            occupancy === null
              ? "No seats registered"
              : `${data.occupied_seats} of ${data.total_seats} occupied`
          }
          extra={
            occupancy === null ? undefined : (
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={occupancy}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Occupancy"
              >
                <div
                  className="h-full rounded-full bg-brand transition-[width] duration-300"
                  style={{ width: `${Math.min(100, Math.max(0, occupancy))}%` }}
                />
              </div>
            )
          }
        />
      </MetricGrid>
    </section>
  );
}
