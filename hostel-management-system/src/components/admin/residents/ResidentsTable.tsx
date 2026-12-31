"use client";

import { UserPlus, Users } from "lucide-react";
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
import { ResidentActions } from "./ResidentActions";
import { formatAccommodation, initials, type ResidentRow, type SeatLocation } from "./types";

function accommodation(r: ResidentRow, loc?: SeatLocation): string {
  if (loc) return formatAccommodation(loc);
  // Fallback to fields on the row itself (seat lookup may not have loaded).
  const parts = [
    r.building_name ?? "",
    r.room_number ? `Room ${r.room_number}` : "",
    r.seat_label ?? "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : "—";
}

export function ResidentsTable({
  loading,
  rows,
  seatMap,
  filtersActive,
  page,
  pages,
  total,
  onPage,
  onView,
  onEdit,
  onDelete,
  onClearFilters,
  onAdd,
}: {
  loading: boolean;
  rows: ResidentRow[];
  seatMap: Record<number, SeatLocation>;
  filtersActive: boolean;
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  onView: (id: number) => void;
  onEdit: (id: number) => void;
  onDelete: (row: ResidentRow) => void;
  onClearFilters: () => void;
  onAdd: () => void;
}) {
  const empty =
    !loading && rows.length === 0 ? (
      <EmptyState
        compact
        icon={Users}
        title={filtersActive ? "No residents match" : "No residents yet"}
        description={
          filtersActive
            ? "Try a different search or clear the filters."
            : "Invite them from Applications, or add one manually."
        }
        action={
          filtersActive ? (
            <Button variant="secondary" onClick={onClearFilters}>
              Clear filters
            </Button>
          ) : (
            <Button variant="primary" icon={UserPlus} onClick={onAdd}>
              Add resident
            </Button>
          )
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
              <TableRow>
                <TableHeadCell>Resident</TableHeadCell>
                <TableHeadCell>Phone</TableHeadCell>
                <TableHeadCell>Accommodation</TableHeadCell>
                <TableHeadCell>Monthly rent</TableHeadCell>
                <TableHeadCell>Due date</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell className="text-center">Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => {
                const loc = r.seat_id != null ? seatMap[r.seat_id] : undefined;
                const totalRent = r.monthly_total ?? r.monthly_rent;
                const extras = r.extras_total ?? 0;
                return (
                  <TableRow key={r.id} className="hover:bg-page/80">
                    <TableCell className="py-2.5">
                      <button type="button" onClick={() => onView(r.id)} className="flex items-center gap-2.5 text-left">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-active text-xs font-semibold text-brand">
                          {initials(r.full_name)}
                        </span>
                        <span className="break-words font-semibold text-brand hover:underline">{r.full_name}</span>
                      </button>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-sm">{r.phone}</TableCell>
                    <TableCell className="max-w-[220px] break-words py-2.5 text-sm text-ink">
                      {accommodation(r, loc)}
                    </TableCell>
                    <TableCell className="py-2.5">
                      <span className="block text-sm font-semibold tabular-nums text-ink">{formatRs(totalRent)}/mo</span>
                      <span className="block text-xs text-muted">
                        {extras > 0
                          ? `${formatRs(r.monthly_rent)} base + ${formatRs(extras)} extras`
                          : `${formatRs(r.monthly_rent)} base`}
                      </span>
                    </TableCell>
                    <TableCell className="whitespace-nowrap py-2.5 text-sm">{formatDate(r.next_due_date)}</TableCell>
                    <TableCell className="py-2.5">
                      <StatusPill status={r.status} />
                    </TableCell>
                    <TableCell className="overflow-visible py-2.5 text-center">
                      <ResidentActions
                        name={r.full_name}
                        phone={r.phone}
                        status={r.status}
                        onView={() => onView(r.id)}
                        onEdit={() => onEdit(r.id)}
                        onDelete={() => onDelete(r)}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      }
      cards={rows.map((r) => {
        const loc = r.seat_id != null ? seatMap[r.seat_id] : undefined;
        const totalRent = r.monthly_total ?? r.monthly_rent;
        return (
          <RecordCard
            key={r.id}
            onClick={() => onView(r.id)}
            actions={
              <ResidentActions
                name={r.full_name}
                phone={r.phone}
                status={r.status}
                onView={() => onView(r.id)}
                onEdit={() => onEdit(r.id)}
                onDelete={() => onDelete(r)}
              />
            }
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-active text-xs font-semibold text-brand">
                  {initials(r.full_name)}
                </span>
                <div className="min-w-0">
                  <RecordCardTitle>{r.full_name}</RecordCardTitle>
                  <RecordCardMeta>{r.phone}</RecordCardMeta>
                </div>
              </div>
              <StatusPill status={r.status} />
            </div>
            <RecordCardRow label="Room" value={accommodation(r, loc)} />
            <RecordCardRow label="Rent" value={`${formatRs(totalRent)}/mo`} emphasize />
            <RecordCardRow label="Due" value={formatDate(r.next_due_date)} />
          </RecordCard>
        );
      })}
    />
  );
}
