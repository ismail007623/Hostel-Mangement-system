"use client";

import { RENT_FILTERS, type RentFilter } from "./types";

export function RentStatusTabs({
  value,
  counts,
  onChange,
}: {
  value: RentFilter;
  counts: Record<RentFilter, number>;
  onChange: (f: RentFilter) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by rent status">
      {RENT_FILTERS.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.value)}
            className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold transition-colors md:min-h-9 ${
              active
                ? "border-brand/30 bg-active text-brand"
                : "border-line bg-white text-muted hover:border-brand/30 hover:text-ink"
            }`}
          >
            {tab.label}
            <span className={`ml-1.5 tabular-nums ${active ? "opacity-90" : "opacity-70"}`}>
              {counts[tab.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
