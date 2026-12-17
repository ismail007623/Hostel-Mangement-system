"use client";

import { SearchInput, Select } from "@/components/ui";
import { FilterBar } from "@/components/responsive/FilterBar";
import type { AvailabilityFilter, FacilityFilter, RoomSort } from "./types";

export function RoomsToolbar({
  search,
  onSearch,
  availability,
  onAvailability,
  facilityFilter,
  onFacility,
  sort,
  onSort,
}: {
  search: string;
  onSearch: (v: string) => void;
  availability: AvailabilityFilter;
  onAvailability: (v: AvailabilityFilter) => void;
  facilityFilter: FacilityFilter;
  onFacility: (v: FacilityFilter) => void;
  sort: RoomSort;
  onSort: (v: RoomSort) => void;
}) {
  const activeCount =
    (search.trim() ? 1 : 0) +
    (availability !== "all" ? 1 : 0) +
    (facilityFilter !== "all" ? 1 : 0) +
    (sort !== "number" ? 1 : 0);

  const selects = (
    <div className="grid gap-3">
      <Select
        label="Availability"
        value={availability}
        onChange={(e) => onAvailability(e.target.value as AvailabilityFilter)}
        options={[
          { value: "all", label: "All rooms" },
          { value: "vacant", label: "Has vacant seats" },
          { value: "full", label: "Fully occupied" },
        ]}
      />
      <Select
        label="Facilities"
        value={facilityFilter}
        onChange={(e) => onFacility(e.target.value as FacilityFilter)}
        options={[
          { value: "all", label: "All facilities" },
          { value: "ac", label: "Has AC" },
          { value: "cooler", label: "Has cooler" },
          { value: "geyser", label: "Has geyser" },
        ]}
      />
      <Select
        label="Sort"
        value={sort}
        onChange={(e) => onSort(e.target.value as RoomSort)}
        options={[
          { value: "number", label: "Sort: Room number" },
          { value: "occupancy", label: "Sort: Occupancy" },
          { value: "vacant", label: "Sort: Vacant seats" },
        ]}
      />
    </div>
  );

  return (
    <FilterBar
      search={search}
      onSearch={onSearch}
      searchPlaceholder="Search room number…"
      activeCount={activeCount}
      sheetTitle="Room filters"
      onReset={() => {
        onSearch("");
        onAvailability("all");
        onFacility("all");
        onSort("number");
      }}
      sheetChildren={selects}
      desktopToolbar={
        <div className="mb-3 grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <SearchInput
            aria-label="Search rooms"
            wrapperClassName="w-full min-w-0"
            className="h-11"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search room number…"
          />
          <Select
            aria-label="Availability"
            value={availability}
            onChange={(e) => onAvailability(e.target.value as AvailabilityFilter)}
            options={[
              { value: "all", label: "All rooms" },
              { value: "vacant", label: "Has vacant seats" },
              { value: "full", label: "Fully occupied" },
            ]}
          />
          <Select
            aria-label="Facilities"
            value={facilityFilter}
            onChange={(e) => onFacility(e.target.value as FacilityFilter)}
            options={[
              { value: "all", label: "All facilities" },
              { value: "ac", label: "Has AC" },
              { value: "cooler", label: "Has cooler" },
              { value: "geyser", label: "Has geyser" },
            ]}
          />
          <Select
            aria-label="Sort rooms"
            value={sort}
            onChange={(e) => onSort(e.target.value as RoomSort)}
            options={[
              { value: "number", label: "Sort: Room number" },
              { value: "occupancy", label: "Sort: Occupancy" },
              { value: "vacant", label: "Sort: Vacant seats" },
            ]}
          />
        </div>
      }
    />
  );
}
