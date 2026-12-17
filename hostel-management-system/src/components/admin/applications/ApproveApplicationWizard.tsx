"use client";

import { BedSingle, Check, CheckCircle2, Fan, Flame, Snowflake } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import { EXTRA_PRESETS } from "@/components/ExtraCharges";
import PersonCard, { type PersonCardData } from "@/components/PersonCard";
import { SeatStatusLegend } from "@/components/admin/rooms/SeatStatusLegend";
import { DetailRow } from "@/components/responsive/DetailRow";
import { Button, ErrorBox, Input, Modal, Select, inputCls } from "@/components/ui";
import type { Application, Building, Room, Seat } from "./types";

const WIZARD_STEPS = ["Review", "Accommodation", "Rent & security"] as const;

const AMENITY_ICON: Record<string, typeof Snowflake> = {
  AC: Snowflake,
  Cooler: Fan,
  Geyser: Flame,
};

function seatChipClass(status: string, selected: boolean): string {
  if (status === "vacant") {
    return selected
      ? "border-brand bg-active text-brand"
      : "border-line bg-white text-ink hover:border-brand/40";
  }
  if (status === "occupied") return "cursor-not-allowed border-transparent bg-brand text-white opacity-90";
  return "cursor-not-allowed border-transparent bg-slate-200 text-muted";
}

