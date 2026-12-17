"use client";

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function DetailRow({
  label,
  value,
  emphasize,
  className = "",
  /** Always label-left / value-right (SS4 denser rows). */
  inline = false,
}: {
  label: string;
  value: ReactNode;
  emphasize?: boolean;
  className?: string;
  inline?: boolean;
}) {
  return (
    <div
      className={`${
        inline
          ? "flex flex-row items-start justify-between gap-3 border-b border-line py-2.5 last:border-b-0"
          : "flex flex-col gap-0.5 border-b border-line py-2.5 last:border-b-0 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
      } ${className}`}
    >
      <dt className="shrink-0 text-sm text-muted">{label}</dt>
      <dd
        className={`min-w-0 break-words text-sm tabular-nums text-end ${
          emphasize ? "font-semibold text-ink" : "font-medium text-ink"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}

export function DetailSection({
  title,
  children,
  className = "",
  columns = 1,
  icon: Icon,
  card = false,
}: {
  title?: string;
  children: ReactNode;
  className?: string;
  columns?: 1 | 2;
  icon?: LucideIcon;
  card?: boolean;
}) {
  return (
    <section
      className={`grid gap-0 ${
        card ? "rounded-card border border-line bg-white p-3.5" : ""
      } ${className}`}
    >
      {title ? (
        <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted">
          {Icon ? (
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-active text-brand">
              <Icon className="h-3.5 w-3.5" aria-hidden />
            </span>
          ) : null}
          {title}
        </h3>
      ) : null}
      <dl className={`grid gap-0 ${columns === 2 ? "sm:grid-cols-2 sm:gap-x-6" : ""}`}>{children}</dl>
    </section>
  );
}
