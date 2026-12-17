"use client";

import { useState, type ReactNode } from "react";
import { Filter } from "lucide-react";
import { Button, SearchInput } from "@/components/ui";
import { FilterSheet } from "./FilterSheet";

export function FilterBar({
  search,
  onSearch,
  searchPlaceholder = "Search…",
  activeCount = 0,
  sheetTitle = "Filters",
  sheetChildren,
  onApply,
  onReset,
  desktopToolbar,
}: {
  search: string;
  onSearch: (v: string) => void;
  searchPlaceholder?: string;
  activeCount?: number;
  sheetTitle?: string;
  sheetChildren: ReactNode;
  onApply?: () => void;
  onReset: () => void;
  /** Full toolbar shown at lg+ */
  desktopToolbar: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-4">
      <div className="hidden lg:block">{desktopToolbar}</div>
      <div className="grid gap-2 lg:hidden">
        <div className="flex gap-2">
          <SearchInput
            label={searchPlaceholder}
            wrapperClassName="min-w-0 flex-1"
            className="h-11"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            placeholder={searchPlaceholder}
          />
          <Button
            variant="secondary"
            icon={Filter}
            className="relative h-11 shrink-0 px-3"
            onClick={() => setOpen(true)}
            aria-label="Open filters"
          >
            {activeCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold text-white">
                {activeCount}
              </span>
            ) : null}
          </Button>
        </div>
        {/* Clear All / chips are rendered by page toolbars (e.g. Payments) for Image-2 layout */}
      </div>

      <FilterSheet
        open={open}
        title={sheetTitle}
        onClose={() => setOpen(false)}
        onReset={onReset}
        onApply={() => {
          onApply?.();
          setOpen(false);
        }}
      >
        {sheetChildren}
      </FilterSheet>
    </div>
  );
}
