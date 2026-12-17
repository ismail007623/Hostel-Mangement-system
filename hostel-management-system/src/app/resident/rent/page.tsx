/* Resident My Rent: my own ledger, straight from the backend.
   Totals, cycle breakdowns and statuses all come from
   GET /api/v1/resident/rent/ledger — the page never recalculates
   balances. Partial and overdue are shown as separate pills so a
   partly-paid cycle is never hidden behind "overdue". */

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { api, ApiError, formatDate, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import {
  Card,
  EmptyState,
  ErrorBox,
  Loading,
  MetricCard,
  SectionTitle,
  StatusPill,
} from "@/components/ui";
import { Banknote, CalendarClock, ReceiptText, Wallet } from "lucide-react";

interface Cycle {
  id: number;
  start_date: string;
  due_date: string;
  final_deadline: string;
  grace_days: number;
  total_amount: number;
  base_amount: number;
  extras_amount: number;
  adjustments_amount: number;
  adjusted_total: number;
  paid_amount: number;
  remaining: number;
  status: string;
  payment_status: string;
  timing_status: string;
  is_overdue: boolean;
  is_partial: boolean;
  display_status: string;
  adjustments: { id: number; kind: string; amount: number; reason: string; effective_date: string | null; created_by_name: string | null }[];
  payments: { id: number; amount: number; method: string; payment_date: string | null; status: string }[];
}

interface Ledger {
  resident_id: number;
  full_name: string;
  phone: string;
  resident_status: string;
  start_date: string;
  monthly_rent: number;
  security_paid: number;
  cycles: Cycle[];
  total_expected: number;
  total_paid: number;
  total_outstanding: number;
  previous_unpaid: number;
  open_cycles_count: number;
  building_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
}

function CyclePills({ cycle }: { cycle: Cycle }) {
  if (cycle.payment_status === "paid") return <StatusPill status="paid" label="Paid" />;
  const pills = [];
  if (cycle.is_partial) pills.push(<StatusPill key="partial" status="partial" label="Partially paid" />);
  if (cycle.is_overdue) pills.push(<StatusPill key="overdue" status="overdue" label="Overdue" />);
  if (pills.length > 0) return <span className="flex flex-wrap gap-1">{pills}</span>;
  if (cycle.timing_status === "due") return <StatusPill status="due" label="Due" />;
  return <StatusPill status="upcoming" label="Upcoming" />;
}

export default function ResidentRentPage() {
  const { t } = useLang();
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api<Ledger>("/api/v1/resident/rent/ledger", { auth: true })
      .then(setLedger)
      .catch((err) => setError(err instanceof ApiError ? err.message : t.tryAgain))
      .finally(() => setLoading(false));
  }, [t]);

  const current = ledger?.cycles[0] ?? null;
  const previous = ledger ? ledger.cycles.slice(1) : [];

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.myRent} sub="Your rent cycles, payments and outstanding balance." />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : ledger ? (
        <div className="grid gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard
              icon={Wallet}
              label="Total payable"
              value={formatRs(ledger.total_expected)}
              sub={`${ledger.cycles.length} cycle${ledger.cycles.length === 1 ? "" : "s"} in total`}
            />
            <MetricCard
              icon={Banknote}
              label="Paid so far"
              value={formatRs(ledger.total_paid)}
              sub="Approved payments only"
              tone="success"
            />
            <MetricCard
              icon={ReceiptText}
              label="Outstanding balance"
              value={formatRs(ledger.total_outstanding)}
              sub={
                ledger.previous_unpaid > 0
                  ? `${formatRs(ledger.previous_unpaid)} from earlier cycles`
                  : ledger.open_cycles_count > 0
                    ? `${ledger.open_cycles_count} open cycle${ledger.open_cycles_count === 1 ? "" : "s"}`
                    : "All paid up"
              }
              tone={ledger.total_outstanding > 0 ? "danger" : "success"}
            />
            <MetricCard
              icon={CalendarClock}
              label="Next due date"
              value={current ? formatDate(current.due_date) : "—"}
              sub={current ? `Grace ${current.grace_days} days · Final deadline ${formatDate(current.final_deadline)}` : undefined}
            />
          </div>

          {current ? (
            <Card>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold text-ink">
                  Current cycle · {formatDate(current.start_date)} → {formatDate(current.due_date)}
                </h2>
                <span className="ms-auto">
                  <CyclePills cycle={current} />
                </span>
              </div>
              <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Base rent</dt>
                  <dd className="font-semibold text-ink">{formatRs(current.base_amount)}</dd>
                </div>
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Extra charges</dt>
                  <dd className="font-semibold text-ink">{formatRs(current.extras_amount)}</dd>
                </div>
                {current.adjustments_amount !== 0 ? (
                  <div className="rounded-card bg-page px-3 py-2">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Adjustments</dt>
                    <dd className="font-semibold text-ink">
                      {current.adjustments_amount > 0 ? "+" : ""}
                      {formatRs(current.adjustments_amount)}
                    </dd>
                  </div>
                ) : null}
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Total for this cycle</dt>
                  <dd className="font-semibold text-ink">{formatRs(current.adjusted_total)}</dd>
                </div>
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Paid</dt>
                  <dd className="font-semibold text-ink">{formatRs(current.paid_amount)}</dd>
                </div>
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Remaining</dt>
                  <dd className="font-semibold text-ink">{formatRs(current.remaining)}</dd>
                </div>
              </dl>
              {current.adjustments.length > 0 ? (
                <ul className="mt-3 grid gap-2">
                  {current.adjustments.map((a) => (
                    <li key={a.id} className="rounded-card bg-page px-3 py-2 text-sm">
                      <span className="font-semibold text-ink">
                        {a.kind === "discount" ? "Discount" : "Extra charge"}: {a.amount > 0 ? "+" : ""}
                        {formatRs(a.amount)}
                      </span>
                      <span className="block text-muted">{a.reason}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
              <p className="mt-3 text-sm text-muted">
                Due {formatDate(current.due_date)} · Grace {current.grace_days} days · Final deadline{" "}
                {formatDate(current.final_deadline)}
              </p>
              {current.remaining > 0 ? (
                <Link
                  href="/resident/pay"
                  className="mt-4 inline-flex h-11 items-center justify-center rounded-btn bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  {t.payRent}
                </Link>
              ) : null}
            </Card>
          ) : (
            <EmptyState icon={ReceiptText} title="No rent cycles yet." description="Your first cycle appears once Qari assigns your rent." />
          )}

          {previous.length > 0 ? (
            <Card>
              <h2 className="text-lg font-semibold text-ink">Previous cycles</h2>
              <ul className="mt-3 grid gap-2">
                {previous.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-card bg-page px-3 py-2.5">
                    <span className="text-sm font-semibold text-ink">
                      {formatDate(c.start_date)} → {formatDate(c.due_date)}
                    </span>
                    <span className="text-sm text-muted">
                      {formatRs(c.paid_amount)} of {formatRs(c.adjusted_total)} paid
                      {c.remaining > 0 ? ` · ${formatRs(c.remaining)} left` : ""}
                    </span>
                    <span className="ms-auto">
                      <CyclePills cycle={c} />
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}

          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <ShieldCheck className="h-5 w-5 text-brand" aria-hidden />
              Security deposit
            </h2>
            <p className="mt-2 text-sm text-muted">
              Deposit received: <strong className="text-ink">{formatRs(ledger.security_paid)}</strong> · Deductions:
              Rs 0 (none recorded) · Refundable balance:{" "}
              <strong className="text-ink">{formatRs(ledger.security_paid)}</strong>. Kept separate from rent;
              any refund is settled by Qari Sahib at checkout.
            </p>
          </Card>
        </div>
      ) : null}
    </ResidentShell>
  );
}
