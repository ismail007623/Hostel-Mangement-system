/* Resident My Room: my own accommodation only. Room amenities are
   separate from my additional charges (AC / Cooler / Geyser), which
   are billed on top of base rent. Transfer history comes from the
   backend — moves made before it existed have no rows. */

"use client";

import { useEffect, useState } from "react";
import { ArrowRight, BedDouble, Fan, Flame, History, Plus, ShieldCheck, Snowflake, type LucideIcon } from "lucide-react";
import { api, ApiError, formatDate, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import { Card, EmptyState, ErrorBox, Loading, SectionTitle, StatusPill } from "@/components/ui";

interface MyRoom {
  full_name: string;
  hostel_name: string | null;
  building_name: string | null;
  portion_name: string | null;
  room_number: string | null;
  seat_label: string | null;
  seat_count: number | null;
  monthly_rent: number;
  extras?: { name: string; monthly_amount: number; is_active: boolean }[];
  extras_total?: number;
  monthly_total?: number;
  start_date: string;
  next_due_date: string;
  security_paid: number;
  status: string;
  notice_date: string | null;
  expected_checkout_date: string | null;
  checkout_date: string | null;
  transfers: {
    id: number;
    from_building_name: string | null;
    from_room_number: string | null;
    from_seat_label: string | null;
    to_building_name: string | null;
    to_room_number: string | null;
    to_seat_label: string | null;
    created_at: string | null;
  }[];
}

const EXTRA_ICONS: Record<string, LucideIcon> = {
  AC: Snowflake,
  Cooler: Fan,
  Geyser: Flame,
};

export default function ResidentRoomPage() {
  const { t } = useLang();
  const [room, setRoom] = useState<MyRoom | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<MyRoom>("/api/v1/resident/my-room", { auth: true })
      .then(setRoom)
      .catch((err) => setError(err instanceof ApiError ? err.message : t.tryAgain))
      .finally(() => setLoading(false));
  }, [t]);

  const activeExtras = (room?.extras ?? []).filter((e) => e.is_active);
  const statusLabel =
    room?.status === "on_notice" ? "On Notice" : room?.status === "checked_out" ? "Checked Out" : "Active";

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.myRoom} sub="Your accommodation, charges and move history." />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : room ? (
        <div className="grid gap-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">
                {room.building_name ? `${room.building_name} · ` : ""}Room {room.room_number ?? "—"}
                {room.seat_label ? ` · Seat ${room.seat_label}` : ""}
              </h2>
              <span className="ms-auto">
                <StatusPill status={room.status} label={statusLabel} />
              </span>
            </div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Hostel</dt>
                <dd className="font-semibold text-ink">{room.hostel_name ?? "—"}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Room capacity</dt>
                <dd className="font-semibold text-ink">
                  {room.seat_count ? `${room.seat_count}-seater` : "—"}
                </dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Joining date</dt>
                <dd className="font-semibold text-ink">{formatDate(room.start_date)}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Monthly rent</dt>
                <dd className="font-semibold text-ink">
                  {formatRs(room.monthly_total ?? room.monthly_rent)}
                  <span className="block text-xs font-normal text-muted">
                    Base {formatRs(room.monthly_rent)}
                    {activeExtras.length > 0 ? ` + ${formatRs(room.extras_total ?? 0)} extras` : ""}
                  </span>
                </dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Next due date</dt>
                <dd className="font-semibold text-ink">{formatDate(room.next_due_date)}</dd>
              </div>
              {room.portion_name ? (
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Portion</dt>
                  <dd className="font-semibold text-ink">{room.portion_name}</dd>
                </div>
              ) : null}
            </dl>
          </Card>

          <Card>
            <h2 className="text-lg font-semibold text-ink">Your additional charges</h2>
            <p className="mt-1 text-sm text-muted">
              These are charged on top of base rent. Room facilities are not charged automatically.
            </p>
            {activeExtras.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No additional charges. Base rent only.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {activeExtras.map((e) => {
                  const Icon = EXTRA_ICONS[e.name] ?? Plus;
                  return (
                    <li key={e.name} className="flex items-center gap-3 rounded-card bg-page px-3 py-2.5">
                      <Icon className="h-5 w-5 shrink-0 text-brand" aria-hidden />
                      <span className="text-sm font-semibold text-ink">{e.name}</span>
                      <span className="ms-auto text-sm font-semibold text-ink">{formatRs(e.monthly_amount)}/mo</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <ShieldCheck className="h-5 w-5 text-brand" aria-hidden />
              Security deposit
            </h2>
            <dl className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Deposit received</dt>
                <dd className="font-semibold text-ink">{formatRs(room.security_paid)}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Deductions</dt>
                <dd className="font-semibold text-ink">Rs 0</dd>
                <dd className="text-xs text-muted">No deductions recorded</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Refundable balance</dt>
                <dd className="font-semibold text-ink">{formatRs(room.security_paid)}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted">
              The deposit is kept separate from rent. Any refund is settled by Qari Sahib at checkout.
            </p>
          </Card>

          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <History className="h-5 w-5 text-brand" aria-hidden />
              Transfer history
            </h2>
            {room.transfers.length === 0 ? (
              <EmptyState icon={BedDouble} title="No transfers yet." description="You have stayed in the same room since joining." />
            ) : (
              <ul className="mt-3 grid gap-2">
                {room.transfers.map((tr) => (
                  <li key={tr.id} className="flex flex-wrap items-center gap-2 rounded-card bg-page px-3 py-2.5 text-sm">
                    <span className="font-semibold text-ink">
                      {tr.from_building_name ?? ""} Room {tr.from_room_number ?? "—"}
                      {tr.from_seat_label ? ` · Seat ${tr.from_seat_label}` : ""}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    <span className="font-semibold text-ink">
                      {tr.to_building_name ?? ""} Room {tr.to_room_number ?? "—"}
                      {tr.to_seat_label ? ` · Seat ${tr.to_seat_label}` : ""}
                    </span>
                    <span className="ms-auto text-xs text-muted">{formatDate(tr.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </ResidentShell>
  );
}
