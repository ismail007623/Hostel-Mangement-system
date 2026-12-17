"use client";

import { Filter } from "lucide-react";
import { Button, SearchInput, Select } from "@/components/ui";
import { FilterBar } from "@/components/responsive/FilterBar";
import { RentStatusTabs } from "./RentStatusTabs";
import type { RentFilter } from "./types";

export function RentToolbar({
  search,
  onSearch,
  building,
  buildings,
  onBuilding,
  room,
  rooms,
  onRoom,
  residentStatus,
  onResidentStatus,
  rentFilter,
  statusCounts,
  onRentFilter,
  filtersActive,
  onClear,
}: {
  search: string;
  onSearch: (v: string) => void;
  building: string;
  buildings: string[];
  onBuilding: (v: string) => void;
  room: string;
  rooms: string[];
  onRoom: (v: string) => void;
  residentStatus: string;
  onResidentStatus: (v: string) => void;
  rentFilter: RentFilter;
  statusCounts: Record<RentFilter, number>;
  onRentFilter: (f: RentFilter) => void;
  filtersActive: boolean;
  onClear: () => void;
}) {
  const activeCount =
    (search.trim() ? 1 : 0) +
    (building !== "all" ? 1 : 0) +
    (room !== "all" ? 1 : 0) +
    (residentStatus !== "all" ? 1 : 0) +
    (rentFilter !== "all" ? 1 : 0);

  const selects = (
    <div className="grid gap-3">
      <Select
        label="Building"
        value={building}
        onChange={(e) => onBuilding(e.target.value)}
        options={[{ value: "all", label: "All buildings" }, ...buildings.map((b) => ({ value: b, label: b }))]}
      />
      <Select
        label="Room"
        value={room}
        onChange={(e) => onRoom(e.target.value)}
        options={[{ value: "all", label: "All rooms" }, ...rooms.map((n) => ({ value: n, label: `Room ${n}` }))]}
      />
      <Select
        label="Resident status"
        value={residentStatus}
        onChange={(e) => onResidentStatus(e.target.value)}
        options={[
          { value: "all", label: "All residents" },
          { value: "active", label: "Active" },
          { value: "on_notice", label: "On Notice" },
          { value: "checked_out", label: "Checked Out" },
        ]}
      />
      <div>
        <p className="mb-2 text-sm font-medium text-ink">Rent status</p>
        <RentStatusTabs value={rentFilter} counts={statusCounts} onChange={onRentFilter} />
      </div>
    </div>
  );

  return (
    <FilterBar
      search={search}
      onSearch={onSearch}
      searchPlaceholder="Search by name, phone or room…"
      activeCount={activeCount}
      sheetTitle="Rent filters"
      onReset={onClear}
      sheetChildren={selects}
      desktopToolbar={
        <div className="grid gap-3">
          <RentStatusTabs value={rentFilter} counts={statusCounts} onChange={onRentFilter} />
          <div className="grid grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
            <SearchInput
              label="Search by name, phone or room"
              wrapperClassName="w-full min-w-0"
              className="h-11"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              placeholder="Search by name, phone or room…"
            />
            <Select
              aria-label="Filter by building"
              value={building}
              onChange={(e) => onBuilding(e.target.value)}
              options={[
                { value: "all", label: "All buildings" },
                ...buildings.map((b) => ({ value: b, label: b })),
              ]}
            />
            <Select
              aria-label="Filter by room"
              value={room}
              onChange={(e) => onRoom(e.target.value)}
              options={[
                { value: "all", label: "All rooms" },
                ...rooms.map((n) => ({ value: n, label: `Room ${n}` })),
              ]}
            />
            <Select
              aria-label="Filter by resident status"
              value={residentStatus}
              onChange={(e) => onResidentStatus(e.target.value)}
              options={[
                { value: "all", label: "All residents" },
                { value: "active", label: "Active" },
                { value: "on_notice", label: "On Notice" },
                { value: "checked_out", label: "Checked Out" },
              ]}
            />
            <Button variant="secondary" icon={Filter} onClick={onClear} disabled={!filtersActive} className="h-11">
              Clear filters
            </Button>
          </div>
        </div>
      }
    />
  );
}
