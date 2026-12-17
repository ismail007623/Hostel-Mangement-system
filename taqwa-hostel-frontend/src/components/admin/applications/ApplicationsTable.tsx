"use client";

import { Inbox, UserPlus } from "lucide-react";
import { formatDate } from "@/lib/api";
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
import { ApplicationActions } from "./ApplicationActions";
import { initials, type Application } from "./types";

export function ApplicationsTable({
  loading,
  hasAnyRows,
  rows,
  filtersActive,
  page,
  pages,
  total,
  onPage,
  statusLabel,
  onView,
  onApprove,
  onReject,
  onClearFilters,
  onInvite,
}: {
  loading: boolean;
  hasAnyRows: boolean;
  rows: Application[];
  filtersActive: boolean;
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  statusLabel: (status: string) => string;
  onView: (a: Application) => void;
  onApprove: (a: Application) => void;
  onReject: (a: Application) => void;
  onClearFilters: () => void;
  onInvite: () => void;
}) {
  if (!loading && !hasAnyRows) {
    return (
      <EmptyState
        compact
        icon={Inbox}
        title="No applications yet"
        description="Invite a resident to apply. Login starts only after you approve."
        action={
          <Button variant="primary" icon={UserPlus} onClick={onInvite}>
            Invite resident
          </Button>
        }
      />
    );
  }

  const empty =
    !loading && rows.length === 0 ? (
      <EmptyState
        compact
        icon={Inbox}
        title="No matching applications"
        description="Try a different status, search, or date range."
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
              <TableRow>
                <TableHeadCell>Applicant</TableHeadCell>
                <TableHeadCell>Phone</TableHeadCell>
                <TableHeadCell>Preferred</TableHeadCell>
                <TableHeadCell>Applied</TableHeadCell>
                <TableHeadCell>Source</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell className="text-center">Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id} className="hover:bg-page/80">
                  <TableCell className="py-2.5">
                    <button type="button" onClick={() => onView(a)} className="flex min-w-0 items-center gap-2.5 text-left">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-active text-xs font-semibold text-brand">
                        {initials(a.full_name)}
                      </span>
                      <span className="min-w-0">
                        <span className="block break-words text-sm font-semibold text-brand hover:underline">
                          {a.full_name}
                        </span>
                        <span className="block break-words text-xs text-muted">{a.father_name}</span>
                      </span>
                    </button>
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-2.5 text-sm">{a.phone}</TableCell>
                  <TableCell className="max-w-[160px] break-words py-2.5 text-sm text-ink">
                    {a.preferred_room_type ?? "—"}
                  </TableCell>
                  <TableCell className="whitespace-nowrap py-2.5 text-sm">{formatDate(a.created_at)}</TableCell>
                  <TableCell className="py-2.5 text-sm capitalize text-ink">{a.source}</TableCell>
                  <TableCell className="py-2.5">
                    <StatusPill status={a.status} label={statusLabel(a.status)} />
                  </TableCell>
                  <TableCell className="overflow-visible py-2.5 text-center">
                    <ApplicationActions
                      name={a.full_name}
                      status={a.status}
                      onView={() => onView(a)}
                      onApprove={() => onApprove(a)}
                      onReject={() => onReject(a)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      }
      cards={rows.map((a) => (
        <RecordCard
          key={a.id}
          onClick={() => onView(a)}
          actions={
            <ApplicationActions
              name={a.full_name}
              status={a.status}
              onView={() => onView(a)}
              onApprove={() => onApprove(a)}
              onReject={() => onReject(a)}
            />
          }
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-active text-xs font-semibold text-brand">
                {initials(a.full_name)}
              </span>
              <div className="min-w-0">
                <RecordCardTitle>{a.full_name}</RecordCardTitle>
                <RecordCardMeta>{a.father_name}</RecordCardMeta>
              </div>
            </div>
            <StatusPill status={a.status} label={statusLabel(a.status)} />
          </div>
          <RecordCardRow label="Phone" value={a.phone} />
          <RecordCardRow label="Preferred" value={a.preferred_room_type ?? "—"} />
          <RecordCardRow label="Applied" value={formatDate(a.created_at)} />
          <RecordCardRow label="Source" value={<span className="capitalize">{a.source}</span>} />
        </RecordCard>
      ))}
    />
  );
}
