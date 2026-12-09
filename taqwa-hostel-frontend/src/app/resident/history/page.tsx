/* Resident payments & history: my own payments only, with search,
   date and status filters. Rejected payments show Qari's reason and
   a link to send a corrected payment. Receipts download for
   approved (and reversed) payments. */

"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { History, ReceiptText } from "lucide-react";
import { api, ApiError, downloadFile, formatDate, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Input,
  Loading,
  SearchInput,
  SectionTitle,
  Select,
  StatusPill,
  Toolbar,
} from "@/components/ui";

interface Payment {
  id: number;
  reference: string | null;
  amount: number;
  method: string;
  method_detail: string | null;
  transaction_ref: string | null;
  payment_date: string | null;
  status: string;
  reject_reason: string | null;
  cycle?: { start_date: string; due_date: string } | null;
}

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending Verification" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "reversed", label: "Reversed" },
];

export default function ResidentHistoryPage() {
  const { t } = useLang();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [status, setStatus] = useState("all");

  useEffect(() => {
    api<{ cycles: unknown[]; payments: Payment[] }>("/api/v1/resident/rent-history", { auth: true })
      .then((d) => setPayments(d.payments ?? []))
      .catch((err) => setError(err instanceof ApiError ? err.message : t.tryAgain))
      .finally(() => setLoading(false));
  }, [t]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return payments.filter((p) => {
      if (status !== "all" && p.status !== status) return false;
      if (from && (p.payment_date ?? "") < from) return false;
      if (to && (p.payment_date ?? "") > to) return false;
      if (!q) return true;
      return [p.reference ?? "", p.method, p.method_detail ?? "", p.transaction_ref ?? "", String(p.amount)]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [payments, search, from, to, status]);

  const hasFilters = search !== "" || from !== "" || to !== "" || status !== "all";

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.paymentsHistory} sub="Every payment you sent, and its receipt." />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={History}
          title="No payments yet."
          description="Payments you send from Pay rent will appear here."
          action={
            <Link
              href="/resident/pay"
              className="inline-flex h-11 items-center justify-center rounded-btn bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              {t.payRent}
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4">
          <Card>
            <Toolbar>
              <SearchInput value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, method or amount" />
              <Input label="From" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              <Input label="To" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              <Select
                label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                options={STATUS_OPTIONS}
              />
              {hasFilters ? (
                <Button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setFrom("");
                    setTo("");
                    setStatus("all");
                  }}
                >
                  Clear filters
                </Button>
              ) : null}
            </Toolbar>
            <p className="mt-3 text-sm text-muted">
              Showing {visible.length} of {payments.length} payments.
            </p>
          </Card>

          {visible.length === 0 ? (
            <EmptyState icon={History} title="No payments match these filters." description="Try clearing the filters." />
          ) : (
            <ul className="grid gap-3">
              {visible.map((p) => (
                <li key={p.id}>
                  <Card>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold text-ink">{p.reference ?? `Payment #${p.id}`}</span>
                      <span className="ms-auto">
                        <StatusPill status={p.status} label={p.status === "pending" ? "Pending Verification" : undefined} />
                      </span>
                    </div>
                    <dl className="mt-3 grid gap-2 sm:grid-cols-2">
                      <div className="rounded-card bg-page px-3 py-2">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Amount</dt>
                        <dd className="font-semibold text-ink">{formatRs(p.amount)}</dd>
                      </div>
                      <div className="rounded-card bg-page px-3 py-2">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Method</dt>
                        <dd className="font-semibold text-ink">
                          {p.method}
                          {p.method_detail ? ` · ${p.method_detail}` : ""}
                        </dd>
                      </div>
                      <div className="rounded-card bg-page px-3 py-2">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Payment date</dt>
                        <dd className="font-semibold text-ink">{formatDate(p.payment_date)}</dd>
                      </div>
                      <div className="rounded-card bg-page px-3 py-2">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Rent cycle</dt>
                        <dd className="font-semibold text-ink">
                          {p.cycle ? `${formatDate(p.cycle.start_date)} → ${formatDate(p.cycle.due_date)}` : "—"}
                        </dd>
                      </div>
                      {p.transaction_ref ? (
                        <div className="rounded-card bg-page px-3 py-2 sm:col-span-2">
                          <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Transaction reference</dt>
                          <dd className="font-mono font-semibold text-ink">{p.transaction_ref}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {p.status === "rejected" && p.reject_reason ? (
                      <p className="mt-3 rounded-card bg-red-50 px-3 py-2 text-sm font-medium text-danger">
                        Qari&apos;s reason: {p.reject_reason}
                      </p>
                    ) : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {p.status === "approved" || p.status === "reversed" ? (
                        <button
                          type="button"
                          onClick={() =>
                            void downloadFile(
                              `/api/v1/resident/payments/${p.id}/receipt`,
                              `receipt-${p.reference ?? p.id}.pdf`
                            ).catch(() => setError(t.tryAgain))
                          }
                          className="inline-flex h-11 items-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-800"
                        >
                          <ReceiptText className="h-4 w-4" aria-hidden />
                          Receipt
                        </button>
                      ) : null}
                      {p.status === "rejected" ? (
                        <Link
                          href="/resident/pay"
                          className="inline-flex h-11 items-center justify-center rounded-btn bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-page"
                        >
                          Send a corrected payment
                        </Link>
                      ) : null}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </ResidentShell>
  );
}
