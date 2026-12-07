/* Admin payments: every rent payment in one place. Qari records
   cash by hand, checks resident screenshots, approves or rejects,
   reverses mistakes with a reason, and downloads PDF receipts.
   Only approved money counts as collected rent — pending and
   rejected payments never do. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import {
  Banknote,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Image as ImageIcon,
  MoreVertical,
  Plus,
  ReceiptText,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { api, ApiError, downloadFile, formatDate, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import {
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  ErrorBox,
  Field,
  Input,
  Loading,
  MetricCard,
  Modal,
  SearchInput,
  SectionTitle,
  Select,
  StatusPill,
  Toolbar,
  useToast,
} from "@/components/ui";

interface Cycle {
  id: number;
  start_date: string;
  due_date: string;
  total_amount: number;
  paid_amount: number;
  remaining: number;
  status: string;
  display_status?: string;
}

interface Payment {
  id: number;
  reference: string | null;
  resident_id: number;
  full_name: string;
  phone: string;
  rent_cycle_id: number | null;
  amount: number;
  method: string;
  method_detail: string | null;
  screenshot_url: string | null;
  has_proof: boolean;
  payment_date: string | null;
  status: string;
  reject_reason: string | null;
  source: string | null;
  transaction_ref: string | null;
  remarks: string | null;
  balance_after: number | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reversed_by: string | null;
  reversed_at: string | null;
  reversal_reason: string | null;
  created_at: string | null;
  building_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
  cycle?: Cycle;
}

interface Summary {
  period: { from: string; to: string };
  total_collected: number;
  approved_count: number;
  approved_amount: number;
  pending_count: number;
  pending_amount: number;
  rejected_count: number;
  rejected_amount: number;
  reversed_count: number;
  reversed_amount: number;
  payments_count: number;
}

interface LedgerCycle extends Cycle {
  base_amount: number | null;
  extras_amount: number | null;
}

interface ResidentRow {
  id: number;
  full_name: string;
  phone: string;
}

const METHODS = ["JazzCash", "Easypaisa", "Bank", "Cash", "Other"];
const STATUSES = ["all", "pending", "approved", "rejected", "reversed"] as const;
type StatusFilter = (typeof STATUSES)[number];
const DIGITAL_METHODS = ["JazzCash", "Easypaisa", "Bank"];

function validStatus(v: string | null): StatusFilter | null {
  return v !== null && (STATUSES as readonly string[]).includes(v) ? (v as StatusFilter) : null;
}

function monthRange(d: Date): { from: string; to: string } {
  const from = new Date(d.getFullYear(), d.getMonth(), 1);
  const to = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const iso = (x: Date) => x.toISOString().slice(0, 10);
  return { from: iso(from), to: iso(to) };
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
}

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

function AdminPaymentsPageContent() {
  const { t } = useLang();
  const { success } = useToast();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const initialRange = useMemo(() => monthRange(new Date()), []);
  const [from, setFrom] = useState(searchParams.get("from") ?? initialRange.from);
  const [to, setTo] = useState(searchParams.get("to") ?? initialRange.to);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    validStatus(searchParams.get("status")) ?? "all"
  );
  const [search, setSearch] = useState("");
  const [building, setBuilding] = useState("");
  const [room, setRoom] = useState("");
  const [method, setMethod] = useState("");
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<Payment[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<Payment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null);
  const [reverseTarget, setReverseTarget] = useState<Payment | null>(null);
  const [reason, setReason] = useState("");
  const [confirmApprove, setConfirmApprove] = useState<Payment | null>(null);
  const [busy, setBusy] = useState(false);

  const [recordOpen, setRecordOpen] = useState(false);
  const [residents, setResidents] = useState<ResidentRow[]>([]);
  const [recordResident, setRecordResident] = useState("");
  const [recordCycles, setRecordCycles] = useState<LedgerCycle[]>([]);
  const [recordLedgerLoading, setRecordLedgerLoading] = useState(false);
  const [recordAmount, setRecordAmount] = useState("");
  const [recordMethod, setRecordMethod] = useState("Cash");
  const [recordMethodDetail, setRecordMethodDetail] = useState("");
  const [recordTxn, setRecordTxn] = useState("");
  const [recordDate, setRecordDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recordRemarks, setRecordRemarks] = useState("");
  const [recordError, setRecordError] = useState("");
  const [recordDone, setRecordDone] = useState<{ reference: string }[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [list, sum] = await Promise.all([
        api<Payment[]>("/api/v1/admin/payments", { auth: true }),
        api<Summary>(`/api/v1/admin/payments/summary?from=${from}&to=${to}`, { auth: true }),
      ]);
      setRows(list);
      setSummary(sum);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setLoading(false);
    }
  }, [from, to, t]);

  useEffect(() => {
    load();
  }, [load]);

  // Keep the URL in sync so a filtered view stays shareable.
  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (from !== initialRange.from) params.set("from", from);
    if (to !== initialRange.to) params.set("to", to);
    const q = params.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }, [statusFilter, from, to, initialRange, pathname, router]);

  const buildings = useMemo(
    () => [...new Set(rows.map((r) => r.building_name).filter((b): b is string => Boolean(b)))].sort(),
    [rows]
  );
  const rooms = useMemo(
    () =>
      [
        ...new Set(
          rows
            .filter((r) => !building || r.building_name === building)
            .map((r) => r.room_number)
            .filter((x): x is string => Boolean(x))
        ),
      ].sort(),
    [rows, building]
  );

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.full_name} ${p.phone} ${p.reference ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (building && p.building_name !== building) return false;
      if (room && p.room_number !== room) return false;
      if (method && p.method !== method) return false;
      if (from && (p.payment_date ?? "") < from) return false;
      if (to && (p.payment_date ?? "") > to) return false;
      return true;
    });
  }, [rows, statusFilter, search, building, room, method, from, to]);

  const PAGE_SIZE = 10;
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = visibleRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function clearFilters() {
    setSearch("");
    setBuilding("");
    setRoom("");
    setMethod("");
    setStatusFilter("all");
    setFrom(initialRange.from);
    setTo(initialRange.to);
    setPage(1);
  }

  async function openDetail(p: Payment) {
    setDetail(p);
    setDetailLoading(true);
    try {
      // Re-fetch for a fresh signed proof URL (they expire in 15 min).
      setDetail(await api<Payment>(`/api/v1/admin/payments/${p.id}`, { auth: true }));
    } catch {
      // Keep the row data; the proof may be stale.
    } finally {
      setDetailLoading(false);
    }
  }

  async function act(id: number, action: "approve" | "reject" | "reverse") {
    setBusy(true);
    try {
      const body = action === "approve" ? {} : { reason: reason.trim() };
      await api(`/api/v1/admin/payments/${id}/${action}`, { method: "POST", auth: true, body });
      setDetail(null);
      setRejectTarget(null);
      setReverseTarget(null);
      setConfirmApprove(null);
      setReason("");
      success(t.saved);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  async function downloadReceipt(p: Payment) {
    try {
      await downloadFile(`/api/v1/admin/payments/${p.id}/receipt`, `receipt-${p.reference ?? p.id}.pdf`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  function exportCsv() {
    const header = [
      "Reference", "Resident", "Phone", "Room", "Billing period", "Amount (Rs)",
      "Method", "Transaction ref", "Payment date", "Source", "Status",
    ];
    const body = visibleRows
      .map((p) =>
        [
          p.reference, p.full_name, p.phone,
          [p.building_name, p.room_number ? `Room ${p.room_number}` : null, p.seat_label].filter(Boolean).join(" "),
          p.cycle ? `${p.cycle.start_date} to ${p.cycle.due_date}` : "",
          p.amount, p.method, p.transaction_ref, p.payment_date, p.source, p.status,
        ]
          .map(csvCell)
          .join(",")
      )
      .join("\n");
    const blob = new Blob([[header.map(csvCell).join(","), body].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taqwa-payments-${from}-to-${to}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---- Record Payment modal ----
  async function openRecord() {
    setRecordOpen(true);
    setRecordDone(null);
    setRecordError("");
    if (residents.length === 0) {
      try {
        const data = await api<{ items: ResidentRow[] }>("/api/v1/admin/residents?page_size=100", { auth: true });
        setResidents(data.items);
      } catch (err) {
        setRecordError(err instanceof ApiError ? err.message : t.tryAgain);
      }
    }
  }

  async function chooseResident(id: string) {
    setRecordResident(id);
    setRecordCycles([]);
    setRecordAmount("");
    setRecordDone(null);
    setRecordError("");
    if (!id) return;
    setRecordLedgerLoading(true);
    try {
      const data = await api<{ cycles: LedgerCycle[] }>(`/api/v1/admin/rent/residents/${id}/ledger`, { auth: true });
      setRecordCycles(data.cycles);
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setRecordLedgerLoading(false);
    }
  }

  const openCycles = useMemo(
    () => [...recordCycles].filter((c) => c.remaining > 0).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [recordCycles]
  );
  const totalOutstanding = openCycles.reduce((s, c) => s + c.remaining, 0);
  const recordAmountNum = Number(recordAmount) || 0;
  const allocation = useMemo(() => {
    let left = recordAmountNum;
    const out: { cycle: LedgerCycle; amount: number }[] = [];
    for (const c of openCycles) {
      if (left <= 0) break;
      const take = Math.min(left, c.remaining);
      out.push({ cycle: c, amount: take });
      left -= take;
    }
    return out;
  }, [recordAmountNum, openCycles]);

  async function submitRecord() {
    setRecordError("");
    if (!recordResident) return setRecordError("Choose a resident first.");
    if (recordAmountNum <= 0) return setRecordError("Enter an amount more than zero.");
    if (recordAmountNum > totalOutstanding) {
      return setRecordError(`Amount is more than the total outstanding (${formatRs(totalOutstanding)}). Advance payments are not supported.`);
    }
    if (recordMethod === "Other" && !recordMethodDetail.trim()) {
      return setRecordError("A description is required when the method is Other.");
    }
    if (DIGITAL_METHODS.includes(recordMethod) && !recordTxn.trim()) {
      return setRecordError(`A transaction reference is required for ${recordMethod}.`);
    }
    setBusy(true);
    try {
      const data = await api<{ payments: { reference: string }[] }>(`/api/v1/admin/payments`, {
        method: "POST",
        auth: true,
        body: {
          resident_id: Number(recordResident),
          amount: recordAmountNum,
          method: recordMethod,
          payment_date: recordDate,
          transaction_ref: recordTxn.trim() || null,
          method_detail: recordMethodDetail.trim() || null,
          remarks: recordRemarks.trim() || null,
        },
      });
      setRecordDone(data.payments.map((p) => ({ reference: p.reference })));
      success(t.saved);
      load();
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  function resetRecord() {
    setRecordOpen(false);
    setRecordResident("");
    setRecordCycles([]);
    setRecordAmount("");
    setRecordMethod("Cash");
    setRecordMethodDetail("");
    setRecordTxn("");
    setRecordRemarks("");
    setRecordDone(null);
    setRecordError("");
  }

  return (
    <AdminShell>
      <SectionTitle
        eyebrow={t.admin}
        title={t.payments}
        sub="Every rent payment in one place. Approve resident screenshots, record cash by hand, reverse mistakes and download receipts."
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={exportCsv} disabled={visibleRows.length === 0}>
              Export CSV
            </Button>
            <Button icon={Plus} onClick={openRecord}>
              Record Payment
            </Button>
          </>
        }
      />
      {error ? <ErrorBox message={error} /> : null}

      {summary ? (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <MetricCard
            icon={Banknote}
            label="Total Collected"
            value={formatRs(summary.total_collected)}
            sub={`${summary.approved_count} approved payment${summary.approved_count === 1 ? "" : "s"}`}
            tone="success"
            onClick={() => setStatusFilter("approved")}
          />
          <MetricCard
            icon={Clock}
            label="Pending Verification"
            value={formatRs(summary.pending_amount)}
            sub={`${summary.pending_count} awaiting review`}
            tone="warning"
            onClick={() => setStatusFilter("pending")}
          />
          <MetricCard
            icon={CheckCircle2}
            label="Approved Payments"
            value={String(summary.approved_count)}
            sub={formatRs(summary.approved_amount)}
            tone="success"
            onClick={() => setStatusFilter("approved")}
          />
          <MetricCard
            icon={XCircle}
            label="Rejected Payments"
            value={String(summary.rejected_count)}
            sub={formatRs(summary.rejected_amount)}
            tone="danger"
            onClick={() => setStatusFilter("rejected")}
          />
        </div>
      ) : null}

      <Toolbar className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <SearchInput
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, phone or reference…"
          />
          <Field label="From">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label="To">
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </Field>
          <Field label="Building">
            <Select
              value={building}
              onChange={(e) => {
                setBuilding(e.target.value);
                setRoom("");
                setPage(1);
              }}
              options={[{ value: "", label: "All buildings" }, ...buildings.map((b) => ({ value: b, label: b }))]}
            />
          </Field>
          <Field label="Room">
            <Select
              value={room}
              onChange={(e) => {
                setRoom(e.target.value);
                setPage(1);
              }}
              options={[{ value: "", label: "All rooms" }, ...rooms.map((r) => ({ value: r, label: `Room ${r}` }))]}
            />
          </Field>
          <Field label="Method">
            <Select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                setPage(1);
              }}
              options={[{ value: "", label: "All methods" }, ...METHODS.map((m) => ({ value: m, label: m }))]}
            />
          </Field>
          <Field label="Status">
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as StatusFilter);
                setPage(1);
              }}
              options={STATUSES.map((s) => ({ value: s, label: s === "all" ? "All statuses" : s }))}
            />
          </Field>
          <Button variant="secondary" onClick={clearFilters}>
            Clear filters
          </Button>
        </div>
      </Toolbar>
      {summary ? (
        <p className="mb-3 text-sm text-muted">
          Period {formatDate(summary.period.from)} – {formatDate(summary.period.to)} · {summary.payments_count}{" "}
          payment{summary.payments_count === 1 ? "" : "s"} · Collected counts approved payments only.
        </p>
      ) : null}

      {loading ? (
        <Loading label={t.loading} />
      ) : visibleRows.length === 0 ? (
        <EmptyState
          icon={Banknote}
          title={rows.length === 0 ? "No payments yet." : "No payments match these filters."}
          action={
            rows.length === 0 ? undefined : (
              <Button variant="secondary" onClick={clearFilters}>
                Clear filters
              </Button>
            )
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-card border border-line bg-white">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                  <th className="px-4 py-3 font-semibold">Reference</th>
                  <th className="px-4 py-3 font-semibold">Resident</th>
                  <th className="px-4 py-3 font-semibold">Room</th>
                  <th className="px-4 py-3 font-semibold">Billing period</th>
                  <th className="px-4 py-3 text-right font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Method</th>
                  <th className="px-4 py-3 font-semibold">Date</th>
                  <th className="px-4 py-3 font-semibold">Source</th>
                  <th className="px-4 py-3 font-semibold">Proof</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => void openDetail(p)}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") void openDetail(p);
                    }}
                    className="cursor-pointer border-b border-line last:border-0 hover:bg-page"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">{p.reference ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-active text-xs font-bold text-brand">
                          {initials(p.full_name)}
                        </span>
                        <span>
                          <span className="block font-semibold text-ink">{p.full_name}</span>
                          <span className="block text-xs text-muted">{p.phone}</span>
                        </span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {[p.building_name, p.room_number ? `Room ${p.room_number}` : null, p.seat_label]
                        .filter(Boolean)
                        .join(" · ") || "—"}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {p.cycle ? `${formatDate(p.cycle.start_date)} – ${formatDate(p.cycle.due_date)}` : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-ink">{formatRs(p.amount)}</td>
                    <td className="px-4 py-3 text-muted">
                      {p.method}
                      {p.method_detail ? <span className="block text-xs">{p.method_detail}</span> : null}
                    </td>
                    <td className="px-4 py-3 text-muted">{formatDate(p.payment_date)}</td>
                    <td className="px-4 py-3 text-muted">{p.source === "admin" ? "Admin" : "Resident"}</td>
                    <td className="px-4 py-3">
                      {p.has_proof ? (
                        <ImageIcon className="h-4 w-4 text-brand" aria-label="Proof attached" />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={p.status} />
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <DropdownMenu trigger={<MoreVertical className="h-4 w-4" aria-hidden />} label="Payment actions">
                        <DropdownMenuItem icon={Eye} onSelect={() => void openDetail(p)}>
                          View details
                        </DropdownMenuItem>
                        {p.status === "pending" ? (
                          <>
                            <DropdownMenuItem icon={CheckCircle2} onSelect={() => setConfirmApprove(p)}>
                              Approve
                            </DropdownMenuItem>
                            <DropdownMenuItem icon={XCircle} onSelect={() => setRejectTarget(p)}>
                              Reject
                            </DropdownMenuItem>
                          </>
                        ) : null}
                        {p.status === "approved" ? (
                          <>
                            <DropdownMenuItem icon={ReceiptText} onSelect={() => void downloadReceipt(p)}>
                              Download receipt
                            </DropdownMenuItem>
                            <DropdownMenuItem icon={RotateCcw} onSelect={() => setReverseTarget(p)}>
                              Reverse payment
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenu>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm text-muted">
            <span>
              Page {safePage} of {pageCount} · {visibleRows.length} payment{visibleRows.length === 1 ? "" : "s"}
            </span>
            <span className="flex gap-2">
              <Button variant="secondary" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
                Previous
              </Button>
              <Button variant="secondary" disabled={safePage >= pageCount} onClick={() => setPage(safePage + 1)}>
                Next
              </Button>
            </span>
          </div>
        </>
      )}

      {detail ? (
        <Modal
          title={`Payment ${detail.reference ?? ""} · ${formatRs(detail.amount)}`}
          size="lg"
          onClose={() => setDetail(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setDetail(null)}>
                Close
              </Button>
              {detail.status === "approved" || detail.status === "reversed" ? (
                <Button variant="secondary" icon={ReceiptText} onClick={() => void downloadReceipt(detail)}>
                  Download receipt
                </Button>
              ) : null}
              {detail.status === "pending" ? (
                <>
                  <Button variant="destructive" onClick={() => setRejectTarget(detail)}>
                    Reject
                  </Button>
                  <Button onClick={() => setConfirmApprove(detail)}>Approve</Button>
                </>
              ) : null}
              {detail.status === "approved" ? (
                <Button variant="destructive" icon={RotateCcw} onClick={() => setReverseTarget(detail)}>
                  Reverse payment
                </Button>
              ) : null}
            </>
          }
        >
          {detailLoading ? <Loading label={t.loading} /> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <h3 className="mb-2 text-sm font-semibold text-ink">Resident &amp; accommodation</h3>
              <p className="text-sm">
                <strong>{detail.full_name}</strong> · {detail.phone}
              </p>
              <p className="text-sm text-muted">
                {[detail.building_name, detail.room_number ? `Room ${detail.room_number}` : null, detail.seat_label]
                  .filter(Boolean)
                  .join(" · ") || "—"}
              </p>
              <p className="mt-2 text-sm text-muted">Submitted {formatDate(detail.created_at)}</p>
              <p className="text-sm text-muted">Source: {detail.source === "admin" ? "Admin" : "Resident"}</p>
            </Card>
            <Card>
              <h3 className="mb-2 text-sm font-semibold text-ink">Payment</h3>
              <p className="text-sm">
                Amount <strong>{formatRs(detail.amount)}</strong> · {detail.method}
                {detail.method_detail ? ` (${detail.method_detail})` : ""}
              </p>
              <p className="text-sm text-muted">Date {formatDate(detail.payment_date)}</p>
              <p className="text-sm text-muted">Transaction ref. {detail.transaction_ref ?? "—"}</p>
              {detail.remarks ? <p className="text-sm text-muted">Remarks: {detail.remarks}</p> : null}
              {detail.cycle ? (
                <p className="mt-2 text-sm text-muted">
                  Cycle {formatDate(detail.cycle.start_date)} – {formatDate(detail.cycle.due_date)} ·{" "}
                  {detail.cycle.display_status ?? detail.cycle.status} · Outstanding{" "}
                  {formatRs(detail.cycle.remaining)}
                </p>
              ) : null}
              {detail.balance_after !== null ? (
                <p className="text-sm text-muted">
                  Remaining balance after this payment: {formatRs(detail.balance_after)}
                </p>
              ) : null}
            </Card>
          </div>
          {detail.has_proof && detail.screenshot_url ? (
            <div className="mt-4">
              <h3 className="mb-2 text-sm font-semibold text-ink">Payment proof</h3>
              <Image
                src={detail.screenshot_url.startsWith("/") ? detail.screenshot_url : `/${detail.screenshot_url}`}
                alt={`Payment proof from ${detail.full_name}`}
                width={600}
                height={800}
                className="w-full max-w-md rounded-card border border-line"
              />
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted">No payment proof attached.</p>
          )}
          <div className="mt-4 space-y-1 text-sm">
            <p>
              Status: <StatusPill status={detail.status} />
            </p>
            {detail.reviewed_by ? (
              <p className="text-muted">
                Reviewed by {detail.reviewed_by}
                {detail.reviewed_at ? ` on ${formatDate(detail.reviewed_at)}` : ""}
              </p>
            ) : null}
            {detail.reject_reason ? (
              <p className="font-medium text-danger">Rejected: {detail.reject_reason}</p>
            ) : null}
            {detail.status === "reversed" ? (
              <p className="font-medium text-muted">
                Reversed{detail.reversed_by ? ` by ${detail.reversed_by}` : ""}
                {detail.reversed_at ? ` on ${formatDate(detail.reversed_at)}` : ""}:{" "}
                {detail.reversal_reason ?? ""}
              </p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      <ConfirmDialog
        open={confirmApprove !== null}
        title="Approve this payment?"
        message={
          confirmApprove
            ? `Approve ${formatRs(confirmApprove.amount)} from ${confirmApprove.full_name}? The rent cycle will be updated and a receipt will be available.`
            : ""
        }
        confirmLabel="Approve"
        onConfirm={() => confirmApprove && act(confirmApprove.id, "approve")}
        onCancel={() => setConfirmApprove(null)}
        loading={busy}
      />

      {rejectTarget ? (
        <Modal
          title="Reject payment"
          onClose={() => {
            setRejectTarget(null);
            setReason("");
          }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setRejectTarget(null);
                setReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 3}
              loading={busy}
              onClick={() => rejectTarget && act(rejectTarget.id, "reject")}
            >
              Reject payment
            </Button>
          </>
        }
      >
        {rejectTarget ? (
          <div className="grid gap-4">
            <p className="text-sm text-muted">
              Reject {formatRs(rejectTarget.amount)} from {rejectTarget.full_name}? The payment stays in history
              and the rent cycle is unchanged.
            </p>
            <Field label="Reason (required)">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why is this payment rejected?"
              />
            </Field>
          </div>
        ) : null}
        </Modal>
      ) : null}

      {reverseTarget ? (
        <Modal
          title="Reverse payment"
          onClose={() => {
            setReverseTarget(null);
            setReason("");
          }}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setReverseTarget(null);
                setReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reason.trim().length < 3}
              loading={busy}
              onClick={() => reverseTarget && act(reverseTarget.id, "reverse")}
            >
              Reverse payment
            </Button>
          </>
        }
      >
        {reverseTarget ? (
          <div className="grid gap-4">
            <p className="text-sm text-muted">
              Reverse {formatRs(reverseTarget.amount)} from {reverseTarget.full_name}? The original payment is
              kept as reversed, the rent balance is restored, and this cannot be undone — a second reversal is
              not possible.
            </p>
            <Field label="Reason (required)">
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why is this payment reversed?"
              />
            </Field>
          </div>
        ) : null}
        </Modal>
      ) : null}

      {recordOpen ? (
        <Modal
          title="Record Payment"
          size="lg"
          onClose={resetRecord}
        footer={
          recordDone ? (
            <Button variant="secondary" onClick={resetRecord}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={resetRecord}>
                Cancel
              </Button>
              <Button onClick={() => void submitRecord()} loading={busy} disabled={!recordResident || recordAmountNum <= 0}>
                Record payment
              </Button>
            </>
          )
        }
      >
        {recordDone ? (
          <div className="grid gap-3">
            <p className="flex items-start gap-2 font-semibold text-brand">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
              Payment recorded and approved.
            </p>
            {recordDone.map((p) => (
              <p key={p.reference} className="text-sm text-muted">
                Receipt {p.reference} is ready in the payments list.
              </p>
            ))}
          </div>
        ) : (
          <div className="grid gap-4">
            <Field label="Resident">
              <Select
                value={recordResident}
                onChange={(e) => void chooseResident(e.target.value)}
                options={[
                  { value: "", label: "Choose a resident…" },
                  ...residents.map((r) => ({ value: String(r.id), label: `${r.full_name} · ${r.phone}` })),
                ]}
              />
            </Field>
            {recordLedgerLoading ? <Loading label={t.loading} /> : null}
            {recordResident && !recordLedgerLoading ? (
              <Card>
                <p className="text-sm">
                  Total outstanding: <strong>{formatRs(totalOutstanding)}</strong>
                  {openCycles.length > 1 ? ` across ${openCycles.length} open cycles` : ""}
                </p>
                {openCycles.length === 0 ? (
                  <p className="mt-1 text-sm text-muted">This resident has no outstanding rent.</p>
                ) : (
                  <ul className="mt-2 space-y-1 text-sm text-muted">
                    {openCycles.map((c) => (
                      <li key={c.id}>
                        {formatDate(c.start_date)} – {formatDate(c.due_date)} · {formatRs(c.remaining)} outstanding
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ) : null}
            <Input
              label="Amount (Rs)"
              required
              type="number"
              min={1}
              max={totalOutstanding || undefined}
              value={recordAmount}
              onChange={(e) => setRecordAmount(e.target.value)}
              helperText={
                totalOutstanding > 0
                  ? `Up to ${formatRs(totalOutstanding)} in total. The amount is split across open cycles, oldest first.`
                  : undefined
              }
            />
            {allocation.length > 0 ? (
              <Card>
                <p className="mb-1 text-sm font-semibold text-ink">How it will be allocated</p>
                <ul className="space-y-1 text-sm text-muted">
                  {allocation.map((a) => (
                    <li key={a.cycle.id}>
                      {formatDate(a.cycle.start_date)} – {formatDate(a.cycle.due_date)}: {formatRs(a.amount)}
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-sm">
                  Remaining after this payment:{" "}
                  <strong>{formatRs(totalOutstanding - recordAmountNum)}</strong>
                </p>
              </Card>
            ) : null}
            <Select
              label="Payment method"
              value={recordMethod}
              onChange={(e) => setRecordMethod(e.target.value)}
              options={METHODS.map((m) => ({ value: m, label: m }))}
            />
            {recordMethod === "Other" ? (
              <Input
                label="Method description (required)"
                value={recordMethodDetail}
                onChange={(e) => setRecordMethodDetail(e.target.value)}
                placeholder="How was it paid?"
              />
            ) : null}
            {DIGITAL_METHODS.includes(recordMethod) ? (
              <Input
                label="Transaction reference (required)"
                value={recordTxn}
                onChange={(e) => setRecordTxn(e.target.value)}
                placeholder="Bank / JazzCash / Easypaisa transaction id"
              />
            ) : (
              <Input
                label="Transaction reference (optional)"
                value={recordTxn}
                onChange={(e) => setRecordTxn(e.target.value)}
                placeholder="Transaction id, if any"
              />
            )}
            <Field label="Payment date">
              <Input type="date" value={recordDate} onChange={(e) => setRecordDate(e.target.value)} />
            </Field>
            <Input
              label="Remarks (optional)"
              value={recordRemarks}
              onChange={(e) => setRecordRemarks(e.target.value)}
              placeholder="Anything Qari should remember about this payment"
            />
            {recordError ? <ErrorBox message={recordError} /> : null}
          </div>
        )}
        </Modal>
      ) : null}
    </AdminShell>
  );
}

/* useSearchParams needs a Suspense boundary (Next.js App Router). */
export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminPaymentsPageContent />
    </Suspense>
  );
}
