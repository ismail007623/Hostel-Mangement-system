/* Admin dashboard — premium SaaS overview.
   All metrics come from live backend endpoints:
   - GET /api/v1/admin/dashboard
   - GET /api/v1/admin/dashboard/monthly-series?months=6
   - GET /api/v1/admin/dashboard/recent-activity?limit=10
   - GET /api/v1/auth/me (admin display name)
   No sample or mock numbers are rendered. */

"use client";

import { useEffect, useState } from "react";
import { api, ApiError, loadSession } from "@/lib/api";
import { AdminShell } from "@/components/AdminShell";
import { ErrorBox } from "@/components/ui";
import { ActivityAndAttention } from "@/components/admin/dashboard/ActivityAndAttention";
import { AnalyticsSection } from "@/components/admin/dashboard/AnalyticsSection";
import { DashboardHeader } from "@/components/admin/dashboard/DashboardHeader";
import { FinancialOverview } from "@/components/admin/dashboard/FinancialOverview";
import { OccupancyKpiGrid } from "@/components/admin/dashboard/OccupancyKpiGrid";
import type {
  ActivityItem,
  DashboardData,
  MonthPoint,
} from "@/components/admin/dashboard/types";

export default function AdminDashboardPage() {
  const [adminName, setAdminName] = useState(() => loadSession()?.fullName ?? "");
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);

  const [months, setMonths] = useState<MonthPoint[] | null>(null);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [seriesError, setSeriesError] = useState<string | null>(null);

  const [activity, setActivity] = useState<ActivityItem[] | null>(null);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const me = await api<{ full_name?: string }>("/api/v1/auth/me", { auth: true });
        if (!cancelled && me?.full_name) setAdminName(me.full_name);
      } catch {
        /* keep session name fallback */
      }
    })();

    (async () => {
      setDashboardLoading(true);
      setDashboardError(null);
      try {
        const data = await api<DashboardData>("/api/v1/admin/dashboard", { auth: true });
        if (!cancelled) setDashboard(data);
      } catch (e) {
        if (!cancelled) {
          setDashboard(null);
          setDashboardError(e instanceof ApiError ? e.message : "Couldn't load dashboard.");
        }
      } finally {
        if (!cancelled) setDashboardLoading(false);
      }
    })();

    (async () => {
      setSeriesLoading(true);
      setSeriesError(null);
      try {
        const data = await api<{ months: MonthPoint[] }>(
          "/api/v1/admin/dashboard/monthly-series?months=6",
          { auth: true },
        );
        if (!cancelled) setMonths(data?.months ?? []);
      } catch (e) {
        if (!cancelled) {
          setMonths(null);
          setSeriesError(e instanceof ApiError ? e.message : "Couldn't load analytics.");
        }
      } finally {
        if (!cancelled) setSeriesLoading(false);
      }
    })();

    (async () => {
      setActivityLoading(true);
      setActivityError(null);
      try {
        const data = await api<{ items: ActivityItem[] }>(
          "/api/v1/admin/dashboard/recent-activity?limit=10",
          { auth: true },
        );
        if (!cancelled) setActivity(data?.items ?? []);
      } catch (e) {
        if (!cancelled) {
          setActivity(null);
          setActivityError(e instanceof ApiError ? e.message : "Couldn't load recent activity.");
        }
      } finally {
        if (!cancelled) setActivityLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <AdminShell>
      <div className="flex flex-col gap-6">
        <DashboardHeader adminName={adminName} />

        {dashboardError ? <ErrorBox message={dashboardError} /> : null}

        <OccupancyKpiGrid data={dashboard} loading={dashboardLoading} />

        <FinancialOverview data={dashboard} loading={dashboardLoading} />

        <AnalyticsSection months={months} loading={seriesLoading} error={seriesError} />

        <ActivityAndAttention
          activity={activity}
          activityLoading={activityLoading}
          activityError={activityError}
          dashboard={dashboard}
          dashboardLoading={dashboardLoading}
        />
      </div>
    </AdminShell>
  );
}
