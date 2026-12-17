"use client";

import { X } from "lucide-react";
import { Button, SearchInput, inputCls } from "@/components/ui";
import { FilterBar } from "@/components/responsive/FilterBar";
import { ApplicationsStatusTabs } from "./ApplicationsStatusTabs";
import type { StatusTab } from "./types";

export function ApplicationsToolbar({
  query,
  onQuery,
  dateFrom,
  dateTo,
  onDateFrom,
  onDateTo,
  filtersActive,
  onClear,
  tab,
  counts,
  onTab,
}: {
  query: string;
  onQuery: (v: string) => void;
  dateFrom: string;
  dateTo: string;
  onDateFrom: (v: string) => void;
  onDateTo: (v: string) => void;
  filtersActive: boolean;
  onClear: () => void;
  tab: StatusTab;
  counts: Record<StatusTab, number>;
  onTab: (tab: StatusTab) => void;
}) {
  const activeCount =
    (query.trim() ? 1 : 0) + (dateFrom ? 1 : 0) + (dateTo ? 1 : 0) + (tab !== "all" ? 1 : 0);

  const sheetFilters = (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium text-ink">From date</span>
        <input type="date" value={dateFrom} onChange={(e) => onDateFrom(e.target.value)} className={inputCls} />
      </label>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium text-ink">To date</span>
        <input type="date" value={dateTo} onChange={(e) => onDateTo(e.target.value)} className={inputCls} />
      </label>
      <div>
        <p className="mb-2 text-sm font-medium text-ink">Status</p>
        <ApplicationsStatusTabs tab={tab} counts={counts} onTab={onTab} />
      </div>
    </div>
  );

  return (
    <FilterBar
      search={query}
      onSearch={onQuery}
      searchPlaceholder="Search name, phone or CNIC…"
      activeCount={activeCount}
      sheetTitle="Application filters"
      onReset={onClear}
      sheetChildren={sheetFilters}
      desktopToolbar={
        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_auto]">
            <SearchInput
              label="Search name, phone or CNIC"
              wrapperClassName="w-full min-w-0"
              className="h-11"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search name, phone or CNIC…"
            />
            <input
              type="date"
              aria-label="From date"
              value={dateFrom}
              onChange={(e) => onDateFrom(e.target.value)}
              className={inputCls}
            />
            <input
              type="date"
              aria-label="To date"
              value={dateTo}
              onChange={(e) => onDateTo(e.target.value)}
              className={inputCls}
            />
            {filtersActive ? (
              <Button variant="tertiary" icon={X} onClick={onClear} className="h-11">
                Clear filters
              </Button>
            ) : (
              <span className="hidden lg:block" aria-hidden />
            )}
          </div>
          <ApplicationsStatusTabs tab={tab} counts={counts} onTab={onTab} />
        </div>
      }
    />
  );
}
