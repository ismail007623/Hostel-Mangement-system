"use client";

import type { KeyboardEvent } from "react";
import { BedSingle, DoorOpen, Eye, Pencil, Trash2 } from "lucide-react";
import { formatRs } from "@/lib/api";
import { Card, IconButton, StatusBadge } from "@/components/ui";
import { FACILITY_LABELS, occupancy, occupancyPct, type RoomCard } from "./types";

export function RoomCardItem({
  room,
  onView,
  onEdit,
  onDelete,
  onOpenResident,
}: {
  room: RoomCard;
  onView: (room: RoomCard) => void;
  onEdit: (room: RoomCard) => void;
  onDelete: (room: RoomCard) => void;
  onOpenResident: (id: number) => void;
}) {
  const occ = occupancy(room);
  const pct = occupancyPct(room);
  const statuses =
    room.seat_statuses.length > 0
      ? room.seat_statuses
      : Array.from({ length: room.total_seats }, () => "vacant");

  function onCardKeyDown(e: KeyboardEvent) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onView(room);
    }
  }

  return (
    <Card className="group p-3.5 sm:p-4 transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[0_12px_24px_-16px_rgba(16,61,48,0.35)] motion-reduce:transform-none motion-reduce:transition-none">
      <div
        role="button"
        tabIndex={0}
        aria-label={`View Room ${room.room_number}`}
        onClick={() => onView(room)}
        onKeyDown={onCardKeyDown}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-active text-brand">
              <DoorOpen className="h-4 w-4" aria-hidden />
            </span>
            <span className="min-w-0">
              <span className="block break-words text-base font-semibold leading-tight text-ink">
                Room {room.room_number}
              </span>
              <span className="mt-0.5 block break-words text-xs text-muted">
                {room.room_type}
                {room.default_rent ? ` · ${formatRs(room.default_rent)}/mo` : ""}
              </span>
            </span>
          </span>
          <span
            className="flex shrink-0 items-center gap-1"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <IconButton
              label="View room"
              icon={Eye}
              className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 sm:h-9 sm:w-9"
              onClick={() => onView(room)}
            />
            <IconButton
              label="Edit room"
              icon={Pencil}
              className="h-11 w-11 border-transparent bg-green-100 text-success hover:bg-green-200 sm:h-9 sm:w-9"
              onClick={() => onEdit(room)}
            />
            <IconButton
              label="Delete room"
              icon={Trash2}
              className="h-11 w-11 border-transparent bg-red-100 text-danger hover:bg-red-200 sm:h-9 sm:w-9"
              onClick={() => onDelete(room)}
            />
          </span>
        </div>

        <div
          className="mt-3 flex flex-wrap items-center gap-1.5"
          aria-label={`${room.occupied_seats} of ${room.total_seats} seats occupied`}
        >
          {statuses.map((st, i) => (
            <span
              key={i}
              title={
                st === "occupied"
                  ? `Seat ${i + 1} · Occupied`
                  : st === "blocked"
                    ? `Seat ${i + 1} · Blocked`
                    : `Seat ${i + 1} · Vacant`
              }
              className={`flex h-7 w-6 flex-col items-center justify-center rounded ${
                st === "occupied"
                  ? "bg-brand text-white"
                  : st === "blocked"
                    ? "bg-slate-200 text-muted"
                    : "bg-green-100 text-success"
              }`}
            >
              <BedSingle className="h-3 w-3" aria-hidden />
              <span className="text-[8px] font-semibold leading-none">{i + 1}</span>
            </span>
          ))}
          <span className="ml-1 text-xs font-semibold tabular-nums text-ink">
            {room.occupied_seats}/{room.total_seats}
          </span>
          {room.blocked_seats > 0 ? (
            <span className="text-xs text-muted">· {room.blocked_seats} blocked</span>
          ) : null}
        </div>

        <div className="mt-2.5">
          <div className="flex items-center justify-between text-xs text-muted">
            <StatusBadge status={occ.status} label={occ.label} />
            <span className="font-semibold tabular-nums text-ink">{pct}%</span>
          </div>
          <div
            className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Occupancy"
          >
            <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {room.has_ac || room.has_cooler || room.has_geyser ? (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {(["ac", "cooler", "geyser"] as const).map((f) =>
              room[`has_${f}`] ? (
                <span
                  key={f}
                  className="rounded-md bg-active px-1.5 py-0.5 text-[11px] font-semibold text-brand"
                >
                  {FACILITY_LABELS[f]}
                </span>
              ) : null
            )}
          </div>
        ) : null}

        <ul className="mt-3 grid gap-1 border-t border-line pt-2.5">
          {room.residents.length === 0 ? (
            <li className="text-sm text-muted">No residents</li>
          ) : (
            room.residents.map((res) => (
              <li key={res.id} className="flex items-center gap-2 text-sm">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenResident(res.id);
                  }}
                  className="min-w-0 flex-1 break-words text-left font-semibold text-brand hover:underline"
                >
                  {res.full_name}
                </button>
                <span className="shrink-0 text-right text-xs tabular-nums text-muted">
                  {formatRs(res.monthly_total)}/mo
                </span>
              </li>
            ))
          )}
        </ul>
      </div>
    </Card>
  );
}
