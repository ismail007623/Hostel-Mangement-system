"use client";

import { ArrowRightLeft, Ban, BedSingle, Check, Eye } from "lucide-react";
import { formatRs } from "@/lib/api";
import { Button, IconButton, Modal } from "@/components/ui";
import { CompactSummary } from "@/components/responsive/CompactSummary";
import { DetailRow } from "@/components/responsive/DetailRow";
import { SeatStatusLegend } from "./SeatStatusLegend";
import { FACILITY_LABELS, occupancyPct, type RoomDetail, type RoomResident, type Seat } from "./types";

export function RoomViewModal({
  viewing,
  seatBusy,
  onClose,
  onToggleBlock,
  onOpenResident,
  onTransfer,
}: {
  viewing: RoomDetail;
  seatBusy: number | null;
  onClose: () => void;
  onToggleBlock: (seat: Seat, block: boolean) => void;
  onOpenResident: (id: number) => void;
  onTransfer: (res: RoomResident) => void;
}) {
  const pct = occupancyPct(viewing);
  const facilities = (["ac", "cooler", "geyser"] as const)
    .filter((f) => viewing[`has_${f}`])
    .map((f) => FACILITY_LABELS[f]);

  return (
    <Modal title={`Room ${viewing.room_number}`} onClose={onClose} size="lg" variant="full" closeAffordance="back">
      <div className="grid gap-4">
        <p className="text-sm text-muted">{viewing.room_type}</p>

        <CompactSummary
          metrics={[
            { label: "Total", value: viewing.total_seats },
            { label: "Occupied", value: viewing.occupied_seats },
            { label: "Available", value: viewing.vacant_seats, tone: "success" },
            { label: "Blocked", value: viewing.blocked_seats, tone: viewing.blocked_seats > 0 ? "muted" : "default" },
          ]}
          progress={{ value: pct, label: "Occupancy" }}
          meta={
            <>
              {viewing.default_rent ? (
                <span className="text-xs text-muted">
                  Default rent <span className="font-semibold tabular-nums text-ink">{formatRs(viewing.default_rent)}/mo</span>
                </span>
              ) : null}
              {facilities.length > 0
                ? facilities.map((f) => (
                    <span key={f} className="rounded-md bg-active px-1.5 py-0.5 text-[11px] font-semibold text-brand">
                      {f}
                    </span>
                  ))
                : (
                  <span className="text-xs text-muted">No facilities</span>
                )}
            </>
          }
        />

        <section aria-label="Seat management" className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">Seats</h3>
            <SeatStatusLegend />
          </div>
          <div className="grid max-[340px]:grid-cols-1 grid-cols-2 gap-2">
            {viewing.seats.map((s) => {
              const occupant = viewing.residents.find((r) => r.seat_id === s.id);
              return (
                <div
                  key={s.id}
                  className={`flex min-h-[3.25rem] items-center gap-2 rounded-lg border px-2.5 py-2 ${
                    s.status === "occupied"
                      ? "border-brand/25 bg-active/40"
                      : s.status === "blocked"
                        ? "border-line bg-slate-50"
                        : "border-line bg-white"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                      s.status === "occupied"
                        ? "bg-brand text-white"
                        : s.status === "blocked"
                          ? "bg-slate-200 text-muted"
                          : "bg-green-100 text-success"
                    }`}
                  >
                    <BedSingle className="h-4 w-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-semibold text-ink">{s.seat_label}</p>
                    <p className="break-words text-xs capitalize text-muted">
                      {s.status}
                      {occupant ? ` · ${occupant.full_name}` : ""}
                    </p>
                  </div>
                  {s.status === "vacant" ? (
                    <button
                      type="button"
                      disabled={seatBusy === s.id}
                      onClick={() => onToggleBlock(s, true)}
                      className="inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0 rounded-md text-[10px] font-semibold text-brand hover:bg-active disabled:opacity-50 sm:h-9 sm:min-w-0 sm:flex-row sm:gap-1 sm:px-2 sm:text-xs"
                    >
                      <Ban className="h-3.5 w-3.5" aria-hidden />
                      Block
                    </button>
                  ) : null}
                  {s.status === "blocked" ? (
                    <button
                      type="button"
                      disabled={seatBusy === s.id}
                      onClick={() => onToggleBlock(s, false)}
                      className="inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0 rounded-md text-[10px] font-semibold text-brand hover:bg-active disabled:opacity-50 sm:h-9 sm:min-w-0 sm:flex-row sm:gap-1 sm:px-2 sm:text-xs"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden />
                      Unblock
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <section aria-label="Residents" className="grid gap-0">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Residents</h3>
          {viewing.residents.length === 0 ? (
            <p className="border-t border-dashed border-line px-1 py-5 text-center text-sm text-muted">
              No residents in this room yet.
            </p>
          ) : (
            <ul className="divide-y divide-line border-t border-line">
              {viewing.residents.map((res) => {
                const seat = viewing.seats.find((s) => s.id === res.seat_id);
                return (
                  <li key={res.id} className="py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-ink">{res.full_name}</p>
                        <p className="mt-0.5 break-words text-xs text-muted">{res.phone}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <IconButton
                          label={`View ${res.full_name}`}
                          icon={Eye}
                          className="h-11 w-11 sm:h-9 sm:w-9"
                          onClick={() => onOpenResident(res.id)}
                        />
                        <Button
                          variant="secondary"
                          className="h-11 px-3 text-xs sm:h-9"
                          icon={ArrowRightLeft}
                          onClick={() => onTransfer(res)}
                        >
                          Transfer
                        </Button>
                      </div>
                    </div>
                    <dl className="mt-1">
                      <DetailRow label="Seat" value={seat?.seat_label ?? "—"} />
                      <DetailRow label="Monthly rent" value={formatRs(res.monthly_total)} emphasize />
                      <DetailRow label="Base" value={formatRs(res.monthly_rent)} />
                      <DetailRow label="Extras" value={formatRs(res.extras_total)} />
                    </dl>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
