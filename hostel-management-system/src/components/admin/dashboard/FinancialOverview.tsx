"use client";

import { AlertCircle, CircleDollarSign, Clock, Wallet } from "lucide-react";
import { formatRs } from "@/lib/api";
import { Card, Skeleton } from "@/components/ui";
import type { DashboardData } from "./types";

export function FinancialOverview({
  data,
  loading,
}: {
  data: DashboardData | null;
  loading: boolean;
}) {
  if (loading) {
    return (
      <Card className="p-5">
        <Skeleton lines={4} />
      </Card>
    );
  }

  if (!data) return null;

  const expected = data.total_expected;
  const collected = data.collected;
  const pending = data.pending;
  const overdue = data.overdue;
  const collectionPct =
    expected > 0 ? Math.min(100, Math.round((collected / expected) * 100)) : collected > 0 ? 100 : 0;

  const metrics = [
    {
      key: "expected",
      label: "Total Expected Rent",
      value: formatRs(expected),
      icon: CircleDollarSign,
      valueClass: "text-brand",
      iconClass: "bg-active text-brand",
    },
    {
      key: "collected",
      label: "Collected Rent",
      value: formatRs(collected),
      icon: Wallet,
      valueClass: "text-success",
      iconClass: "bg-active text-success",
    },
    {
      key: "pending",
      label: "Pending Rent",
      value: formatRs(pending),
      icon: Clock,
      valueClass: "text-warning",
      iconClass: "bg-amber-50 text-warning",
    },
    {
      key: "overdue",
      label: "Overdue Rent (after grace)",
      value: formatRs(overdue),
      icon: AlertCircle,
      valueClass: overdue > 0 ? "text-danger" : "text-ink",
      iconClass: overdue > 0 ? "bg-red-50 text-danger" : "bg-active text-brand",
    },
  ] as const;

  return (
    <section aria-label="Financial overview">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-ink">Financial Overview</h2>
          <p className="mt-0.5 text-sm text-muted">Rent performance for {data.period.label}</p>
        </div>
      </div>
      <Card className="p-4 sm:p-5">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {metrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.key} className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${m.iconClass}`}>
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <p className="break-words text-xs font-semibold text-muted">{m.label}</p>
                </div>
                <p className={`mt-2 break-words text-base font-semibold tabular-nums tracking-tight sm:text-xl ${m.valueClass}`}>
                  {m.value}
                </p>
              </div>
            );
          })}
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-2 flex items-center justify-between gap-3 text-sm">
            <span className="font-semibold text-ink">Collection rate</span>
            <span className="font-semibold tabular-nums text-brand">{collectionPct}%</span>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={collectionPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Rent collection percentage"
          >
            <div
              className="h-full rounded-full bg-success transition-[width] duration-300"
              style={{ width: `${collectionPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {formatRs(collected)} collected of {formatRs(expected)} expected
          </p>
        </div>
      </Card>
    </section>
  );
}
