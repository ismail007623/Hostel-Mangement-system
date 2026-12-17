"use client";

import { Wallet } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import {
  Button,
  EmptyState,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeadCell,
  TableRow,
} from "@/components/ui";
import { ResponsiveDataView } from "@/components/responsive/ResponsiveDataView";
import { RecordCard, RecordCardMeta, RecordCardRow, RecordCardTitle } from "@/components/responsive/RecordCard";
import { RentActions } from "./RentActions";
import { initials, type OverviewRow } from "./types";

function rentStatusCell(r: OverviewRow) {
  const paidOut = r.total_outstanding === 0;
  if (paidOut) return <StatusPill status="paid" label="Paid" />;
  if (r.has_partial && r.worst_timing === "overdue") {
    return (
      <span className="flex flex-wrap gap-1">
        <StatusPill status="partial" label="Partially paid" />
        <StatusPill status="overdue" label="Overdue" />
      </span>
    );
  }
  if (r.worst_timing === "overdue") return <StatusPill status="overdue" label="Overdue" />;
  if (r.worst_timing === "due") return <StatusPill status="due" label="Due" />;
  return <StatusPill status="upcoming" label="Upcoming" />;
}

function accommodation(r: OverviewRow) {
  const room = r.room_number ? `Room ${r.room_number}` : "—";
  const seat = r.seat_label ? ` · ${r.seat_label}` : "";
  return `${room}${seat}`;
}

export function RentTable({
  loading,
  hasAnyRows,
  rows,
  filtersActive,
  page,
  pages,
  total,
  onPage,
  onView,
  onRecord,
  onRemind,
  onProfile,
  onClearFilters,
}: {
  loading: boolean;
  hasAnyRows: boolean;
  rows: OverviewRow[];
  filtersActive: boolean;
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  onView: (r: OverviewRow) => void;
  onRecord: (r: OverviewRow) => void;
  onRemind: (r: OverviewRow) => void;
  onProfile: (residentId: number) => void;
  onClearFilters: () => void;
}) {
  if (!loading && !hasAnyRows) {
    return (
      <EmptyState
        compact
        icon={Wallet}
        title="No rent records in this period"
        description="Try a different billing period, or check that residents have active cycles."
      />
    );
  }

  const empty =
    !loading && rows.length === 0 ? (
      <EmptyState
        compact
        icon={Wallet}
        title="No matching rent records"
        description="Try a different status, search, or clear the filters."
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
              <TableRow className="bg-active/50">
                <TableHeadCell className="bg-active/50 text-brand">Resident</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-brand">Accommodation</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-brand">Billing period</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-right text-brand">Total payable</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-right text-brand">Paid</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-right text-brand">Outstanding</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-brand">Due date</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-brand">Rent status</TableHeadCell>
                <TableHeadCell className="bg-active/50 text-center text-brand">Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const latest = r.cycles[r.cycles.length - 1];
                return (
                  <TableRow key={r.resident_id} className="hover:bg-page/80">
                    <TableCell className="py-2.5">
                      <button type="button" onClick={() => onView(r)} className="flex min-w-0 items-center gap-2.5 text-left">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-active text-xs font-semibold text-brand">
                          {initials(r.full_name)}
                        </span>
                        <span className="min-w-0">
                          <span className="block break-words text-sm font-semibold text-brand hover:underline">
                            {r.full_name}
                          </span>
                          <span className="block break-words text-xs text-muted">{r.phone}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="max-w-[180px] py-2.5">
                      <span className="block break-words text-sm font-medium text-ink">{accommodation(r)}</span>
                      <span className="block break-words text-xs text-muted">{r.building_name ?? "—"}</span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5">
                      <span className="block text-sm">
                        {formatDate(r.cycles[0]?.start_date)} – {formatDate(r.latest_due_date)}
                      </span>
                      <span className="block text-xs text-muted">
                        {r.cycles.length} cycle{r.cycles.length === 1 ? "" : "s"}
                        {r.open_cycles_count > 0 ? ` · ${r.open_cycles_count} open` : ""}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-right tabular-nums">
                      <span className="block text-sm font-semibold">{formatRs(r.total_payable)}</span>
                      {latest ? (
                        <span className="block text-xs text-muted">
                          {formatRs(latest.base_amount)} + extras {formatRs(latest.extras_amount)}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-right text-sm tabular-nums">
                      {formatRs(r.total_paid)}
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-right text-sm font-semibold tabular-nums">
                      <span
                        className={
                          r.total_outstanding > 0
                            ? r.worst_timing === "overdue"
                              ? "text-danger"
                              : "text-warning"
                            : "text-success"
                        }
                      >
                        {formatRs(r.total_outstanding)}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-sm">
                      {r.earliest_due_date ? formatDate(r.earliest_due_date) : "—"}
                    </TableCell>
                    <TableCell className="py-2.5">{rentStatusCell(r)}</TableCell>
                    <TableCell className="overflow-visible py-2.5 text-center">
                      <RentActions
                        name={r.full_name}
                        canRemind={Boolean(r.whatsapp_url)}
                        onView={() => onView(r)}
                        onRecord={() => onRecord(r)}
                        onRemind={() => onRemind(r)}
                        onProfile={() => onProfile(r.resident_id)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      }
      cards={rows.map((r) => (
        <RecordCard
          key={r.resident_id}
          onClick={() => onView(r)}
          actions={
            <RentActions
              name={r.full_name}
              canRemind={Boolean(r.whatsapp_url)}
              onView={() => onView(r)}
              onRecord={() => onRecord(r)}
              onRemind={() => onRemind(r)}
              onProfile={() => onProfile(r.resident_id)}
            />
          }
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-active text-xs font-semibold text-brand">
                {initials(r.full_name)}
              </span>
              <div className="min-w-0">
                <RecordCardTitle>{r.full_name}</RecordCardTitle>
                <RecordCardMeta>
                  {accommodation(r)}
                  {r.building_name ? ` · ${r.building_name}` : ""}
                </RecordCardMeta>
              </div>
            </div>
            {rentStatusCell(r)}
          </div>
          <RecordCardRow label="Payable" value={formatRs(r.total_payable)} emphasize />
          <RecordCardRow label="Paid" value={formatRs(r.total_paid)} />
          <RecordCardRow
            label="Outstanding"
            value={
              <span
                className={
                  r.total_outstanding > 0
                    ? r.worst_timing === "overdue"
                      ? "text-danger"
                      : "text-warning"
                    : "text-success"
                }
              >
                {formatRs(r.total_outstanding)}
              </span>
            }
            emphasize
          />
          <RecordCardRow label="Due" value={r.earliest_due_date ? formatDate(r.earliest_due_date) : "—"} />
        </RecordCard>
      ))}
    />
  );
}
