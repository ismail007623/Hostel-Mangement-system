/* Admin rent: period totals, per-resident balances, ledger, reminders.
   Money is integer rupees; Expected = Collected + Outstanding for the
   period, so the KPI cards always reconcile. Reminders are plain
   wa.me links from the backend — no WhatsApp API. */

"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Banknote,
  CalendarClock,
  Eye,
  HandCoins,
  MessageCircle,
  MoreVertical,
  ReceiptText,
  UserRound,
  Wallet,
} from "lucide-react";
import { api, ApiError, formatDate, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import {
  Button,
  DataTable,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  ErrorBox,
  Field,
  IconButton,
  Loading,
  MetricCard,
  Modal,
  SearchInput,
  SectionTitle,
  StatusPill,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  Toolbar,
  inputCls,
} from "@/components/ui";
import PersonCard, { type PersonCardData } from "@/components/PersonCard";

interface CycleRow {
  id: number;
  resident_id: number;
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
}

interface AdjustmentRow {
  id: number;
  kind: string;
  amount: number;
  reason: string;
  effective_date: string;
  created_by: string | null;
  created_at: string | null;
}

interface PaymentRow {
  id: number;
  amount: number;
  method: string;
  payment_date: string | null;
  status: string;
  reject_reason: string | null;
  created_at: string | null;
}

type LedgerCycle = CycleRow & { adjustments: AdjustmentRow[]; payments: PaymentRow[] };

interface OverviewRow {
  resident_id: number;
  full_name: string;
  phone: string;
  resident_status: string;
  security_paid: number;
  building_name: string | null;
  building_id: number | null;
  portion_name: string | null;
  room_number: string | null;
  room_id: number | null;
  seat_label: string | null;
  cycles: CycleRow[];
  open_cycles_count: number;
  total_payable: number;
  total_paid: number;
  total_outstanding: number;
  earliest_due_date: string | null;
  latest_due_date: string | null;
  worst_timing: string;
  has_partial: boolean;
  whatsapp_url: string | null;
}

interface Summary {
  period: { from: string; to: string };
  total_expected: number;
  collected: number;
  outstanding: number;
  overdue: number;
  cycles_count: number;
  residents_count: number;
  overdue_cycles_count: number;
}

interface Ledger {
  resident_id: number;
  full_name: string;
  phone: string;
  guardian_phone: string | null;
  resident_status: string;
  start_date: string;
  monthly_rent: number;
  security_paid: number;
  building_name: string | null;
  room_number: string | null;
  seat_label: string | null;
  cycles: LedgerCycle[];
  total_expected: number;
  total_paid: number;
  total_outstanding: number;
  previous_unpaid: number;
  open_cycles_count: number;
}

const PAGE_SIZE = 10;

type RentFilter = "all" | "open" | "overdue" | "partial" | "paid" | "upcoming";

function monthBounds(d: Date): [string, string] {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

function reminderText(row: OverviewRow): string {
  return (
    `Assalam-o-Alaikum ${row.full_name}, aapka hostel rent Rs ${row.total_outstanding} due hai, ` +
    `due date ${row.earliest_due_date ?? ""} hai. Please jald pay kar dein.`
  );
}

function AdminRentPageContent() {
  const { t } = useLang();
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
  const [building, setBuilding] = useState("all");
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
  const [person, setPerson] = useState<PersonCardData | null>(null);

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
    [t]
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

  const buildings = useMemo(
    () => Array.from(new Set(rows.map((r) => r.building_name).filter((b): b is string => Boolean(b)))).sort(),
    [rows]
  );
  const rooms = useMemo(
    () =>
      Array.from(
        new Set(
          rows
            .filter((r) => building === "all" || r.building_name === building)
            .map((r) => r.room_number)
            .filter((n): n is string => Boolean(n))
        )
      ).sort(),
    [rows, building]
  );

  const q = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (q && !(r.full_name.toLowerCase().includes(q) || r.phone.includes(q) || (r.room_number ?? "").includes(q))) return false;
        if (building !== "all" && r.building_name !== building) return false;
        if (room !== "all" && r.room_number !== room) return false;
        if (residentStatus !== "all" && r.resident_status !== residentStatus) return false;
        if (rentFilter === "open") return r.total_outstanding > 0;
        if (rentFilter === "overdue") return r.total_outstanding > 0 && r.worst_timing === "overdue";
        if (rentFilter === "partial") return r.has_partial;
        if (rentFilter === "paid") return r.total_outstanding === 0;
        if (rentFilter === "upcoming") return r.total_outstanding > 0 && r.worst_timing === "upcoming";
        return true;
      }),
    [rows, q, building, room, residentStatus, rentFilter]
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  function openRecord(row: OverviewRow) {
    const open = row.cycles.filter((c) => c.remaining > 0);
    setRecordRow(row);
    setRecordCycleId(open.length > 0 ? open[0]!.id : "");
    setRecordAmount(open.length > 0 ? String(open[0]!.remaining) : "");
    setRecordMethod("Cash");
    setRecordDate(new Date().toISOString().slice(0, 10));
    setRecordError("");
  }

  async function submitRecord() {
    if (!recordRow || recordCycleId === "" || !recordAmount) return;
    setRecordBusy(true);
    setRecordError("");
    try {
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
      setRecordRow(null);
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
      setPerson(await api<PersonCardData>(`/api/v1/admin/residents/${residentId}`, { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    }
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
      <SectionTitle
        eyebrow={t.admin}
        title={t.rent}
        sub="Period totals, who owes what, and the full ledger for every resident. Expected = Collected + Outstanding, always."
      />
      {error ? <ErrorBox message={error} /> : null}

      {/* Reporting period */}
      <Toolbar className="mb-4" aria-label="Reporting period">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From">
            <input className={inputCls} type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          </Field>
          <Field label="To">
            <input className={inputCls} type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
          </Field>
          <div className="flex gap-2 pb-0.5">
            <Button variant="secondary" onClick={setThisMonth}>This month</Button>
            <Button variant="secondary" onClick={setLastMonth}>Last month</Button>
          </div>
        </div>
        <p className="text-xs text-muted">
          {summary ? `Period ${formatDate(summary.period.from)} – ${formatDate(summary.period.to)} · ${summary.cycles_count} cycles · ${summary.residents_count} residents` : ""}
        </p>
      </Toolbar>

      {loading ? (
        <Loading label={t.loading} />
      ) : (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard icon={ReceiptText} label="Total expected rent" value={formatRs(summary?.total_expected ?? 0)} sub={`${summary?.cycles_count ?? 0} cycles in period`} onClick={() => changeRentFilter("all")} />
            <MetricCard icon={Banknote} label="Collected rent" value={formatRs(summary?.collected ?? 0)} sub="Approved payments only" tone="success" onClick={() => changeRentFilter("paid")} />
            <MetricCard icon={Wallet} label="Outstanding rent" value={formatRs(summary?.outstanding ?? 0)} sub="Still to collect" tone="warning" onClick={() => changeRentFilter("open")} />
            <MetricCard icon={CalendarClock} label="Overdue rent" value={formatRs(summary?.overdue ?? 0)} sub={`${summary?.overdue_cycles_count ?? 0} cycles past deadline`} tone="danger" onClick={() => changeRentFilter("overdue")} />
          </div>

          <Toolbar className="mb-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Rent status filter">
              {(["all", "open", "overdue", "partial", "paid", "upcoming"] as RentFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={rentFilter === f}
                  onClick={() => changeRentFilter(f)}
                  className={`inline-flex h-11 items-center rounded-btn px-4 text-sm font-semibold ${
                    rentFilter === f ? "bg-brand text-white" : "border border-line bg-white text-ink hover:bg-page"
                  }`}
                >
                  {f === "all" ? "All" : f === "open" ? "Outstanding" : f === "paid" ? "Paid" : f === "overdue" ? "Overdue" : f === "partial" ? "Partially paid" : "Upcoming"}
                </button>
              ))}
            </div>
            <SearchInput label="Search by name, phone or room" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          </Toolbar>
          <Toolbar className="mb-6">
            <div className="flex flex-wrap gap-3">
              <Field label="Building">
                <select className={inputCls} value={building} onChange={(e) => { setBuilding(e.target.value); setRoom("all"); setPage(1); }}>
                  <option value="all">All buildings</option>
                  {buildings.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              </Field>
              <Field label="Room">
                <select className={inputCls} value={room} onChange={(e) => { setRoom(e.target.value); setPage(1); }}>
                  <option value="all">All rooms</option>
                  {rooms.map((n) => (
                    <option key={n} value={n}>Room {n}</option>
                  ))}
                </select>
              </Field>
              <Field label="Resident status">
                <select className={inputCls} value={residentStatus} onChange={(e) => { setResidentStatus(e.target.value); setPage(1); }}>
                  <option value="all">All residents</option>
                  <option value="active">Active</option>
                  <option value="on_notice">On Notice</option>
                  <option value="checked_out">Checked Out</option>
                </select>
              </Field>
            </div>
          </Toolbar>

          <h2 className="mb-3 text-lg font-semibold text-ink">Rent ({filtered.length})</h2>
          {filtered.length === 0 ? (
            <EmptyState icon={Wallet} title="No rent records in this period and filter." />
          ) : (
            <>
              <DataTable>
                <TableHead>
                  <TableRow>
                    <TableHeadCell>Resident</TableHeadCell>
                    <TableHeadCell>Room</TableHeadCell>
                    <TableHeadCell>Resident status</TableHeadCell>
                    <TableHeadCell>Billing period</TableHeadCell>
                    <TableHeadCell className="text-right">Base + extras</TableHeadCell>
                    <TableHeadCell className="text-right">Total payable</TableHeadCell>
                    <TableHeadCell className="text-right">Paid</TableHeadCell>
                    <TableHeadCell className="text-right">Outstanding</TableHeadCell>
                    <TableHeadCell>Due date</TableHeadCell>
                    <TableHeadCell>Rent status</TableHeadCell>
                    <TableHeadCell>Actions</TableHeadCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageRows.map((r) => {
                    const latest = r.cycles[r.cycles.length - 1];
                    const paidOut = r.total_outstanding === 0;
                    return (
                      <TableRow key={r.resident_id}>
                        <TableCell>
                          <button type="button" onClick={() => openLedger(r)} className="flex items-center gap-3 text-left" aria-label={`View rent details for ${r.full_name}`}>
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-active text-sm font-semibold text-brand" aria-hidden>
                              {initials(r.full_name)}
                            </span>
                            <span>
                              <span className="block font-semibold text-brand underline-offset-2 hover:underline">{r.full_name}</span>
                              <span className="block text-xs text-muted">{r.phone}</span>
                            </span>
                          </button>
                        </TableCell>
                        <TableCell>
                          <span className="block font-medium">{r.building_name ?? "—"}</span>
                          <span className="block text-xs text-muted">
                            {r.room_number ? `Room ${r.room_number}` : ""}{r.seat_label ? ` · ${r.seat_label}` : ""}
                          </span>
                        </TableCell>
                        <TableCell>
                          <StatusPill status={r.resident_status === "active" ? "active" : "inactive"} label={r.resident_status === "active" ? "Active" : r.resident_status === "on_notice" ? "On Notice" : "Checked Out"} />
                        </TableCell>
                        <TableCell>
                          <span className="block text-sm">{formatDate(r.cycles[0]?.start_date)} – {formatDate(r.latest_due_date)}</span>
                          <span className="block text-xs text-muted">{r.cycles.length} cycle{r.cycles.length === 1 ? "" : "s"}{r.open_cycles_count > 0 ? ` · ${r.open_cycles_count} open` : ""}</span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {latest ? (
                            <>
                              <span className="block text-sm">{formatRs(latest.base_amount)}</span>
                              <span className="block text-xs text-muted">+ extras {formatRs(latest.extras_amount)}</span>
                            </>
                          ) : "—"}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">{formatRs(r.total_payable)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatRs(r.total_paid)}</TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          <span className={r.total_outstanding > 0 ? (r.worst_timing === "overdue" ? "text-danger" : "text-warning") : "text-success"}>
                            {formatRs(r.total_outstanding)}
                          </span>
                        </TableCell>
                        <TableCell>{r.earliest_due_date ? formatDate(r.earliest_due_date) : "—"}</TableCell>
                        <TableCell>
                          {paidOut ? (
                            <StatusPill status="paid" label="Paid" />
                          ) : r.has_partial && r.worst_timing === "overdue" ? (
                            <span className="flex flex-wrap gap-1">
                              <StatusPill status="partial" label="Partially paid" />
                              <StatusPill status="overdue" label="Overdue" />
                            </span>
                          ) : r.worst_timing === "overdue" ? (
                            <StatusPill status="overdue" label="Overdue" />
                          ) : r.worst_timing === "due" ? (
                            <StatusPill status="due" label="Due" />
                          ) : (
                            <StatusPill status="upcoming" label="Upcoming" />
                          )}
                        </TableCell>
                        <TableCell>
                          <span onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu label={`Actions for ${r.full_name}`} trigger={<IconButton label={`Actions for ${r.full_name}`} icon={MoreVertical} />}>
                              <DropdownMenuItem icon={Eye} onSelect={() => openLedger(r)}>View rent details</DropdownMenuItem>
                              <DropdownMenuItem icon={HandCoins} onSelect={() => openRecord(r)}>Record payment</DropdownMenuItem>
                              <DropdownMenuItem icon={MessageCircle} onSelect={() => setRemindRow(r)} disabled={!r.whatsapp_url}>Send WhatsApp reminder</DropdownMenuItem>
                              <DropdownMenuItem icon={UserRound} onSelect={() => void openProfile(r.resident_id)}>View resident profile</DropdownMenuItem>
                            </DropdownMenu>
                          </span>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </DataTable>
              {pages > 1 ? (
                <div className="mt-4 flex items-center justify-between text-sm text-muted">
                  <span>Page {page} of {pages}</span>
                  <span className="flex gap-2">
                    <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                    <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => Math.min(pages, p + 1))}>Next</Button>
                  </span>
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      {/* Rent details / ledger */}
      {ledgerRow ? (
        <Modal title={`Rent details — ${ledgerRow.full_name}`} size="lg" onClose={() => { setLedgerRow(null); setLedger(null); }}>
          {ledgerLoading || !ledger ? (
            <Loading label={t.loading} />
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                <span><span className="text-muted">Room: </span><strong>{ledger.building_name ?? "—"}{ledger.room_number ? ` · Room ${ledger.room_number}` : ""}{ledger.seat_label ? ` · ${ledger.seat_label}` : ""}</strong></span>
                <span><span className="text-muted">Status: </span><strong>{ledger.resident_status}</strong></span>
                <span><span className="text-muted">Since: </span><strong>{formatDate(ledger.start_date)}</strong></span>
                <span><span className="text-muted">Security deposit: </span><strong>{formatRs(ledger.security_paid)}</strong> <span className="text-muted">(kept separate from rent)</span></span>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-card border border-line p-3"><p className="text-xs text-muted">Total expected</p><p className="text-lg font-semibold tabular-nums">{formatRs(ledger.total_expected)}</p></div>
                <div className="rounded-card border border-line p-3"><p className="text-xs text-muted">Paid</p><p className="text-lg font-semibold text-success tabular-nums">{formatRs(ledger.total_paid)}</p></div>
                <div className="rounded-card border border-line p-3"><p className="text-xs text-muted">Outstanding</p><p className="text-lg font-semibold text-danger tabular-nums">{formatRs(ledger.total_outstanding)}</p></div>
                <div className="rounded-card border border-line p-3"><p className="text-xs text-muted">Previous unpaid</p><p className="text-lg font-semibold tabular-nums">{formatRs(ledger.previous_unpaid)}</p></div>
              </div>
              {ledger.cycles.map((c) => (
                <div key={c.id} className="rounded-card border border-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{formatDate(c.start_date)} – {formatDate(c.due_date)}</p>
                    {c.remaining === 0 ? (
                      <StatusPill status="paid" label="Paid" />
                    ) : c.is_partial && c.is_overdue ? (
                      <span className="flex gap-1"><StatusPill status="partial" label="Partially paid" /><StatusPill status="overdue" label="Overdue" /></span>
                    ) : (
                      <StatusPill status={c.timing_status === "overdue" ? "overdue" : c.timing_status === "upcoming" ? "upcoming" : "due"} label={c.display_status} />
                    )}
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
                    <div className="flex justify-between"><dt className="text-muted">Base rent</dt><dd className="tabular-nums">{formatRs(c.base_amount)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Extras</dt><dd className="tabular-nums">{formatRs(c.extras_amount)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Adjustments</dt><dd className="tabular-nums">{c.adjustments_amount === 0 ? "—" : formatRs(c.adjustments_amount)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Total payable</dt><dd className="font-semibold tabular-nums">{formatRs(c.adjusted_total)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Paid</dt><dd className="tabular-nums">{formatRs(c.paid_amount)}</dd></div>
                    <div className="flex justify-between"><dt className="text-muted">Outstanding</dt><dd className="font-semibold tabular-nums">{formatRs(c.remaining)}</dd></div>
                  </dl>
                  {c.adjustments.length > 0 ? (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Adjustments</p>
                      {c.adjustments.map((a) => (
                        <p key={a.id} className="mt-1 text-sm">
                          {a.kind === "discount" ? "Discount" : "Charge"} {formatRs(a.amount)} — {a.reason}
                          <span className="text-muted"> · {a.created_by ?? "Admin"} · {formatDate(a.effective_date)}</span>
                        </p>
                      ))}
                    </div>
                  ) : null}
                  {c.payments.length > 0 ? (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Payments</p>
                      {c.payments.map((p) => (
                        <p key={p.id} className="mt-1 text-sm">
                          {formatRs(p.amount)} · {p.method} · {p.payment_date ? formatDate(p.payment_date) : "—"} ·{" "}
                          <StatusPill status={p.status} label={p.status} />
                          {p.status === "rejected" && p.reject_reason ? <span className="text-muted"> — {p.reject_reason}</span> : null}
                        </p>
                      ))}
                    </div>
                  ) : null}
                  {c.remaining > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setAdjustCycleId(adjustCycleId === c.id ? null : c.id);
                          setAdjustAmount("");
                          setAdjustReason("");
                          setAdjustError("");
                        }}
                      >
                        {adjustCycleId === c.id ? "Cancel adjustment" : "Add adjustment"}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => {
                          const row = rows.find((x) => x.resident_id === ledger.resident_id);
                          if (row) {
                            setLedgerRow(null);
                            setLedger(null);
                            openRecord(row);
                          }
                        }}
                      >
                        Record payment
                      </Button>
                    </div>
                  ) : null}
                  {adjustCycleId === c.id ? (
                    <div className="mt-3 space-y-3 rounded-card border border-line bg-page p-3">
                      <p className="text-sm font-semibold">One-time adjustment — reason is required</p>
                      {adjustError ? <ErrorBox message={adjustError} /> : null}
                      <div className="grid gap-3 sm:grid-cols-3">
                        <Field label="Type">
                          <select className={inputCls} value={adjustKind} onChange={(e) => setAdjustKind(e.target.value as "discount" | "charge")}>
                            <option value="discount">Discount</option>
                            <option value="charge">Extra charge</option>
                          </select>
                        </Field>
                        <Field label="Amount (Rs)">
                          <input className={inputCls} type="number" min={1} value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)} />
                        </Field>
                        <Field label="Reason">
                          <input className={inputCls} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="Why this adjustment?" />
                        </Field>
                      </div>
                      <Button onClick={() => void submitAdjustment(c.id)} loading={adjustBusy}>
                        Save adjustment
                      </Button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </Modal>
      ) : null}

      {/* WhatsApp reminder — reviewed before sending */}
      {remindRow ? (
        <Modal title={`WhatsApp reminder — ${remindRow.full_name}`} onClose={() => setRemindRow(null)}>
          <p className="text-sm text-muted">Review the message, then open WhatsApp to send it yourself. Nothing is sent automatically.</p>
          <div className="mt-3 rounded-card border border-line bg-page p-4 text-sm whitespace-pre-wrap">{reminderText(remindRow)}</div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRemindRow(null)}>Cancel</Button>
            {remindRow.whatsapp_url ? (
              <a
                href={remindRow.whatsapp_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white"
              >
                <MessageCircle className="h-4 w-4" aria-hidden />
                Open WhatsApp
              </a>
            ) : null}
          </div>
        </Modal>
      ) : null}

      {/* Record payment */}
      {recordRow ? (
        <Modal title={`Record payment — ${recordRow.full_name}`} onClose={() => setRecordRow(null)}>
          <p className="text-sm text-muted">For money received in hand (e.g. cash). It is recorded as approved at once and updates the rent cycle.</p>
          {recordError ? <div className="mt-3"><ErrorBox message={recordError} /></div> : null}
          <div className="mt-4 space-y-4">
            <Field label="Rent cycle">
              <select
                className={inputCls}
                value={recordCycleId}
                onChange={(e) => {
                  const id = e.target.value === "" ? "" : Number(e.target.value);
                  setRecordCycleId(id);
                  const c = recordRow.cycles.find((x) => x.id === id);
                  if (c) setRecordAmount(String(c.remaining));
                }}
              >
                {recordRow.cycles.filter((c) => c.remaining > 0).map((c) => (
                  <option key={c.id} value={c.id}>
                    {formatDate(c.start_date)} – {formatDate(c.due_date)} · {formatRs(c.remaining)} due
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount (Rs)">
              <input className={inputCls} type="number" min={1} value={recordAmount} onChange={(e) => setRecordAmount(e.target.value)} />
            </Field>
            <Field label="Method">
              <select className={inputCls} value={recordMethod} onChange={(e) => setRecordMethod(e.target.value)}>
                <option>Cash</option>
                <option>JazzCash</option>
                <option>Easypaisa</option>
                <option>Bank</option>
              </select>
            </Field>
            <Field label="Payment date">
              <input className={inputCls} type="date" value={recordDate} onChange={(e) => setRecordDate(e.target.value)} />
            </Field>
            <Button onClick={() => void submitRecord()} loading={recordBusy}>Record payment</Button>
          </div>
        </Modal>
      ) : null}

      {/* Resident profile */}
      {person ? (
        <Modal title="Resident profile" size="lg" onClose={() => setPerson(null)}>
          <PersonCard person={person} />
        </Modal>
      ) : null}
    </AdminShell>
  );
}

/* useSearchParams needs a Suspense boundary (Next.js App Router). */
export default function AdminRentPage() {
  return (
    <Suspense fallback={<Loading label="Loading…" />}>
      <AdminRentPageContent />
    </Suspense>
  );
}
