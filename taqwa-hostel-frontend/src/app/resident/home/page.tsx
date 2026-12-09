/* Resident dashboard: welcome, room, rent, status and quick
   actions. Every number comes from GET /api/v1/resident/dashboard
   — the page never sums cycles or payments itself. */

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Banknote, BedDouble, CalendarClock, Clock, MessageCircle, ReceiptText, Wallet } from "lucide-react";
import { api, ApiError, downloadFile, formatDate, formatRs, waLink } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import { Card, ErrorBox, Loading, MetricCard, SectionTitle, StatusPill } from "@/components/ui";

interface Dashboard {
  full_name: string;
  phone: string;
  status: string;
  notice_date: string | null;
  expected_checkout_date: string | null;
  notice_remaining_days: number | null;
  checkout_date: string | null;
  room: {
    hostel_name: string | null;
    building_name: string | null;
    room_number: string | null;
    seat_label: string | null;
    seat_count: number | null;
  };
  monthly_total: number;
  monthly_rent: number;
  outstanding: number;
  total_paid: number;
  total_expected: number;
  previous_unpaid: number;
  open_cycles_count: number;
  next_due_date: string | null;
  security_paid: number;
  pending_payments_count: number;
  pending_payments_amount: number;
  latest_approved_payment: { id: number; reference: string | null } | null;
  hostel: { name: string | null; contact_phone: string | null; whatsapp_number: string | null };
}

