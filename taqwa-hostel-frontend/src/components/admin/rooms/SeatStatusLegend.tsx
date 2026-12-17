"use client";

import { BedSingle } from "lucide-react";

export function SeatStatusLegend({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-3 text-xs text-muted ${className}`}>
      <span className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-green-100 text-success">
          <BedSingle className="h-3 w-3" aria-hidden />
        </span>
        Available
      </span>
      <span className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-brand text-white">
          <BedSingle className="h-3 w-3" aria-hidden />
        </span>
        Occupied
      </span>
      <span className="flex items-center gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center rounded bg-slate-200 text-muted">
          <BedSingle className="h-3 w-3" aria-hidden />
        </span>
        Blocked
      </span>
    </div>
  );
}
