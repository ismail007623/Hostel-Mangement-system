"use client";

import { X } from "lucide-react";
import { formatDate } from "@/lib/api";
import { Button, SearchInput, Select, inputCls } from "@/components/ui";
import { FilterBar } from "@/components/responsive/FilterBar";
import { METHODS, STATUSES, type StatusFilter, type Summary } from "./types";

function Chip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onRemove}
      className="inline-flex max-w-[min(100%,11rem)] items-center gap-1 rounded-full border border-line bg-white py-0.5 pl-2 pr-1 text-[11px] font-medium text-ink shadow-sm"
    >
      <span className="truncate">{label}</span>
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-muted hover:bg-page">
        <X className="h-2.5 w-2.5" aria-hidden />
      </span>
    </button>
  );
}

export function PaymentsToolbar({
  search,
  onSearch,
  from,
  to,
  onFrom,
  onTo,
  building,
  buildings,
  onBuilding,
  room,
  rooms,
  onRoom,
  method,
  onMethod,
  statusFilter,
  onStatus,
  filtersActive,
  onClear,
  summary,
  defaultFrom,
  defaultTo,
}: {
  search: string;
  onSearch: (v: string) => void;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  building: string;
  buildings: string[];
  onBuilding: (v: string) => void;
  room: string;
  rooms: string[];
  onRoom: (v: string) => void;
  method: string;
  onMethod: (v: string) => void;
  statusFilter: StatusFilter;
  onStatus: (v: StatusFilter) => void;
  filtersActive: boolean;
  onClear: () => void;
  summary: Summary | null;
  defaultFrom: string;
  defaultTo: string;
}) {
  const activeCount =
    (search.trim() ? 1 : 0) +
    (from && from !== defaultFrom ? 1 : 0) +
    (to && to !== defaultTo ? 1 : 0) +
    (from !== defaultFrom || to !== defaultTo ? 0 : 0) +
    (building ? 1 : 0) +
    (room ? 1 : 0) +
    (method ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0);

  // Count date range as one chip when not default month
  const dateNonDefault = from !== defaultFrom || to !== defaultTo;
  const chipCount =
    (search.trim() ? 1 : 0) +
    (dateNonDefault ? 1 : 0) +
    (building ? 1 : 0) +
    (room ? 1 : 0) +
    (method ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0);

  const sheetFilters = (
    <div className="grid gap-3">
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium text-ink">From date</span>
        <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className={inputCls} />
      </label>
      <label className="grid gap-1.5 text-sm">
        <span className="font-medium text-ink">To date</span>
        <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className={inputCls} />
      </label>
      <Select
        label="Building"
        value={building}
        onChange={(e) => onBuilding(e.target.value)}
        options={[{ value: "", label: "All buildings" }, ...buildings.map((b) => ({ value: b, label: b }))]}
      />
      <Select
        label="Room"
        value={room}
        onChange={(e) => onRoom(e.target.value)}
        options={[{ value: "", label: "All rooms" }, ...rooms.map((r) => ({ value: r, label: `Room ${r}` }))]}
      />
      <Select
        label="Method"
        value={method}
        onChange={(e) => onMethod(e.target.value)}
        options={[{ value: "", label: "All methods" }, ...METHODS.map((m) => ({ value: m, label: m }))]}
      />
      <Select
        label="Status"
        value={statusFilter}
        onChange={(e) => onStatus(e.target.value as StatusFilter)}
        options={STATUSES.map((s) => ({ value: s, label: s === "all" ? "All statuses" : s }))}
      />
    </div>
  );

  const summaryLine = summary ? (
    <p className="text-xs text-muted">
      {formatDate(summary.period.from)} – {formatDate(summary.period.to)}
      <span className="mx-1.5 text-line">·</span>
      {summary.payments_count} payment{summary.payments_count === 1 ? "" : "s"}
      <span className="mx-1.5 text-line">·</span>
      Collected counts approved only
    </p>
  ) : null;

  const shortDate = (iso: string) => {
    try {
      return formatDate(iso).replace(/(\d{1,2} \w{3}) \d{4}/, "$1");
    } catch {
      return iso;
    }
  };

  return (
    <>
      <FilterBar
        search={search}
        onSearch={onSearch}
        searchPlaceholder="Search by name, phone or reference..."
        activeCount={chipCount || activeCount}
        sheetTitle="Payment filters"
        onReset={onClear}
        sheetChildren={sheetFilters}
        desktopToolbar={
          <div className="grid gap-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
              <SearchInput
                label="Search name, phone or reference"
                wrapperClassName="w-full min-w-0 sm:col-span-2 xl:col-span-1"
                className="h-11"
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search name, phone or reference…"
              />
              <input
                type="date"
                aria-label="From date"
                value={from}
                onChange={(e) => onFrom(e.target.value)}
                className={inputCls}
              />
              <input
                type="date"
                aria-label="To date"
                value={to}
                onChange={(e) => onTo(e.target.value)}
                className={inputCls}
              />
              <Select
                aria-label="Filter by building"
                value={building}
                onChange={(e) => onBuilding(e.target.value)}
                options={[{ value: "", label: "All buildings" }, ...buildings.map((b) => ({ value: b, label: b }))]}
              />
              <Select
                aria-label="Filter by room"
                value={room}
                onChange={(e) => onRoom(e.target.value)}
                options={[{ value: "", label: "All rooms" }, ...rooms.map((r) => ({ value: r, label: `Room ${r}` }))]}
              />
              <Select
                aria-label="Filter by method"
                value={method}
                onChange={(e) => onMethod(e.target.value)}
                options={[{ value: "", label: "All methods" }, ...METHODS.map((m) => ({ value: m, label: m }))]}
              />
              <Select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => onStatus(e.target.value as StatusFilter)}
                options={STATUSES.map((s) => ({ value: s, label: s === "all" ? "All statuses" : s }))}
              />
              {filtersActive ? (
                <Button variant="tertiary" icon={X} onClick={onClear} className="h-11">
                  Clear
                </Button>
              ) : (
                <span className="hidden xl:block" aria-hidden />
              )}
            </div>
            {summaryLine}
          </div>
        }
      />

      {/* Mobile filter chips when any filter is active */}
      {filtersActive ? (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 lg:hidden">
          {dateNonDefault ? (
            <Chip
              label={`${shortDate(from)} - ${shortDate(to)}`}
              onRemove={() => {
                onFrom(defaultFrom);
                onTo(defaultTo);
              }}
            />
          ) : null}
          {statusFilter !== "all" ? (
            <Chip
              label={`${statusFilter.replace(/^\w/, (c) => c.toUpperCase())} only`}
              onRemove={() => onStatus("all")}
            />
          ) : null}
          {building ? <Chip label={building} onRemove={() => onBuilding("")} /> : null}
          {room ? <Chip label={`Room ${room}`} onRemove={() => onRoom("")} /> : null}
          {method ? <Chip label={method} onRemove={() => onMethod("")} /> : null}
          {search.trim() ? <Chip label={`“${search.trim()}”`} onRemove={() => onSearch("")} /> : null}
          <button type="button" onClick={onClear} className="ms-auto text-xs font-semibold text-brand">
            Clear All
          </button>
        </div>
      ) : null}

      {/* Hide the old summary line on mobile — chips replace it visually */}
      {summaryLine ? <div className="-mt-2 mb-4 hidden lg:block">{summaryLine}</div> : null}
    </>
  );
}