export default function ResidentHomePage() {
  const { t } = useLang();
  const [data, setData] = useState<Dashboard | null>(null);
  const [rules, setRules] = useState<{ rules_text: string | null; hostel_timings: string | null } | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api<Dashboard>("/api/v1/resident/dashboard", { auth: true }),
      api<{ rules_text: string | null; hostel_timings: string | null }>("/api/v1/public/hostel").catch(() => null),
    ])
      .then(([d, h]) => {
        setData(d);
        setRules(h);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : t.tryAgain))
      .finally(() => setLoading(false));
  }, [t]);

  const statusLabel =
    data?.status === "on_notice" ? "On Notice" : data?.status === "checked_out" ? "Checked Out" : "Active";
  const contactPhone = data?.hostel.whatsapp_number ?? data?.hostel.contact_phone;

  return (
    <ResidentShell>
      <SectionTitle
        eyebrow={t.resident}
        title={t.dashboard}
        sub={data ? `Welcome back, ${data.full_name}.` : "Your room, your rent, and your payments."}
      />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : data ? (
        <div className="grid gap-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill status={data.status} label={statusLabel} />
              <span className="text-sm text-muted">
                {data.room.building_name ? `${data.room.building_name} · ` : ""}
                {data.room.room_number ? `Room ${data.room.room_number}` : "No room assigned yet"}
                {data.room.seat_label ? ` · Seat ${data.room.seat_label}` : ""}
              </span>
            </div>
            {data.status === "on_notice" ? (
              <p className="mt-2 text-sm text-muted">
                Notice started {formatDate(data.notice_date)}
                {data.expected_checkout_date ? ` · Expected checkout ${formatDate(data.expected_checkout_date)}` : ""}
                {data.notice_remaining_days !== null
                  ? ` · ${data.notice_remaining_days} day${data.notice_remaining_days === 1 ? "" : "s"} left`
                  : ""}
              </p>
            ) : null}
            {data.status === "checked_out" ? (
              <p className="mt-2 text-sm text-muted">
                Checked out {formatDate(data.checkout_date)}
                {data.outstanding > 0
                  ? ` · ${formatRs(data.outstanding)} still due — please clear it with Qari Sahib.`
                  : " · Nothing outstanding."}
              </p>
            ) : null}
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <MetricCard
              icon={BedDouble}
              label="My room"
              value={
                data.room.room_number
                  ? `Room ${data.room.room_number}${data.room.seat_label ? ` · Seat ${data.room.seat_label}` : ""}`
                  : "—"
              }
              sub={data.room.building_name ?? undefined}
            />
            <MetricCard
              icon={Wallet}
              label="Monthly rent"
              value={formatRs(data.monthly_total)}
              sub={data.monthly_total !== data.monthly_rent ? `Base ${formatRs(data.monthly_rent)} + extras` : "Base rent"}
            />
            <MetricCard
              icon={Banknote}
              label="Outstanding balance"
              value={formatRs(data.outstanding)}
              sub={
                data.outstanding > 0
                  ? `${data.open_cycles_count} open cycle${data.open_cycles_count === 1 ? "" : "s"}${data.previous_unpaid > 0 ? ` · ${formatRs(data.previous_unpaid)} from earlier cycles` : ""}`
                  : "All paid up"
              }
              tone={data.outstanding > 0 ? "danger" : "success"}
            />
            <MetricCard
              icon={CalendarClock}
              label="Next rent due"
              value={data.next_due_date ? formatDate(data.next_due_date) : "—"}
              sub={data.next_due_date ? `${formatRs(data.outstanding)} due` : "No open rent"}
            />
          </div>

          {data.pending_payments_count > 0 ? (
            <Card className="border-line bg-amber-50">
              <p className="flex items-start gap-2 text-sm font-semibold text-ink">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-warning" aria-hidden />
                {data.pending_payments_count} payment{data.pending_payments_count === 1 ? "" : "s"} waiting for
                Qari&apos;s approval ({formatRs(data.pending_payments_amount)}). Your balance will update once
                approved.
              </p>
              <Link
                href="/resident/history"
                className="mt-3 inline-flex h-11 items-center justify-center rounded-btn bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-page"
              >
                View payments
              </Link>
            </Card>
          ) : null}

          {data.outstanding > 0 && data.status !== "checked_out" ? (
            <Card className="border-line bg-active">
              <p className="text-sm font-semibold text-ink">
                Rent reminder: {formatRs(data.outstanding)} outstanding
                {data.next_due_date ? `, next due ${formatDate(data.next_due_date)}` : ""}.
              </p>
              <Link
                href="/resident/pay"
                className="mt-3 inline-flex h-11 items-center justify-center rounded-btn bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-800"
              >
                {t.payRent}
              </Link>
            </Card>
          ) : null}

          <Card>
            <h2 className="text-lg font-semibold text-ink">Quick actions</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <Link
                href="/resident/pay"
                className="flex h-11 items-center justify-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-800"
              >
                <Wallet className="h-4 w-4" aria-hidden />
                {t.payRent}
              </Link>
              <Link
                href="/resident/rent"
                className="flex h-11 items-center justify-center gap-2 rounded-btn bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-page"
              >
                <ReceiptText className="h-4 w-4" aria-hidden />
                View rent details
              </Link>
              {data.latest_approved_payment ? (
                <button
                  type="button"
                  onClick={() =>
                    void downloadFile(
                      `/api/v1/resident/payments/${data.latest_approved_payment?.id}/receipt`,
                      `receipt-${data.latest_approved_payment?.reference ?? data.latest_approved_payment?.id}.pdf`
                    ).catch(() => setError(t.tryAgain))
                  }
                  className="flex h-11 items-center justify-center gap-2 rounded-btn bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-page"
                >
                  <ReceiptText className="h-4 w-4" aria-hidden />
                  Latest receipt
                </button>
              ) : null}
              {contactPhone ? (
                <a
                  href={waLink(contactPhone, `Assalam-o-Alaikum, I am ${data.full_name} (${data.phone}). I have a question about my rent.`)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-11 items-center justify-center gap-2 rounded-btn bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:bg-page"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden />
                  Contact admin
                </a>
              ) : null}
            </div>
          </Card>

          {rules?.rules_text || rules?.hostel_timings ? (
            <Card>
              <h2 className="text-lg font-semibold text-ink">Hostel rules</h2>
              {rules.rules_text ? <p className="mt-2 whitespace-pre-line text-sm text-muted">{rules.rules_text}</p> : null}
              {rules.hostel_timings ? <p className="mt-3 text-sm font-semibold text-ink">Timings: {rules.hostel_timings}</p> : null}
            </Card>
          ) : null}
        </div>
      ) : null}
    </ResidentShell>
  );
}
