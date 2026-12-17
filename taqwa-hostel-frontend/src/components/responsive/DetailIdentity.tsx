"use client";

import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";

export function DetailIdentity({
  initials,
  title,
  status,
  meta,
  subtitle,
  showTitle = true,
  showChevron = false,
  /** square = SS4 resident/payment avatar; round = softer default */
  avatarShape = "square",
  statusPosition = "inline",
  className = "",
}: {
  initials?: string;
  title?: ReactNode;
  status?: ReactNode;
  meta?: ReactNode;
  subtitle?: ReactNode;
  showTitle?: boolean;
  showChevron?: boolean;
  avatarShape?: "square" | "round";
  /** top-right places status at the end of the row (SS4 resident). */
  statusPosition?: "inline" | "end";
  className?: string;
}) {
  const avatarCls =
    avatarShape === "round"
      ? "rounded-full"
      : "rounded-card";

  return (
    <div className={`flex items-start gap-3 ${className}`}>
      {initials ? (
        <span
          className={`flex h-12 w-12 shrink-0 items-center justify-center bg-active text-sm font-bold text-brand ${avatarCls}`}
        >
          {initials}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-start gap-2">
          {showTitle && title ? (
            <p className="min-w-0 flex-1 break-words text-base font-semibold text-ink">{title}</p>
          ) : null}
          {status && statusPosition === "inline" ? status : null}
          {status && statusPosition === "end" ? <div className="ms-auto shrink-0">{status}</div> : null}
        </div>
        {subtitle ? <div className="mt-0.5 break-words text-sm text-muted">{subtitle}</div> : null}
        {meta ? <div className="mt-1 break-words text-sm text-muted">{meta}</div> : null}
      </div>
      {showChevron ? <ChevronRight className="mt-3 h-5 w-5 shrink-0 text-muted" aria-hidden /> : null}
    </div>
  );
}
