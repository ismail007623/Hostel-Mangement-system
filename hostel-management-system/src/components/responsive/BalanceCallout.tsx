"use client";

import type { ReactNode } from "react";

export function BalanceCallout({
  label,
  value,
  tone = "success",
  className = "",
}: {
  label: string;
  value: ReactNode;
  tone?: "success" | "warning" | "danger" | "neutral";
  className?: string;
}) {
  const wrap =
    tone === "success"
      ? "bg-active text-success"
      : tone === "warning"
        ? "bg-[#FFF8F0] text-[#9A6700]"
        : tone === "danger"
          ? "bg-red-50 text-danger"
          : "bg-page text-ink";

  return (
    <div className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${wrap} ${className}`}>
      <span className="text-sm font-semibold">{label}</span>
      <span className="text-sm font-bold tabular-nums text-ink">{value}</span>
    </div>
  );
}
