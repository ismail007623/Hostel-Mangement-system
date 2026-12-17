"use client";

import type { ReactNode } from "react";

export function MetricGrid({
  children,
  className = "",
  columns = 4,
}: {
  children: ReactNode;
  className?: string;
  /** 4 = 2→lg:4 (default); 6 = 2→md:3→xl:6 for dashboard occupancy */
  columns?: 4 | 6;
}) {
  const cols =
    columns === 6
      ? "grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6"
      : "grid-cols-2 gap-2.5 lg:grid-cols-4";

  return <div className={`mb-4 grid ${cols} ${className}`}>{children}</div>;
}
