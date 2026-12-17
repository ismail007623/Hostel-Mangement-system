"use client";

import type { ReactNode } from "react";
import { BedSingle, DoorOpen } from "lucide-react";

export function AccomChips({
  building,
  room,
  seat,
  /** pills = compact tags; tiles = SS4 room/seat cards with icons */
  variant = "pills",
  className = "",
}: {
  building?: ReactNode;
  room?: ReactNode;
  seat?: ReactNode;
  variant?: "pills" | "tiles";
  className?: string;
}) {
  if (!building && !room && !seat) return null;

  const roomLabel =
    typeof room === "string" && room && !/^room\s/i.test(room) ? `Room ${room}` : room;
  const seatLabel =
    typeof seat === "string" && seat && !/^seat\s/i.test(seat) ? `Seat ${seat}` : seat;

  if (variant === "tiles") {
    return (
      <div className={`grid gap-2 ${className}`}>
        {building ? <p className="break-words text-sm font-semibold text-ink">{building}</p> : null}
        {(room || seat) && (
          <div className="grid grid-cols-2 gap-2">
            {room ? (
              <div className="flex items-center gap-2 rounded-card border border-line bg-white px-3 py-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-active text-brand">
                  <DoorOpen className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Room</p>
                  <p className="truncate text-sm font-semibold text-ink">
                    {typeof room === "string" ? room.replace(/^Room\s*/i, "") : room}
                  </p>
                </div>
              </div>
            ) : null}
            {seat ? (
              <div className="flex items-center gap-2 rounded-card border border-line bg-white px-3 py-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-active text-brand">
                  <BedSingle className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Seat</p>
                  <p className="truncate text-sm font-semibold text-ink">
                    {typeof seat === "string" ? seat.replace(/^Seat\s*/i, "") : seat}
                  </p>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`grid gap-1.5 ${className}`}>
      {building ? <p className="break-words text-sm font-medium text-ink">{building}</p> : null}
      {(room || seat) && (
        <div className="flex flex-wrap gap-1.5">
          {roomLabel ? (
            <span className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-ink">
              {roomLabel}
            </span>
          ) : null}
          {seatLabel ? (
            <span className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-ink">
              {seatLabel}
            </span>
          ) : null}
        </div>
      )}
    </div>
  );
}
