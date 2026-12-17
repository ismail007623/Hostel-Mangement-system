"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export type CompactMetric = {
  label: string;
  value: ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "muted";
  icon?: LucideIcon;
};

const VALUE_TONE: Record<NonNullable<CompactMetric["tone"]>, string> = {
  default: "text-ink",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  muted: "text-muted",
};

export function CompactSummary({
  metrics,
  progress,
  meta,
  banner,
  className = "",
}: {
  metrics: CompactMetric[];
  progress?: { value: number; label?: string };
  meta?: ReactNode;
  banner?: {
    label: string;
    value: ReactNode;
    tone?: "success" | "warning" | "danger";
  };
  className?: string;
}) {
  const mobileMetrics = banner ? metrics.filter((m) => m.label !== banner.label) : metrics;
  const hasIcons = metrics.some((m) => m.icon);

  const bannerWrap =
    banner?.tone === "danger"
      ? "bg-red-50 text-danger"
      : banner?.tone === "success"
        ? "bg-active text-success"
        : "bg-[#FFF8F0] text-[#9A6700]";

  return (
    <div className={`overflow-hidden rounded-card border border-line bg-white ${className}`}>
      {banner ? (
        <div className={`flex flex-col gap-0.5 px-3.5 py-3 sm:hidden ${bannerWrap}`}>
          <span className="text-xs font-semibold uppercase tracking-wide opacity-90">{banner.label}</span>
          <span className="text-xl font-bold tabular-nums text-ink">{banner.value}</span>
        </div>
      ) : null}

      <div className="p-3 sm:p-3.5">
        <div
          className={`grid gap-2.5 sm:hidden ${
            mobileMetrics.length <= 3 ? "grid-cols-3" : "grid-cols-2"
          }`}
        >
          {mobileMetrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="min-w-0">
                {hasIcons && Icon ? (
                  <span className="mb-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-active text-brand">
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                ) : null}
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{m.label}</p>
                <p
                  className={`mt-0.5 break-words text-sm font-bold leading-snug tabular-nums ${
                    VALUE_TONE[m.tone ?? "default"]
                  }`}
                >
                  {m.value}
                </p>
              </div>
            );
          })}
        </div>

        <div
          className={`hidden gap-2.5 sm:grid ${
            metrics.length <= 3
              ? "grid-cols-3"
              : metrics.length === 4
                ? "grid-cols-4"
                : "grid-cols-3"
          }`}
        >
          {metrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="min-w-0">
                {hasIcons && Icon ? (
                  <span className="mb-1.5 inline-flex h-7 w-7 items-center justify-center rounded-lg bg-active text-brand">
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                ) : null}
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{m.label}</p>
                <p
                  className={`mt-0.5 break-words text-base font-semibold leading-snug tabular-nums ${
                    VALUE_TONE[m.tone ?? "default"]
                  }`}
                >
                  {m.value}
                </p>
              </div>
            );
          })}
        </div>

        {progress ? (
          <div className="mt-3">
            {progress.label ? (
              <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-muted">{progress.label}</span>
                <span className="font-semibold tabular-nums text-ink">{Math.round(progress.value)}%</span>
              </div>
            ) : null}
            <div
              className="h-1.5 overflow-hidden rounded-full bg-line"
              role="progressbar"
              aria-valuenow={Math.round(progress.value)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={progress.label ?? "Progress"}
            >
              <div
                className="h-full rounded-full bg-brand transition-[width] duration-300"
                style={{ width: `${Math.min(100, Math.max(0, progress.value))}%` }}
              />
            </div>
          </div>
        ) : null}

        {meta ? <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">{meta}</div> : null}
      </div>
    </div>
  );
}
