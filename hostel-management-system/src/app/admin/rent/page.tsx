/* Admin rent: period totals, per-resident balances, ledger, reminders.
   Money is integer rupees; Expected = Collected + Outstanding for the
   period, so the KPI cards always reconcile. Reminders are plain
   wa.me links from the backend — no WhatsApp API. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import { type PersonCardData } from "@/components/PersonCard";
import { type ExtraCharge } from "@/components/ExtraCharges";
import { ResidentDetailsModal } from "@/components/admin/residents/ResidentDetailsModal";
import { ErrorBox, Loading, useToast } from "@/components/ui";
import { RentHeader } from "@/components/admin/rent/RentHeader";
import { RentStats } from "@/components/admin/rent/RentStats";
import { RentToolbar } from "@/components/admin/rent/RentToolbar";
import { RentTable } from "@/components/admin/rent/RentTable";
import { RentLedgerModal } from "@/components/admin/rent/RentLedgerModal";
import { RecordPaymentModal } from "@/components/admin/rent/RecordPaymentModal";
import { ONLINE_METHODS, proofError } from "@/components/admin/payments/ProofUploadField";
import { WhatsAppReminderModal } from "@/components/admin/rent/WhatsAppReminderModal";
import {
  PAGE_SIZE,
  matchesRentFilter,
  monthBounds,
  type Ledger,
  type OverviewRow,
  type RentFilter,
  type Summary,
} from "@/components/admin/rent/types";

function AdminRentPageContent() {
  const { t } = useLang();
  const toast = useToast();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const [from, setFrom] = useState(() => monthBounds(new Date())[0]);
  const [to, setTo] = useState(() => monthBounds(new Date())[1]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [rows, setRows] = useState<OverviewRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [room, setRoom] = useState("all");
  const [rentFilter, setRentFilter] = useState<RentFilter>(() => {
    const s = searchParams.get("status");
    if (s === "overdue") return "overdue";
    if (s === "due" || s === "due_soon") return "open";
    return "all";
  });
  const [residentStatus, setResidentStatus] = useState("all");
  const [page, setPage] = useState(1);

  const [ledgerRow, setLedgerRow] = useState<OverviewRow | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [adjustCycleId, setAdjustCycleId] = useState<number | null>(null);
  const [adjustKind, setAdjustKind] = useState<"discount" | "charge">("discount");
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustBusy, setAdjustBusy] = useState(false);
  const [adjustError, setAdjustError] = useState("");

  const [remindRow, setRemindRow] = useState<OverviewRow | null>(null);
  const [recordRow, setRecordRow] = useState<OverviewRow | null>(null);
  const [recordCycleId, setRecordCycleId] = useState<number | "">("");
  const [recordAmount, setRecordAmount] = useState("");
  const [recordMethod, setRecordMethod] = useState("Cash");
  const [recordDate, setRecordDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recordBusy, setRecordBusy] = useState(false);
  const [recordError, setRecordError] = useState("");
  const [recordProof, setRecordProof] = useState<File | null>(null);
  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [personExtras, setPersonExtras] = useState<ExtraCharge[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, o] = await Promise.all([
        api<Summary>(`/api/v1/admin/rent/summary?from=${from}&to=${to}`, { auth: true }),
        api<OverviewRow[]>(`/api/v1/admin/rent/overview?from=${from}&to=${to}`, { auth: true }),
      ]);
      setSummary(s);
      setRows(o);
      setError("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setLoading(false);
    }
  }, [from, to, t]);

  useEffect(() => {
    load();
  }, [load]);

  const loadLedger = useCallback(
    async (residentId: number) => {
      setLedgerLoading(true);
      try {
        setLedger(await api<Ledger>(`/api/v1/admin/rent/residents/${residentId}/ledger`, { auth: true }));
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t.tryAgain);
      } finally {
        setLedgerLoading(false);
      }
    },
    [t],
  );

  function openLedger(row: OverviewRow) {
    setLedgerRow(row);
    setLedger(null);
    setAdjustCycleId(null);
    setAdjustError("");
    void loadLedger(row.resident_id);
  }

  function changeRentFilter(f: RentFilter) {
    setRentFilter(f);
    setPage(1);
    router.replace(f === "all" ? pathname : `${pathname}?status=${f === "open" ? "due" : f}`);
  }

  function clearFilters() {
    setSearch("");
    setRoom("all");
    setResidentStatus("all");
    changeRentFilter("all");
  }

  const rooms = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.room_number).filter((n): n is string => Boolean(n)))).sort(),
    [rows],
  );

  const baseFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (q && !(r.full_name.toLowerCase().includes(q) || r.phone.includes(q) || (r.room_number ?? "").includes(q)))
        return false;
      if (room !== "all" && r.room_number !== room) return false;
      if (residentStatus !== "all" && r.resident_status !== residentStatus) return false;
      return true;
    });
  }, [rows, search, room, residentStatus]);

  const statusCounts = useMemo(() => {
    const c: Record<RentFilter, number> = {
      all: baseFiltered.length,
      open: 0,
      overdue: 0,
      partial: 0,
      paid: 0,
      upcoming: 0,
    };
    for (const r of baseFiltered) {
      if (matchesRentFilter(r, "open")) c.open += 1;
      if (matchesRentFilter(r, "overdue")) c.overdue += 1;
      if (matchesRentFilter(r, "partial")) c.partial += 1;
      if (matchesRentFilter(r, "paid")) c.paid += 1;
      if (matchesRentFilter(r, "upcoming")) c.upcoming += 1;
    }
    return c;
  }, [baseFiltered]);

  const filtered = useMemo(
    () => baseFiltered.filter((r) => matchesRentFilter(r, rentFilter)),
    [baseFiltered, rentFilter],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filtersActive =
    Boolean(search.trim()) ||
    room !== "all" ||
    residentStatus !== "all" ||
    rentFilter !== "all";

  function openRecord(row: OverviewRow) {
    const open = row.cycles.filter((c) => c.remaining > 0);
    setRecordRow(row);
    setRecordCycleId(open.length > 0 ? open[0]!.id : "");
    setRecordAmount(open.length > 0 ? String(open[0]!.remaining) : "");
    setRecordMethod("Cash");
    setRecordDate(new Date().toISOString().slice(0, 10));
    setRecordProof(null);
    setRecordError("");
  }

  async function submitRecord() {
    if (!recordRow || recordCycleId === "" || !recordAmount) return;
    const pErr = ONLINE_METHODS.includes(recordMethod) ? proofError(recordProof) : "";
    if (pErr) {
      setRecordError(pErr);
      return;
    }
    setRecordBusy(true);
    setRecordError("");
    try {
      if (ONLINE_METHODS.includes(recordMethod) && recordProof) {
        const form = new FormData();
        form.set("resident_id", String(recordRow.resident_id));
        form.set("rent_cycle_id", String(recordCycleId));
        form.set("amount", String(Number(recordAmount)));
        form.set("method", recordMethod);
        form.set("payment_date", recordDate);
        form.set("screenshot", recordProof);
        await api("/api/v1/admin/payments", { method: "POST", auth: true, formData: form });
      } else {
        await api("/api/v1/admin/payments", {
          method: "POST",
          auth: true,
          body: {
            resident_id: recordRow.resident_id,
            rent_cycle_id: recordCycleId,
            amount: Number(recordAmount),
            method: recordMethod,
            payment_date: recordDate,
          },
        });
      }
      setRecordRow(null);
      toast.success(t.saved);
      await load();
      if (ledgerRow) await loadLedger(ledgerRow.resident_id);
    } catch (err) {
      setRecordError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setRecordBusy(false);
    }
  }

  async function submitAdjustment(cycleId: number) {
    if (!adjustAmount || !adjustReason.trim()) {
      setAdjustError("Amount and a reason are required.");
      return;
    }
    setAdjustBusy(true);
    setAdjustError("");
    try {
      await api(`/api/v1/admin/rent/cycles/${cycleId}/adjustments`, {
        method: "POST",
        auth: true,
        body: { kind: adjustKind, amount: Number(adjustAmount), reason: adjustReason.trim() },
      });
      setAdjustCycleId(null);
      setAdjustAmount("");
      setAdjustReason("");
      toast.success(t.saved);
      if (ledgerRow) await loadLedger(ledgerRow.resident_id);
      await load();
    } catch (err) {
      setAdjustError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setAdjustBusy(false);
    }
  }

  async function openProfile(residentId: number) {
    try {
      const card = await api<PersonCardData>(`/api/v1/admin/residents/${residentId}`, { auth: true });
      setPerson(card);
      setPersonExtras(card.extras ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
  }

  async function refreshPerson() {
    if (person) await openProfile(person.id);
  }

  function setThisMonth() {
    const [f, l] = monthBounds(new Date());
    setFrom(f);
    setTo(l);
    setPage(1);
  }

  function setLastMonth() {
    const prev = new Date();
    prev.setMonth(prev.getMonth() - 1);
    const [f, l] = monthBounds(prev);
    setFrom(f);
    setTo(l);
    setPage(1);
  }

  return (
    <AdminShell>
      <RentHeader
        title={t.rent}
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
        onThisMonth={setThisMonth}
        onLastMonth={setLastMonth}
      />
      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <RentStats summary={summary} onFilter={changeRentFilter} />

      <RentToolbar
        search={search}
        onSearch={(v) => {
          setSearch(v);
          setPage(1);
        }}
        room={room}
        rooms={rooms}
        onRoom={(v) => {
          setRoom(v);
          setPage(1);
        }}
        residentStatus={residentStatus}
        onResidentStatus={(v) => {
          setResidentStatus(v);
          setPage(1);
        }}
        rentFilter={rentFilter}
        statusCounts={statusCounts}
        onRentFilter={changeRentFilter}
        filtersActive={filtersActive}
        onClear={clearFilters}
      />

      <RentTable
        loading={loading}
        hasAnyRows={rows.length > 0}
        rows={pageRows}
        filtersActive={filtersActive}
        page={safePage}
        pages={pages}
        total={filtered.length}
        onPage={setPage}
        onView={openLedger}
        onRecord={openRecord}
        onRemind={setRemindRow}
        onProfile={(id) => void openProfile(id)}
        onClearFilters={clearFilters}
      />

      {ledgerRow ? (
        <RentLedgerModal
          overviewRow={ledgerRow}
          ledger={ledger}
          loading={ledgerLoading}
          adjustCycleId={adjustCycleId}
          adjustKind={adjustKind}
          adjustAmount={adjustAmount}
          adjustReason={adjustReason}
          adjustBusy={adjustBusy}
          adjustError={adjustError}
          onClose={() => {
            setLedgerRow(null);
            setLedger(null);
          }}
          onRecordPayment={() => {
            const row = rows.find((x) => x.resident_id === ledgerRow.resident_id) ?? ledgerRow;
            setLedgerRow(null);
            setLedger(null);
            openRecord(row);
          }}
          onToggleAdjust={(cycleId) => {
            setAdjustCycleId(adjustCycleId === cycleId ? null : cycleId);
            setAdjustAmount("");
            setAdjustReason("");
            setAdjustError("");
          }}
          onAdjustKind={setAdjustKind}
          onAdjustAmount={setAdjustAmount}
          onAdjustReason={setAdjustReason}
          onSubmitAdjustment={(id) => void submitAdjustment(id)}
        />
      ) : null}

      {remindRow ? <WhatsAppReminderModal row={remindRow} onClose={() => setRemindRow(null)} /> : null}

      {recordRow ? (
        <RecordPaymentModal
          row={recordRow}
          cycleId={recordCycleId}
          amount={recordAmount}
          method={recordMethod}
          paymentDate={recordDate}
          proofFile={recordProof}
          error={recordError}
          saving={recordBusy}
          onCycleId={(id, remaining) => {
            setRecordCycleId(id);
            if (remaining !== undefined) setRecordAmount(String(remaining));
          }}
          onAmount={setRecordAmount}
          onMethod={setRecordMethod}
          onPaymentDate={setRecordDate}
          onProofFile={setRecordProof}
          onClose={() => setRecordRow(null)}
          onSubmit={() => void submitRecord()}
        />
      ) : null}

      {person ? (
        <ResidentDetailsModal
          person={{ ...person, extras: personExtras }}
          extras={personExtras}
          onClose={() => {
            setPerson(null);
            setPersonExtras([]);
          }}
          onExtrasChanged={() => void refreshPerson()}
        />
      ) : null}
    </AdminShell>
  );
}

export default function AdminRentPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminRentPageContent />
    </Suspense>
  );
}
