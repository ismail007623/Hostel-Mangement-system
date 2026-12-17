"use client";

import { X } from "lucide-react";
import { Button, SearchInput, Select } from "@/components/ui";
import { FilterBar } from "@/components/responsive/FilterBar";
import { statusLabel, type Building, type RoomEx } from "./types";

export function ResidentsToolbar({
  searchInput,
  onSearchInput,
  onSearchSubmit,
  buildings,
  roomsForFilter,
  buildingFilter,
  roomFilter,
  statusFilter,
  statusCounts,
  onBuilding,
  onRoom,
  onStatus,
  filtersActive,
  onClear,
}: {
  searchInput: string;
  onSearchInput: (v: string) => void;
  onSearchSubmit: () => void;
  buildings: Building[];
  roomsForFilter: RoomEx[];
  buildingFilter: string;
  roomFilter: string;
  statusFilter: string;
  statusCounts: { status: string; count: number }[];
  onBuilding: (v: string) => void;
  onRoom: (v: string) => void;
  onStatus: (v: string) => void;
  filtersActive: boolean;
  onClear: () => void;
}) {
  const totalOnPage = statusCounts.reduce((s, x) => s + x.count, 0);
  const activeCount =
    (buildingFilter ? 1 : 0) + (roomFilter ? 1 : 0) + (statusFilter ? 1 : 0) + (searchInput.trim() ? 1 : 0);

  const statusPills = (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
      <button
        type="button"
        onClick={() => onStatus("")}
        className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold transition-colors md:min-h-9 ${
          !statusFilter
            ? "border-brand/30 bg-active text-brand"
            : "border-line bg-white text-muted hover:border-brand/30 hover:text-ink"
        }`}
      >
        All
        <span className="ml-1.5 tabular-nums opacity-80">{totalOnPage}</span>
      </button>
      {statusCounts.map(({ status, count }) => (
        <button
          key={status}
          type="button"
          onClick={() => onStatus(status)}
          className={`inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold capitalize transition-colors md:min-h-9 ${
            statusFilter === status
              ? "border-brand/30 bg-active text-brand"
              : "border-line bg-white text-muted hover:border-brand/30 hover:text-ink"
          }`}
        >
          {statusLabel(status)}
          <span className="ml-1.5 tabular-nums opacity-80">{count}</span>
        </button>
      ))}
    </div>
  );

  const selects = (
    <div className="grid gap-3">
      <Select
        label="Building"
        value={buildingFilter}
        onChange={(e) => onBuilding(e.target.value)}
        options={[
          { value: "", label: "All buildings" },
          ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
        ]}
      />
      <Select
        label="Room"
        value={roomFilter}
        onChange={(e) => onRoom(e.target.value)}
        options={[
          { value: "", label: "All rooms" },
          ...roomsForFilter.map((r) => ({
            value: String(r.id),
            label: `Room ${r.room_number} · ${r.buildingName}`,
          })),
        ]}
      />
      {statusPills}
    </div>
  );

  return (
    <FilterBar
      search={searchInput}
      onSearch={onSearchInput}
      searchPlaceholder="Search name, phone or CNIC…"
      activeCount={activeCount}
      sheetTitle="Resident filters"
      onReset={onClear}
      sheetChildren={selects}
      desktopToolbar={
        <div className="grid gap-3">
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <form
              className="min-w-0"
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit();
              }}
            >
              <SearchInput
                aria-label="Search name, phone or CNIC"
                wrapperClassName="w-full min-w-0"
                className="h-11"
                value={searchInput}
                onChange={(e) => onSearchInput(e.target.value)}
                placeholder="Search name, phone or CNIC…"
              />
            </form>
            <Select
              aria-label="Filter by building"
              value={buildingFilter}
              onChange={(e) => onBuilding(e.target.value)}
              options={[
                { value: "", label: "All buildings" },
                ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
              ]}
            />
            <Select
              aria-label="Filter by room"
              value={roomFilter}
              onChange={(e) => onRoom(e.target.value)}
              options={[
                { value: "", label: "All rooms" },
                ...roomsForFilter.map((r) => ({
                  value: String(r.id),
                  label: `Room ${r.room_number} · ${r.buildingName}`,
                })),
              ]}
            />
            {filtersActive ? (
              <Button variant="tertiary" icon={X} onClick={onClear} className="h-11">
                Clear
              </Button>
            ) : (
              <span className="hidden lg:block" aria-hidden />
            )}
          </div>
          {statusPills}
        </div>
      }
    />
  );
}
