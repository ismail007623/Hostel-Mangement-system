"use client";

import { Banknote, CalendarClock, ReceiptText, Wallet } from "lucide-react";
import { formatRs } from "@/lib/api";
import { MetricCard } from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import type { RentFilter, Summary } from "./types";

export function RentStats({
  summary,
  onFilter,
}: {
  summary: Summary | null;
  onFilter: (f: RentFilter) => void;
}) {
  return (
    <MetricGrid>
      <MetricCard
        compact
        hideArrow
        icon={ReceiptText}
        label="Total expected rent"
        value={formatRs(summary?.total_expected ?? 0)}
        sub={`${summary?.cycles_count ?? 0} cycles in period`}
        onClick={() => onFilter("all")}
      />
      <MetricCard
        compact
        hideArrow
        icon={Banknote}
        label="Collected rent"
        value={formatRs(summary?.collected ?? 0)}
        sub="Approved payments only"
        tone="success"
        onClick={() => onFilter("paid")}
      />
      <MetricCard
        compact
        hideArrow
        icon={Wallet}
        label="Outstanding rent"
        value={formatRs(summary?.outstanding ?? 0)}
        sub="Still to collect"
        tone="warning"
        onClick={() => onFilter("open")}
      />
      <MetricCard
        compact
        hideArrow
        icon={CalendarClock}
        label="Overdue rent"
        value={formatRs(summary?.overdue ?? 0)}
        sub={`${summary?.overdue_cycles_count ?? 0} cycles past due date + grace`}
        tone="danger"
        onClick={() => onFilter("overdue")}
      />
    </MetricGrid>
  );
}
