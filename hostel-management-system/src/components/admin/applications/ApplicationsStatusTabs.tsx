"use client";

import { TABS, type StatusTab } from "./types";

export function ApplicationsStatusTabs({
  tab,
  counts,
  onTab,
}: {
  tab: StatusTab;
  counts: Record<StatusTab, number>;
  onTab: (tab: StatusTab) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
      {TABS.map((tb) => {
        const active = tab === tb.value;
        return (
          <button
            key={tb.value}
            type="button"
            aria-pressed={active}
            onClick={() => onTab(tb.value)}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold transition-colors md:min-h-9 ${
              active
                ? "border-brand/30 bg-active text-brand"
                : "border-line bg-white text-muted hover:border-brand/30 hover:text-ink"
            }`}
          >
            {tb.label}
            <span className={`ml-1.5 tabular-nums ${active ? "opacity-90" : "opacity-70"}`}>
              {counts[tb.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
