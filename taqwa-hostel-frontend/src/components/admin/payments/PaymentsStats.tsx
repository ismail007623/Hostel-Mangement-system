"use client";

import { Banknote, CheckCircle2, ChevronDown, Clock, Wallet, XCircle } from "lucide-react";
import { formatRs } from "@/lib/api";
import { MetricCard } from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import { monthRange, type StatusFilter, type Summary } from "./types";

export function PaymentsStats({
  summary,
  onFilter,
  from,
  to,
  onPeriod,
}: {
  summary: Summary | null;
  onFilter: (s: StatusFilter) => void;
  from?: string;
  to?: string;
  /** Sets date range (e.g. this month / last month). */
  onPeriod?: (from: string, to: string) => void;
}) {
  if (!summary) return null;

  const now = new Date();
  const thisMonth = monthRange(now);
  const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastMonth = monthRange(lastMonthDate);
  const isThisMonth = from === thisMonth.from && to === thisMonth.to;
  const isLastMonth = from === lastMonth.from && to === lastMonth.to;
  const periodLabel = isThisMonth ? "This Month" : isLastMonth ? "Last Month" : "Custom";

  return (
    <>
      {/* Mobile — refined to reference */}
      <div className="mb-3 grid gap-2 sm:hidden">
        <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#0A3D2E] via-brand to-[#165A45] p-3.5 text-white shadow-sm">
          <svg
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full opacity-[0.22]"
            viewBox="0 0 360 48"
            preserveAspectRatio="none"
            aria-hidden
          >
            <path d="M0 28 C60 8 120 40 180 22 C240 6 300 34 360 16 V48 H0 Z" fill="white" />
            <path d="M0 36 C70 18 140 44 210 28 C280 12 320 38 360 24 V48 H0 Z" fill="white" opacity="0.45" />
          </svg>

          <div className="relative flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/20">
              <Wallet className="h-5 w-5 text-white" aria-hidden />
            </span>
            <button type="button" onClick={() => onFilter("approved")} className="min-w-0 flex-1 text-left">
              <p className="text-[11px] font-medium text-white/80">Total Collected</p>
              <p className="text-[1.65rem] font-bold leading-none tabular-nums tracking-tight">
                {formatRs(summary.total_collected)}
              </p>
            </button>
            {onPeriod ? (
              <label className="relative shrink-0">
                <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-white/20">
                  {periodLabel}
                  <ChevronDown className="h-3 w-3" aria-hidden />
                </span>
                <select
                  aria-label="Collection period"
                  className="absolute inset-0 cursor-pointer opacity-0"
                  value={isThisMonth ? "this" : isLastMonth ? "last" : "custom"}
                  onChange={(e) => {
                    if (e.target.value === "this") onPeriod(thisMonth.from, thisMonth.to);
                    if (e.target.value === "last") onPeriod(lastMonth.from, lastMonth.to);
                  }}
                >
                  <option value="this">This Month</option>
                  <option value="last">Last Month</option>
                  {!isThisMonth && !isLastMonth ? <option value="custom">Custom</option> : null}
                </select>
              </label>
            ) : (
              <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white">
                This Month
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={() => onFilter("approved")}
            className="rounded-xl bg-[#E8F5E9] px-2 py-1.5 text-left"
          >
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden />
              <p className="text-base font-bold leading-none tabular-nums text-ink">{summary.approved_count}</p>
            </div>
            <p className="mt-0.5 text-[10px] font-semibold text-success">Approved</p>
            <p className="truncate text-[10px] tabular-nums text-muted">{formatRs(summary.approved_amount)}</p>
          </button>
          <button
            type="button"
            onClick={() => onFilter("pending")}
            className="rounded-xl bg-[#FFF8E1] px-2 py-1.5 text-left"
          >
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
              <p className="text-base font-bold leading-none tabular-nums text-ink">{summary.pending_count}</p>
            </div>
            <p className="mt-0.5 text-[10px] font-semibold text-warning">Pending</p>
            <p className="truncate text-[10px] tabular-nums text-muted">{formatRs(summary.pending_amount)}</p>
          </button>
          <button
            type="button"
            onClick={() => onFilter("rejected")}
            className="rounded-xl bg-[#FFEBEE] px-2 py-1.5 text-left"
          >
            <div className="flex items-center gap-1.5">
              <XCircle className="h-3.5 w-3.5 shrink-0 text-danger" aria-hidden />
              <p className="text-base font-bold leading-none tabular-nums text-ink">{summary.rejected_count}</p>
            </div>
            <p className="mt-0.5 text-[10px] font-semibold text-danger">Rejected</p>
            <p className="truncate text-[10px] tabular-nums text-muted">{formatRs(summary.rejected_amount)}</p>
          </button>
        </div>
      </div>

      {/* Desktop unchanged */}
      <div className="hidden sm:block">
        <MetricGrid>
          <MetricCard
            compact
            hideArrow
            icon={Banknote}
            label="Total collected"
            value={formatRs(summary.total_collected)}
            sub={`${summary.approved_count} approved payment${summary.approved_count === 1 ? "" : "s"}`}
            tone="success"
            onClick={() => onFilter("approved")}
          />
          <MetricCard
            compact
            hideArrow
            icon={Clock}
            label="Pending verification"
            value={formatRs(summary.pending_amount)}
            sub={`${summary.pending_count} awaiting review`}
            tone="warning"
            onClick={() => onFilter("pending")}
          />
          <MetricCard
            compact
            hideArrow
            icon={CheckCircle2}
            label="Approved payments"
            value={String(summary.approved_count)}
            sub={formatRs(summary.approved_amount)}
            tone="success"
            onClick={() => onFilter("approved")}
          />
          <MetricCard
            compact
            hideArrow
            icon={XCircle}
            label="Rejected payments"
            value={String(summary.rejected_count)}
            sub={formatRs(summary.rejected_amount)}
            tone="danger"
            onClick={() => onFilter("rejected")}
          />
        </MetricGrid>
      </div>
    </>
  );
}
