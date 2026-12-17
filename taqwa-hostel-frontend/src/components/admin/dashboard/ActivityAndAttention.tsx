"use client";

import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  FilePenLine,
  LogOut,
  UserPlus,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Card, Skeleton } from "@/components/ui";
import type { ActivityItem, DashboardData } from "./types";

function PanelEmpty({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center px-3 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-active text-brand">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-muted">{description}</p>
    </div>
  );
}

const ACTIVITY_ICON: Record<string, LucideIcon> = {
  resident_joined: UserPlus,
  resident_departed: LogOut,
  payment_approved: Wallet,
};

function relativeTime(iso: string): string {
  const at = new Date(iso).getTime();
  if (Number.isNaN(at)) return "";
  const diffMs = Date.now() - at;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

export function ActivityAndAttention({
  activity,
  activityLoading,
  activityError,
  dashboard,
  dashboardLoading,
}: {
  activity: ActivityItem[] | null;
  activityLoading: boolean;
  activityError: string | null;
  dashboard: DashboardData | null;
  dashboardLoading: boolean;
}) {
  const attention = dashboard
    ? [
        {
          key: "applications",
          label: "Pending applications",
          count: dashboard.pending_applications_count,
          href: "/admin/applications",
          icon: ClipboardList,
        },
        {
          key: "payments",
          label: "Pending payment approvals",
          count: dashboard.pending_payments_count,
          href: "/admin/payments",
          icon: Wallet,
        },
        {
          key: "edits",
          label: "Pending edit requests",
          count: dashboard.pending_edit_requests_count,
          href: "/admin/edits",
          icon: FilePenLine,
        },
        {
          key: "overdue",
          label: "Overdue rent cycles",
          count: dashboard.overdue_count,
          href: "/admin/rent",
          icon: AlertTriangle,
          danger: true,
        },
      ]
    : [];

  const attentionNeeded = attention.filter((a) => a.count > 0);

  return (
    <section aria-label="Activity and attention" className="grid gap-4 lg:grid-cols-[1.85fr_1fr]">
      <Card className="p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink">Recent Activity</h2>
        <p className="mt-0.5 text-sm text-muted">Joins, departures, and payments</p>

        {activityLoading ? (
          <div className="mt-4">
            <Skeleton lines={5} />
          </div>
        ) : activityError ? (
          <p className="mt-4 text-sm font-semibold text-danger">{activityError}</p>
        ) : !activity || activity.length === 0 ? (
          <div className="mt-4">
            <PanelEmpty
              icon={CheckCircle2}
              title="No recent activity"
              description="New residents, checkouts, and approved payments will show up here."
            />
          </div>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {activity.map((item) => {
              const Icon = ACTIVITY_ICON[item.type] ?? ClipboardList;
              return (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex items-start gap-3 py-3 transition-colors hover:bg-page/80"
                  >
                    <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-active text-brand">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-semibold text-ink">{item.title}</span>
                      <span className="mt-0.5 block break-words text-xs text-muted">{item.detail}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted tabular-nums">{relativeTime(item.at)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="p-4 sm:p-5">
        <h2 className="text-base font-semibold text-ink">Attention Required</h2>
        <p className="mt-0.5 text-sm text-muted">Items waiting on admin action</p>

        {dashboardLoading ? (
          <div className="mt-4">
            <Skeleton lines={4} />
          </div>
        ) : !dashboard ? null : attentionNeeded.length === 0 ? (
          <div className="mt-4">
            <PanelEmpty
              icon={CheckCircle2}
              title="All clear"
              description="No pending applications, payments, edits, or overdue rent."
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-2">
            {attentionNeeded.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    className="flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 py-2.5 transition-colors hover:border-brand/40 hover:bg-active/40"
                  >
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        item.danger ? "bg-red-50 text-danger" : "bg-amber-50 text-warning"
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1 text-sm font-semibold text-ink">{item.label}</span>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums ${
                        item.danger ? "bg-red-50 text-danger" : "bg-amber-50 text-warning"
                      }`}
                    >
                      {item.count}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}
