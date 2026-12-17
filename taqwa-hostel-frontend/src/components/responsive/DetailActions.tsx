"use client";

import type { ReactNode } from "react";

/**
 * Modal footer action cluster: stacks on mobile with primary near the thumb
 * (flex-col-reverse), horizontal on sm+.
 */
export function DetailActions({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex w-full flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end ${className}`}
    >
      {children}
    </div>
  );
}
