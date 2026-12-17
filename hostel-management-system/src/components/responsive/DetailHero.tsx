"use client";

import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Clock } from "lucide-react";

export type DetailHeroTone = "success" | "warning" | "danger" | "neutral" | "pending";

const TONE_WRAP: Record<DetailHeroTone, string> = {
  success: "border-success/15 bg-active",
  warning: "border-warning/25 bg-[#FFF8F0]",
  danger: "border-danger/20 bg-red-50",
  pending: "border-line bg-page",
  neutral: "border-line bg-page",
};

const TONE_ICON: Record<DetailHeroTone, typeof CheckCircle2 | null> = {
  success: CheckCircle2,
  warning: AlertCircle,
  danger: AlertCircle,
  pending: Clock,
  neutral: null,
};

const TONE_ICON_CLS: Record<DetailHeroTone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  pending: "text-muted",
  neutral: "text-muted",
};

export function DetailHero({
  value,
  status,
  meta,
  tone = "neutral",
  statusLabel,
  className = "",
}: {
  value: ReactNode;
  status?: ReactNode;
  meta?: ReactNode;
  tone?: DetailHeroTone;
  statusLabel?: ReactNode;
  className?: string;
}) {
  const Icon = TONE_ICON[tone];

  return (
    <div className={`rounded-card border p-4 ${TONE_WRAP[tone]} ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {Icon ? (
            <span className={`mb-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/80 ${TONE_ICON_CLS[tone]}`}>
              <Icon className="h-5 w-5" aria-hidden />
            </span>
          ) : null}
          {statusLabel ? <p className="mb-1 text-sm font-semibold text-ink">{statusLabel}</p> : null}
          <p className="min-w-0 break-words text-[1.75rem] font-bold tabular-nums tracking-tight text-ink leading-none">
            {value}
          </p>
        </div>
        {status ? <div className="hidden shrink-0 sm:block">{status}</div> : null}
      </div>
      {meta ? <div className="mt-2 break-words text-xs text-muted">{meta}</div> : null}
    </div>
  );
}
