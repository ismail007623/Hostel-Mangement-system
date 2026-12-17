"use client";

import type { ReactNode } from "react";

export function RecordCard({
  children,
  actions,
  onClick,
  className = "",
}: {
  children: ReactNode;
  actions?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  return (
    <article className={`rounded-card border border-line bg-white p-3.5 shadow-card ${className}`}>
      {onClick ? (
        <button type="button" onClick={onClick} className="w-full min-w-0 space-y-1.5 text-left">
          {children}
        </button>
      ) : (
        <div className="min-w-0 space-y-1.5">{children}</div>
      )}
      {actions ? (
        <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-line pt-2.5">{actions}</div>
      ) : null}
    </article>
  );
}

export function RecordCardTitle({ children }: { children: ReactNode }) {
  return <p className="break-words text-sm font-semibold text-brand">{children}</p>;
}

export function RecordCardMeta({ children }: { children: ReactNode }) {
  return <p className="break-words text-xs text-muted">{children}</p>;
}

export function RecordCardRow({ label, value, emphasize }: { label: string; value: ReactNode; emphasize?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-start sm:justify-between sm:gap-3">
      <span className="shrink-0 text-muted">{label}</span>
      <span
        className={`min-w-0 break-words tabular-nums sm:text-right ${emphasize ? "font-semibold text-ink" : "text-ink"}`}
      >
        {value}
      </span>
    </div>
  );
}
