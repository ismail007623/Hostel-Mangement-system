/* Admin payments: every rent payment in one place. Qari records
   cash by hand, checks resident screenshots, approves or rejects,
   reverses mistakes with a reason, and downloads PDF receipts.
   Only approved money counts as collected rent — pending and
   rejected payments never do. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError, downloadFile, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import { ConfirmDialog, ErrorBox, Loading, useToast } from "@/components/ui";
import { PaymentsHeader } from "@/components/admin/payments/PaymentsHeader";
import { PaymentsStats } from "@/components/admin/payments/PaymentsStats";
import { PaymentsToolbar } from "@/components/admin/payments/PaymentsToolbar";
import { PaymentsTable } from "@/components/admin/payments/PaymentsTable";
import { PaymentDetailModal } from "@/components/admin/payments/PaymentDetailModal";
import { PaymentReasonModal } from "@/components/admin/payments/PaymentReasonModal";
import { RecordPaymentModal } from "@/components/admin/payments/RecordPaymentModal";
import { proofError } from "@/components/admin/payments/ProofUploadField";
import {
  DIGITAL_METHODS,
  PAGE_SIZE,
  csvCell,
  monthRange,
  validStatus,
  type LedgerCycle,
  type Payment,
  type ResidentRow,
  type StatusFilter,
  type Summary,
} from "@/components/admin/payments/types";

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
    validStatus(searchParams.get("status")) ?? "all",
  );
  const [search, setSearch] = useState("");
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
  const [recordProof, setRecordProof] = useState<File | null>(null);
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

  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (from !== initialRange.from) params.set("from", from);
    if (to !== initialRange.to) params.set("to", to);
    const q = params.toString();
    router.replace(q ? `${pathname}?${q}` : pathname);
  }, [statusFilter, from, to, initialRange, pathname, router]);

  const rooms = useMemo(
    () =>
      [...new Set(rows.map((r) => r.room_number).filter((x): x is string => Boolean(x)))].sort(),
    [rows],
  );

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.full_name} ${p.phone} ${p.reference ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (room && p.room_number !== room) return false;
      if (method && p.method !== method) return false;
      if (from && (p.payment_date ?? "") < from) return false;
      if (to && (p.payment_date ?? "") > to) return false;
      return true;
    });
  }, [rows, statusFilter, search, room, method, from, to]);

  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const pageRows = visibleRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filtersActive =
    Boolean(search.trim()) ||
    Boolean(room) ||
    Boolean(method) ||
    statusFilter !== "all" ||
    from !== initialRange.from ||
    to !== initialRange.to;

  function clearFilters() {
    setSearch("");
    setRoom("");
    setMethod("");
    setStatusFilter("all");
    setFrom(initialRange.from);
    setTo(initialRange.to);
    setPage(1);
  }

  function setStatus(s: StatusFilter) {
    setStatusFilter(s);
    setPage(1);
  }

  async function openDetail(p: Payment) {
    setDetail(p);
    setDetailLoading(true);
    try {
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
      "Reference",
      "Resident",
      "Phone",
      "Room",
      "Billing period",
      "Amount (Rs)",
      "Method",
      "Transaction ref",
      "Payment date",
      "Source",
      "Status",
    ];
    const body = visibleRows
      .map((p) =>
        [
          p.reference,
          p.full_name,
          p.phone,
          [p.room_number ? `Room ${p.room_number}` : null, p.seat_label].filter(Boolean).join(" "),
          p.cycle ? `${p.cycle.start_date} to ${p.cycle.due_date}` : "",
          p.amount,
          p.method,
          p.transaction_ref,
          p.payment_date,
          p.source,
          p.status,
        ]
          .map(csvCell)
          .join(","),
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

  async function openRecord() {
    setRecordOpen(true);
    setRecordProof(null);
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
      const data = await api<{ cycles: LedgerCycle[] }>(`/api/v1/admin/rent/residents/${id}/ledger`, {
        auth: true,
      });
      setRecordCycles(data.cycles);
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setRecordLedgerLoading(false);
    }
  }

  const openCycles = useMemo(
    () => [...recordCycles].filter((c) => c.remaining > 0).sort((a, b) => a.start_date.localeCompare(b.start_date)),
    [recordCycles],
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
      return setRecordError(
        `Amount is more than the total outstanding (${formatRs(totalOutstanding)}). Advance payments are not supported.`,
      );
    }
    if (recordMethod === "Other" && !recordMethodDetail.trim()) {
      return setRecordError("A description is required when the method is Other.");
    }
    if (DIGITAL_METHODS.includes(recordMethod) && !recordTxn.trim()) {
      return setRecordError(`A transaction reference is required for ${recordMethod}.`);
    }
    const pErr = DIGITAL_METHODS.includes(recordMethod) ? proofError(recordProof) : "";
    if (pErr) return setRecordError(pErr);
    setBusy(true);
    try {
      let data: { payments: { reference: string }[] };
      if (DIGITAL_METHODS.includes(recordMethod) && recordProof) {
        const form = new FormData();
        form.set("resident_id", recordResident);
        form.set("amount", String(recordAmountNum));
        form.set("method", recordMethod);
        form.set("payment_date", recordDate);
        if (recordTxn.trim()) form.set("transaction_ref", recordTxn.trim());
        if (recordMethodDetail.trim()) form.set("method_detail", recordMethodDetail.trim());
        if (recordRemarks.trim()) form.set("remarks", recordRemarks.trim());
        form.set("screenshot", recordProof);
        data = await api(`/api/v1/admin/payments`, { method: "POST", auth: true, formData: form });
      } else {
        data = await api(`/api/v1/admin/payments`, {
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
      }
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
    setRecordProof(null);
    setRecordDone(null);
    setRecordError("");
  }

  return (
    <AdminShell>
      <PaymentsHeader
        title={t.payments}
        canExport={visibleRows.length > 0}
        onExport={exportCsv}
        onRecord={() => void openRecord()}
      />
      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <PaymentsStats
        summary={summary}
        onFilter={setStatus}
        from={from}
        to={to}
        onPeriod={(f, tDate) => {
          setFrom(f);
          setTo(tDate);
          setPage(1);
        }}
      />

      <PaymentsToolbar
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        from={from}
        to={to}
        onFrom={(v) => {
          setFrom(v);
          setPage(1);
        }}
        onTo={(v) => {
          setTo(v);
          setPage(1);
        }}
        room={room}
        rooms={rooms}
        onRoom={(v) => {
          setRoom(v);
          setPage(1);
        }}
        method={method}
        onMethod={(v) => {
          setMethod(v);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatus={setStatus}
        filtersActive={filtersActive}
        onClear={clearFilters}
        summary={summary}
        defaultFrom={initialRange.from}
        defaultTo={initialRange.to}
      />

      <PaymentsTable
        loading={loading}
        hasAnyRows={rows.length > 0}
        rows={pageRows}
        filtersActive={filtersActive}
        page={safePage}
        pages={pageCount}
        total={visibleRows.length}
        onPage={setPage}
        onView={(p) => void openDetail(p)}
        onApprove={setConfirmApprove}
        onReject={(p) => {
          setRejectTarget(p);
          setReason("");
        }}
        onReceipt={(p) => void downloadReceipt(p)}
        onReverse={(p) => {
          setReverseTarget(p);
          setReason("");
        }}
        onClearFilters={clearFilters}
      />

      {detail ? (
        <PaymentDetailModal
          payment={detail}
          loading={detailLoading}
          onClose={() => setDetail(null)}
          onApprove={() => setConfirmApprove(detail)}
          onReject={() => {
            setRejectTarget(detail);
            setReason("");
          }}
          onReceipt={() => void downloadReceipt(detail)}
          onReverse={() => {
            setReverseTarget(detail);
            setReason("");
          }}
        />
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
        <PaymentReasonModal
          mode="reject"
          payment={rejectTarget}
          reason={reason}
          onReason={setReason}
          saving={busy}
          onClose={() => {
            setRejectTarget(null);
            setReason("");
          }}
          onConfirm={() => void act(rejectTarget.id, "reject")}
        />
      ) : null}

      {reverseTarget ? (
        <PaymentReasonModal
          mode="reverse"
          payment={reverseTarget}
          reason={reason}
          onReason={setReason}
          saving={busy}
          onClose={() => {
            setReverseTarget(null);
            setReason("");
          }}
          onConfirm={() => void act(reverseTarget.id, "reverse")}
        />
      ) : null}

      {recordOpen ? (
        <RecordPaymentModal
          done={recordDone}
          residents={residents}
          residentId={recordResident}
          ledgerLoading={recordLedgerLoading}
          amount={recordAmount}
          method={recordMethod}
          methodDetail={recordMethodDetail}
          txn={recordTxn}
          paymentDate={recordDate}
          remarks={recordRemarks}
          proofFile={recordProof}
          error={recordError}
          saving={busy}
          openCycles={openCycles}
          totalOutstanding={totalOutstanding}
          allocation={allocation}
          onClose={resetRecord}
          onResident={(id) => void chooseResident(id)}
          onAmount={setRecordAmount}
          onMethod={setRecordMethod}
          onMethodDetail={setRecordMethodDetail}
          onTxn={setRecordTxn}
          onPaymentDate={setRecordDate}
          onRemarks={setRecordRemarks}
          onProofFile={setRecordProof}
          onSubmit={() => void submitRecord()}
        />
      ) : null}
    </AdminShell>
  );
}

export default function AdminPaymentsPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminPaymentsPageContent />
    </Suspense>
  );
}
