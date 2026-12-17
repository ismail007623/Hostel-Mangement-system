"use client";

import { useMemo, useState } from "react";
import {
  ArrowUpDown,
  Banknote,
  BedSingle,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  Image as ImageIcon,
  MoreHorizontal,
  Phone,
  ReceiptText,
  Wallet,
} from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import {
  Button,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeadCell,
  TableRow,
  useToast,
} from "@/components/ui";
import { ResponsiveDataView } from "@/components/responsive/ResponsiveDataView";
import { PaymentActions } from "./PaymentActions";
import { initials, type Payment } from "./types";

function accommodation(p: Payment) {
  const room = p.room_number ? `Room ${p.room_number}` : "—";
  const seat = p.seat_label ? ` · ${p.seat_label}` : "";
  return `${room}${seat}`;
}

function roomSeatLine(p: Payment) {
  const room = p.room_number ? `Room ${p.room_number}` : null;
  const seat = p.seat_label ? `Seat ${p.seat_label.replace(/^Seat\s*/i, "")}` : null;
  return [room, seat].filter(Boolean).join(" · ") || "—";
}

function statusLabel(status: string) {
  return status.replace(/^\w/, (c) => c.toUpperCase());
}

export function PaymentsTable({
  loading,
  hasAnyRows,
  rows,
  filtersActive,
  page,
  pages,
  total,
  onPage,
  onView,
  onApprove,
  onReject,
  onReceipt,
  onReverse,
  onClearFilters,
}: {
  loading: boolean;
  hasAnyRows: boolean;
  rows: Payment[];
  filtersActive: boolean;
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  onView: (p: Payment) => void;
  onApprove: (p: Payment) => void;
  onReject: (p: Payment) => void;
  onReceipt: (p: Payment) => void;
  onReverse: (p: Payment) => void;
  onClearFilters: () => void;
}) {
  const { success, error } = useToast();
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const da = a.payment_date ?? "";
      const db = b.payment_date ?? "";
      return sortDir === "desc" ? db.localeCompare(da) : da.localeCompare(db);
    });
    return copy;
  }, [rows, sortDir]);

  async function copyRef(ref: string | null | undefined) {
    if (!ref) return;
    try {
      await navigator.clipboard.writeText(ref);
      success("Reference copied");
    } catch {
      error("Could not copy reference");
    }
  }

  if (!loading && !hasAnyRows) {
    return (
      <EmptyState
        compact
        icon={Banknote}
        title="No payments yet"
        description="Record a cash payment, or wait for residents to submit proofs."
      />
    );
  }

  const empty =
    !loading && rows.length === 0 ? (
      <EmptyState
        compact
        icon={Banknote}
        title="No matching payments"
        description="Try a different search, period, or clear the filters."
        action={
          filtersActive ? (
            <Button variant="secondary" onClick={onClearFilters}>
              Clear filters
            </Button>
          ) : undefined
        }
      />
    ) : null;

  return (
    <>
      {/* Mobile list heading */}
      <div className="mb-2 flex items-center justify-between gap-2 sm:hidden">
        <h2 className="text-sm font-bold text-ink">
          Payments ({total})
        </h2>
        <button
          type="button"
          aria-label={`Sort by date ${sortDir === "desc" ? "ascending" : "descending"}`}
          onClick={() => setSortDir((d) => (d === "desc" ? "asc" : "desc"))}
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-white hover:text-ink"
        >
          <ArrowUpDown className="h-4 w-4" aria-hidden />
        </button>
      </div>

      <ResponsiveDataView
        loading={loading}
        empty={empty}
        page={page}
        pages={pages}
        total={total}
        onPage={onPage}
        table={
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableHeadCell>Reference</TableHeadCell>
                  <TableHeadCell>Resident</TableHeadCell>
                  <TableHeadCell>Accommodation</TableHeadCell>
                  <TableHeadCell>Billing period</TableHeadCell>
                  <TableHeadCell className="text-right">Amount</TableHeadCell>
                  <TableHeadCell>Method</TableHeadCell>
                  <TableHeadCell>Date</TableHeadCell>
                  <TableHeadCell>Source</TableHeadCell>
                  <TableHeadCell>Proof</TableHeadCell>
                  <TableHeadCell>Status</TableHeadCell>
                  <TableHeadCell className="text-center">Actions</TableHeadCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id} className="hover:bg-page/80">
                    <TableCell className="whitespace-nowrap py-2.5 font-mono text-xs font-semibold">
                      {p.reference ?? "—"}
                    </TableCell>
                    <TableCell className="py-2.5">
                      <button
                        type="button"
                        onClick={() => onView(p)}
                        className="flex min-w-0 items-center gap-2.5 text-left"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-active text-xs font-semibold text-brand">
                          {initials(p.full_name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-semibold text-brand hover:underline">
                            {p.full_name}
                          </span>
                          <span className="block break-words text-xs text-muted">{p.phone}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="max-w-[160px] py-2.5">
                      <span className="block break-words text-sm font-medium text-ink">{accommodation(p)}</span>
                      <span className="block break-words text-xs text-muted">{p.building_name ?? "—"}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-sm text-muted">
                      {p.cycle ? `${formatDate(p.cycle.start_date)} – ${formatDate(p.cycle.due_date)}` : "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-right text-sm font-semibold tabular-nums">
                      {formatRs(p.amount)}
                    </TableCell>
                    <TableCell className="py-2.5 text-sm">
                      <span className="block">{p.method}</span>
                      {p.method_detail ? <span className="block text-xs text-muted">{p.method_detail}</span> : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-sm">{formatDate(p.payment_date)}</TableCell>
                    <TableCell className="py-2.5 text-sm text-muted">
                      {p.source === "admin" ? "Admin" : "Resident"}
                    </TableCell>
                    <TableCell className="py-2.5">
                      {p.has_proof ? (
                        <ImageIcon className="h-4 w-4 text-brand" aria-label="Proof attached" />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </TableCell>
                    <TableCell className="py-2.5">
                      <span className="inline-flex rounded-md bg-active px-2 py-0.5 text-xs font-semibold text-brand">
                        {statusLabel(p.status)}
                      </span>
                    </TableCell>
                    <TableCell className="overflow-visible py-2.5 text-center">
                      <PaymentActions
                        name={p.full_name}
                        status={p.status}
                        onView={() => onView(p)}
                        onApprove={() => onApprove(p)}
                        onReject={() => onReject(p)}
                        onReceipt={() => onReceipt(p)}
                        onReverse={() => onReverse(p)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        }
        cards={sortedRows.map((p) => (
          <article key={p.id} className="rounded-xl border border-line/80 bg-white p-3 shadow-[0_1px_3px_rgba(16,61,48,0.06)]">
            <div className="flex items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-ink">
                {initials(p.full_name)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold leading-snug text-ink">{p.full_name}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                      <Phone className="h-3 w-3 shrink-0 opacity-70" aria-hidden />
                      <span className="truncate">{p.phone}</span>
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                      p.status === "approved"
                        ? "bg-[#E8F5E9] text-success"
                        : p.status === "pending"
                          ? "bg-[#FFF8E1] text-warning"
                          : "bg-[#FFEBEE] text-danger"
                    }`}
                  >
                    {p.status === "approved" ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : null}
                    {statusLabel(p.status)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-3 gap-1 border-t border-line/70 pt-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-bold tabular-nums text-ink">{formatRs(p.amount)}</p>
                <p className="text-[10px] text-muted">Amount</p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 truncate text-[13px] font-semibold text-ink">
                  <Wallet className="h-3 w-3 shrink-0 text-muted" aria-hidden />
                  <span className="truncate">{p.method}</span>
                </p>
                <p className="text-[10px] text-muted">Method</p>
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[13px] font-semibold text-ink">
                  <Calendar className="h-3 w-3 shrink-0 text-muted" aria-hidden />
                  <span className="truncate">{formatDate(p.payment_date)}</span>
                </p>
                <p className="text-[10px] text-muted">Date</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onView(p)}
              className="mt-2 flex w-full items-center gap-2 rounded-lg bg-[#F0F4F2] px-2.5 py-1.5 text-left"
            >
              <BedSingle className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-semibold text-ink">{roomSeatLine(p)}</span>
                <span className="block truncate text-[10px] text-muted">{p.building_name ?? "—"}</span>
              </span>
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden />
            </button>

            <div className="mt-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                className="inline-flex min-w-0 items-center gap-1 text-[11px] font-medium text-muted"
                onClick={() => void copyRef(p.reference)}
              >
                <span className="truncate font-mono text-[11px] font-semibold text-ink">{p.reference ?? "—"}</span>
                {p.reference ? <Copy className="h-3 w-3 shrink-0" aria-hidden /> : null}
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                <ImageIcon className="h-3 w-3" aria-hidden />
                {p.has_proof ? "Proof" : "No Proof"}
              </span>
            </div>

            <div className="mt-2 flex items-center gap-1.5">
              <Button
                variant="secondary"
                icon={Eye}
                className="h-8 min-h-0 flex-1 px-2 text-[11px]"
                onClick={() => onView(p)}
              >
                View Details
              </Button>
              {p.status === "approved" || p.status === "reversed" ? (
                <Button
                  variant="tertiary"
                  icon={ReceiptText}
                  className="h-8 min-h-0 flex-1 px-2 text-[11px]"
                  onClick={() => onReceipt(p)}
                >
                  Receipt
                </Button>
              ) : p.status === "pending" ? (
                <Button variant="primary" className="h-8 min-h-0 flex-1 px-2 text-[11px]" onClick={() => onApprove(p)}>
                  Approve
                </Button>
              ) : (
                <Button variant="secondary" className="h-8 min-h-0 flex-1 px-2 text-[11px]" onClick={() => onView(p)}>
                  Open
                </Button>
              )}
              <DropdownMenu
                label={`More actions for ${p.full_name}`}
                trigger={
                  <IconButton
                    label={`More actions for ${p.full_name}`}
                    icon={MoreHorizontal}
                    className="h-8 w-8 shrink-0"
                  />
                }
              >
                <DropdownMenuItem icon={Eye} onSelect={() => onView(p)}>
                  View details
                </DropdownMenuItem>
                {p.status === "pending" ? (
                  <>
                    <DropdownMenuItem onSelect={() => onApprove(p)}>Approve</DropdownMenuItem>
                    <DropdownMenuItem danger onSelect={() => onReject(p)}>
                      Reject
                    </DropdownMenuItem>
                  </>
                ) : null}
                {p.status === "approved" ? (
                  <DropdownMenuItem danger onSelect={() => onReverse(p)}>
                    Reverse payment
                  </DropdownMenuItem>
                ) : null}
                {p.status === "approved" || p.status === "reversed" ? (
                  <DropdownMenuItem icon={ReceiptText} onSelect={() => onReceipt(p)}>
                    Download receipt
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenu>
            </div>
          </article>
        ))}
      />
    </>
  );
}