export function ApproveApplicationWizard({
  application,
  step,
  buildings,
  buildingId,
  rooms,
  roomId,
  seats,
  seatId,
  joiningDate,
  rent,
  security,
  extraOn,
  extraAmount,
  defaultExtras,
  monthlyTotal,
  extrasTotal,
  actionError,
  actionSaving,
  approvedResident,
  onClose,
  onStep,
  onBuilding,
  onRoom,
  onSeat,
  onJoiningDate,
  onRent,
  onSecurity,
  onExtraToggle,
  onExtraAmount,
  onUseRoomDefault,
  onApprove,
}: {
  application: Application;
  step: number;
  buildings: Building[];
  buildingId: string;
  rooms: Room[];
  roomId: string;
  seats: Seat[];
  seatId: string;
  joiningDate: string;
  rent: string;
  security: string;
  extraOn: Record<string, boolean>;
  extraAmount: Record<string, string>;
  defaultExtras: Record<string, number>;
  monthlyTotal: number;
  extrasTotal: number;
  actionError: string;
  actionSaving: boolean;
  approvedResident: PersonCardData | null;
  onClose: () => void;
  onStep: (step: number) => void;
  onBuilding: (id: string) => void;
  onRoom: (id: string) => void;
  onSeat: (id: string) => void;
  onJoiningDate: (v: string) => void;
  onRent: (v: string) => void;
  onSecurity: (v: string) => void;
  onExtraToggle: (name: string, on: boolean) => void;
  onExtraAmount: (name: string, amount: string) => void;
  onUseRoomDefault: () => void;
  onApprove: () => void;
}) {
  const selectedRoom = rooms.find((r) => String(r.id) === roomId);

  if (approvedResident) {
    return (
      <Modal
        title="Resident created"
        size="lg"
        variant="sheet"
        onClose={onClose}
        footer={
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        }
      >
        <div className="grid gap-4">
          <p className="flex items-start gap-2 text-sm font-medium text-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            {application.full_name} is now a resident. Their first rent cycle has started.
          </p>
          <div className="rounded-card border border-line px-3 py-2.5 text-sm text-ink">
            <p className="font-semibold">Resident login</p>
            <p className="mt-1 text-muted">
              Phone: <span className="font-semibold text-ink">{approvedResident.phone}</span> — password: the one
              they set when they applied. Share it on WhatsApp yourself.
            </p>
          </div>
          <PersonCard person={approvedResident} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title={`Approve — ${application.full_name}`}
      size="lg"
      variant="full"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={actionSaving}>
            Cancel
          </Button>
          {step > 1 ? (
            <Button variant="secondary" onClick={() => onStep(step - 1)} disabled={actionSaving}>
              Back
            </Button>
          ) : null}
          {step < 3 ? (
            <Button
              variant="primary"
              onClick={() => {
                if (step === 2 && !seatId) return;
                onStep(step + 1);
              }}
              disabled={step === 2 && !seatId}
            >
              Continue
            </Button>
          ) : (
            <Button variant="primary" disabled={!seatId || actionSaving} loading={actionSaving} onClick={onApprove}>
              Approve & create resident
            </Button>
          )}
        </>
      }
    >
      <div className="grid gap-4">
        <ol className="mb-1 flex" aria-label="Approval progress">
          {WIZARD_STEPS.map((label, i) => {
            const n = i + 1;
            const done = n < step;
            const current = n === step;
            return (
              <li key={label} className="relative flex min-w-0 flex-1 flex-col items-center">
                {i < WIZARD_STEPS.length - 1 ? (
                  <span
                    className={`absolute left-[calc(50%+1rem)] right-[calc(-50%+1rem)] top-4 h-0.5 -translate-y-1/2 rounded-full ${
                      step > n ? "bg-brand" : "bg-line"
                    }`}
                    aria-hidden
                  />
                ) : null}
                <span
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold ${
                    current || done ? "bg-brand text-white" : "border border-line bg-white text-muted"
                  }`}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden /> : n}
                </span>
                <span
                  className={`mt-1.5 hidden truncate px-1 text-center text-[11px] font-medium sm:block ${
                    current || done ? "text-ink" : "text-muted"
                  }`}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>

        {actionError ? <ErrorBox message={actionError} /> : null}

        {step === 1 ? (
          <dl className="grid gap-3 sm:grid-cols-2">
            <DetailRow label="Full name" value={application.full_name} />
            <DetailRow label="Father's name" value={application.father_name} />
            <DetailRow label="Phone" value={application.phone} />
            <DetailRow label="Guardian phone" value={application.guardian_phone} />
            <DetailRow label="CNIC" value={application.cnic_number} />
            <DetailRow label="Preferred accommodation" value={application.preferred_room_type ?? "—"} />
            <DetailRow label="Monthly rent (stated)" value={`${formatRs(application.monthly_rent)}/mo`} />
            <DetailRow label="Security (stated)" value={formatRs(application.security_paid)} />
            <DetailRow label="Joining date (stated)" value={formatDate(application.start_date)} />
            <DetailRow label="Applied on" value={formatDate(application.created_at)} />
          </dl>
        ) : null}

        {step === 2 ? (
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Building"
                required
                value={buildingId}
                onChange={(e) => onBuilding(e.target.value)}
                options={[
                  { value: "", label: "Pick a building" },
                  ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
                ]}
              />
              <Select
                label="Room"
                required
                value={roomId}
                disabled={!buildingId}
                onChange={(e) => onRoom(e.target.value)}
                options={[
                  { value: "", label: buildingId ? "Pick a room" : "Pick a building first" },
                  ...rooms.map((r) => ({
                    value: String(r.id),
                    label: `Room ${r.room_number} · ${r.room_type}`,
                  })),
                ]}
              />
            </div>

            <div>
              <p className="mb-1.5 text-sm font-semibold text-ink">Seat</p>
              <SeatStatusLegend className="mb-2" />
              {!roomId ? (
                <p className="text-sm text-muted">Pick a room to see seats.</p>
              ) : seats.length === 0 ? (
                <p className="text-sm text-muted">No seats found for this room.</p>
              ) : (
                <div className="flex flex-wrap gap-2" role="listbox" aria-label="Seats">
                  {seats.map((s) => {
                    const selected = seatId === String(s.id);
                    const selectable = s.status === "vacant";
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={!selectable}
                        title={s.status}
                        onClick={() => selectable && onSeat(String(s.id))}
                        className={`inline-flex h-10 items-center gap-1.5 rounded-card border px-3 text-sm font-semibold transition-colors ${seatChipClass(
                          s.status,
                          selected,
                        )}`}
                      >
                        <BedSingle className="h-4 w-4" aria-hidden />
                        {s.seat_label}
                      </button>
                    );
                  })}
                </div>
              )}
              {!seatId && roomId ? (
                <p className="mt-1 text-xs text-muted">Select an available seat to continue.</p>
              ) : null}
            </div>

            {selectedRoom?.default_rent ? (
              <p className="text-sm text-muted">
                Room default rent is {formatRs(selectedRoom.default_rent)}/mo.{" "}
                <button type="button" className="font-semibold text-brand hover:underline" onClick={onUseRoomDefault}>
                  Use room default
                </button>
              </p>
            ) : null}

            <Input
              label="Joining date"
              type="date"
              value={joiningDate}
              onChange={(e) => onJoiningDate(e.target.value)}
              helperText="Seat availability is rechecked when you approve."
            />
          </div>
        ) : null}

        {step === 3 ? (
          <div className="grid gap-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Base monthly rent (Rs)"
                type="number"
                min={1}
                required
                value={rent}
                onChange={(e) => onRent(e.target.value)}
              />
              <Input
                label="Security deposit (Rs)"
                type="number"
                min={0}
                value={security}
                onChange={(e) => onSecurity(e.target.value)}
              />
            </div>
            <div>
              <p className="mb-1 text-sm font-semibold text-ink">
                Extra charges <span className="font-normal text-muted">(optional)</span>
              </p>
              <p className="mb-2 text-xs text-muted">Apply from the first cycle — never automatic.</p>
              <div className="grid gap-2">
                {EXTRA_PRESETS.map((p) => {
                  const Icon = AMENITY_ICON[p] ?? Flame;
                  return (
                    <div key={p} className="flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                        <input
                          type="checkbox"
                          checked={!!extraOn[p]}
                          onChange={(e) => {
                            const on = e.target.checked;
                            onExtraToggle(p, on);
                            if (on && !extraAmount[p] && defaultExtras[p] > 0) {
                              onExtraAmount(p, String(defaultExtras[p]));
                            }
                          }}
                          className="h-4 w-4 accent-[#103D30]"
                        />
                        <Icon className="h-4 w-4 text-brand" aria-hidden />
                        {p}
                      </label>
                      <input
                        aria-label={`${p} amount per month`}
                        className={`${inputCls} w-full min-w-0 sm:w-28`}
                        type="number"
                        min={1}
                        placeholder="Rs/mo"
                        disabled={!extraOn[p]}
                        value={extraAmount[p] ?? ""}
                        onChange={(e) => onExtraAmount(p, e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="rounded-card border border-line bg-page px-3 py-2.5 text-sm font-semibold text-ink">
              Total monthly rent: {formatRs(monthlyTotal)}/mo
              {extrasTotal > 0 ? ` (${formatRs(Number(rent) || 0)} base + ${formatRs(extrasTotal)} extras)` : ""}
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
