"use client";

import { CreditCard, Plus } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import {
  Button,
  ErrorBox,
  Input,
  Loading,
  Modal,
  Select,
  StatusPill,
} from "@/components/ui";
import { AccomChips } from "@/components/responsive/AccomChips";
import { DetailActions } from "@/components/responsive/DetailActions";
import { DetailIdentity } from "@/components/responsive/DetailIdentity";
import { DetailRow } from "@/components/responsive/DetailRow";
import { initials, residentStatusLabel, type Ledger, type OverviewRow } from "./types";

export function RentLedgerModal({
  overviewRow,
  ledger,
  loading,
  adjustCycleId,
  adjustKind,
  adjustAmount,
  adjustReason,
  adjustBusy,
  adjustError,
  onClose,
  onRecordPayment,
  onToggleAdjust,
  onAdjustKind,
  onAdjustAmount,
  onAdjustReason,
  onSubmitAdjustment,
}: {
  overviewRow: OverviewRow;
  ledger: Ledger | null;
  loading: boolean;
  adjustCycleId: number | null;
  adjustKind: "discount" | "charge";
  adjustAmount: string;
  adjustReason: string;
  adjustBusy: boolean;
  adjustError: string;
  onClose: () => void;
  onRecordPayment: () => void;
  onToggleAdjust: (cycleId: number) => void;
  onAdjustKind: (v: "discount" | "charge") => void;
  onAdjustAmount: (v: string) => void;
  onAdjustReason: (v: string) => void;
  onSubmitAdjustment: (cycleId: number) => void;
}) {
  const hasOpen = overviewRow.cycles.some((c) => c.remaining > 0);
  const firstOpenCycleId = overviewRow.cycles.find((c) => c.remaining > 0)?.id ?? null;

  return (
    <Modal
      title={`Rent Details — ${overviewRow.full_name}`}
      size="lg"
      variant="sheet"
      closeAffordance="close"
      onClose={onClose}
      footerClassName="!p-3 sm:!px-5 sm:!py-4"
      footer={
        <DetailActions>
          {!hasOpen ? (
            <Button variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={onClose}>
              Close
            </Button>
          ) : null}
          {hasOpen && firstOpenCycleId != null ? (
            <Button
              variant="secondary"
              icon={Plus}
              className="min-h-11 w-full flex-1 sm:w-auto"
              onClick={() => onToggleAdjust(firstOpenCycleId)}
            >
              {adjustCycleId === firstOpenCycleId ? "Cancel adjustment" : "Add adjustment"}
            </Button>
          ) : null}
          {hasOpen ? (
            <Button
              variant="primary"
              icon={CreditCard}
              className="min-h-11 w-full flex-1 sm:w-auto"
              onClick={onRecordPayment}
            >
              Record payment
            </Button>
          ) : null}
        </DetailActions>
      }
    >
      {loading || !ledger ? (
        <Loading label="Loading ledger…" />
      ) : (
        <div className="grid gap-3">
          <div className="rounded-card border border-line bg-white p-3.5">
            <DetailIdentity
              initials={initials(ledger.full_name)}
              title={ledger.full_name}
              status={
                <StatusPill status={ledger.resident_status} label={residentStatusLabel(ledger.resident_status)} />
              }
              statusPosition="end"
              subtitle={ledger.phone}
              avatarShape="square"
            />
            <div className="mt-3">
              <AccomChips
                building={ledger.building_name ?? undefined}
                room={ledger.room_number ?? undefined}
                seat={ledger.seat_label ?? undefined}
                variant="tiles"
              />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-line pt-3">
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">Resident since</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{formatDate(ledger.start_date)}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted">Security deposit</dt>
                <dd className="mt-0.5 text-sm font-semibold text-ink">{formatRs(ledger.security_paid)}</dd>
              </div>
            </dl>
          </div>

          {/* Outstanding banner panel — SS4 beige block */}
          <div className="overflow-hidden rounded-card border border-line">
            <div
              className={`px-3.5 py-3 ${
                ledger.total_outstanding > 0 ? "bg-[#FFF8F0]" : "bg-active"
              }`}
            >
              <p
                className={`text-xs font-semibold uppercase tracking-wide ${
                  ledger.total_outstanding > 0 ? "text-[#9A6700]" : "text-success"
                }`}
              >
                Outstanding Balance
              </p>
              <p
                className={`mt-0.5 text-2xl font-bold tabular-nums ${
                  ledger.total_outstanding > 0 ? "text-[#9A6700]" : "text-success"
                }`}
              >
                {formatRs(ledger.total_outstanding)}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 bg-white p-3.5">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Total Expected</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">{formatRs(ledger.total_expected)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Paid</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-success">{formatRs(ledger.total_paid)}</p>
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">Previous Unpaid</p>
                <p className="mt-0.5 text-sm font-bold tabular-nums text-ink">{formatRs(ledger.previous_unpaid)}</p>
              </div>
            </div>
          </div>

          <section className="grid gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Billing cycle</h3>
            <ul className="grid gap-3">
              {ledger.cycles.map((c) => (
                <li key={c.id} className="rounded-card border border-line bg-white p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {formatDate(c.start_date)} – {formatDate(c.due_date)}
                    </p>
                    {c.remaining === 0 ? (
                      <StatusPill status="paid" label="Paid" />
                    ) : c.is_partial && c.is_overdue ? (
                      <span className="flex flex-wrap gap-1">
                        <StatusPill status="partial" label="Partially paid" />
                        <StatusPill status="overdue" label="Overdue" />
                      </span>
                    ) : (
                      <StatusPill
                        status={
                          c.timing_status === "overdue"
                            ? "overdue"
                            : c.timing_status === "upcoming"
                              ? "upcoming"
                              : "due"
                        }
                        label={c.display_status}
                      />
                    )}
                  </div>

                  <dl className="mt-1">
                    <DetailRow label="Base rent" value={formatRs(c.base_amount)} inline />
                    <DetailRow label="Extras" value={formatRs(c.extras_amount)} inline />
                    <DetailRow
                      label="Adjustments"
                      value={c.adjustments_amount === 0 ? "—" : formatRs(c.adjustments_amount)}
                      inline
                    />
                    <DetailRow label="Total payable" value={formatRs(c.adjusted_total)} emphasize inline />
                    <DetailRow label="Paid" value={formatRs(c.paid_amount)} inline />
                  </dl>

                  <div
                    className={`mt-2 flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 ${
                      c.remaining > 0 ? "bg-[#FFF8F0]" : "bg-active"
                    }`}
                  >
                    <span
                      className={`text-sm font-semibold ${
                        c.remaining > 0 ? "text-[#9A6700]" : "text-success"
                      }`}
                    >
                      Outstanding
                    </span>
                    <span className="text-sm font-bold tabular-nums text-ink">{formatRs(c.remaining)}</span>
                  </div>

                  {c.adjustments.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      <p className="text-xs font-semibold text-muted">Adjustments</p>
                      {c.adjustments.map((a) => (
                        <p key={a.id} className="break-words text-sm text-ink">
                          {a.kind === "discount" ? "Discount" : "Charge"} {formatRs(a.amount)} — {a.reason}
                          <span className="text-muted">
                            {" "}
                            · {a.created_by ?? "Admin"} · {formatDate(a.effective_date)}
                          </span>
                        </p>
                      ))}
                    </div>
                  ) : null}

                  {c.payments.length > 0 ? (
                    <div className="mt-2 space-y-1">
                      <p className="text-xs font-semibold text-muted">Payments</p>
                      {c.payments.map((p) => (
                        <p key={p.id} className="flex flex-wrap items-center gap-1.5 text-sm text-ink">
                          <span>
                            {formatRs(p.amount)} · {p.method} ·{" "}
                            {p.payment_date ? formatDate(p.payment_date) : "—"}
                          </span>
                          <StatusPill status={p.status} label={p.status} />
                          {p.status === "rejected" && p.reject_reason ? (
                            <span className="text-muted">— {p.reject_reason}</span>
                          ) : null}
                        </p>
                      ))}
                    </div>
                  ) : null}

                  {adjustCycleId === c.id ? (
                    <div className="mt-3 grid gap-3 border-t border-line pt-3" id={`adjust-cycle-${c.id}`}>
                      <p className="text-sm font-semibold text-ink">One-time adjustment — reason required</p>
                      {adjustError ? <ErrorBox message={adjustError} /> : null}
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Select
                          label="Type"
                          value={adjustKind}
                          onChange={(e) => onAdjustKind(e.target.value as "discount" | "charge")}
                          options={[
                            { value: "discount", label: "Discount" },
                            { value: "charge", label: "Extra charge" },
                          ]}
                        />
                        <Input
                          label="Amount (Rs)"
                          type="number"
                          min={1}
                          value={adjustAmount}
                          onChange={(e) => onAdjustAmount(e.target.value)}
                        />
                        <Input
                          label="Reason"
                          value={adjustReason}
                          onChange={(e) => onAdjustReason(e.target.value)}
                          placeholder="Why this adjustment?"
                        />
                      </div>
                      <div>
                        <Button className="min-h-11" onClick={() => onSubmitAdjustment(c.id)} loading={adjustBusy}>
                          Save adjustment
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </Modal>
  );
}
