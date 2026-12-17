"use client";

import { CheckCircle2, Clock, Users, XCircle } from "lucide-react";
import { MetricCard } from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import type { StatusTab } from "./types";

export function ApplicationsStats({
  counts,
  onSelect,
}: {
  counts: Record<StatusTab, number>;
  onSelect: (tab: StatusTab) => void;
}) {
  return (
    <MetricGrid>
      <MetricCard
        compact
        hideArrow
        icon={Users}
        label="Total applications"
        value={counts.all}
        onClick={() => onSelect("all")}
      />
      <MetricCard
        compact
        hideArrow
        icon={Clock}
        label="Pending"
        value={counts.pending}
        tone="warning"
        onClick={() => onSelect("pending")}
      />
      <MetricCard
        compact
        hideArrow
        icon={CheckCircle2}
        label="Approved"
        value={counts.approved}
        tone="success"
        onClick={() => onSelect("approved")}
      />
      <MetricCard
        compact
        hideArrow
        icon={XCircle}
        label="Rejected"
        value={counts.rejected}
        tone="danger"
        onClick={() => onSelect("rejected")}
      />
    </MetricGrid>
  );
}
