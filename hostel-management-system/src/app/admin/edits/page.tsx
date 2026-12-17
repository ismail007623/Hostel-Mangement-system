/* Admin profile-edit requests: a resident asked to change name,
   father name, phone, guardian details or CNIC. Nothing changes
   until Qari approves it — the phone is the resident's login and
   the CNIC is their identity. The details view compares the current
   value with the requested value side by side. */

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Eye,
  FileEdit,
  MoreVertical,
  XCircle,
} from "lucide-react";
import { api, ApiError, formatDate } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import {
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenu,
  DropdownMenuItem,
  EmptyState,
  ErrorBox,
  Field,
  IconButton,
  Input,
  Loading,
  MetricCard,
  Modal,
  SearchInput,
  StatusPill,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  useToast,
} from "@/components/ui";
import { MetricGrid } from "@/components/responsive/MetricGrid";
import { FilterBar } from "@/components/responsive/FilterBar";
import { PageHeader } from "@/components/responsive/PageHeader";
import { ResponsiveDataView } from "@/components/responsive/ResponsiveDataView";
import { RecordCard, RecordCardMeta, RecordCardRow, RecordCardTitle } from "@/components/responsive/RecordCard";
import { DetailActions } from "@/components/responsive/DetailActions";
import { DetailIdentity } from "@/components/responsive/DetailIdentity";
import { DetailRow, DetailSection } from "@/components/responsive/DetailRow";

interface ComparisonRow {
  field: string;
  label: string;
  current: string | null;
  requested: string | null;
  stale: boolean;
}

interface EditRequest {
  id: number;
  resident_id: number;
  full_name?: string | null;
  phone?: string | null;
  requested_changes?: Record<string, string>;
  requested_fields?: string[];
  status: string;
  reason?: string | null;
  request_reason?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
  building_name?: string | null;
  portion_name?: string | null;
  room_number?: string | null;
  seat_label?: string | null;
  stale?: boolean;
}

interface EditRequestDetail extends EditRequest {
  father_name?: string | null;
  guardian_name?: string | null;
  guardian_phone?: string | null;
  cnic_number?: string | null;
  comparison?: ComparisonRow[];
}

const TABS = ["pending", "approved", "rejected", "all"] as const;
type Tab = (typeof TABS)[number];

const PAGE_SIZE = 10;

export default function AdminEditsPage() {
  const { t } = useLang();
  const { success } = useToast();
  const [rows, setRows] = useState<EditRequest[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>("pending");
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [detail, setDetail] = useState<EditRequestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState<EditRequestDetail | null>(null);
  const [rejectTarget, setRejectTarget] = useState<EditRequestDetail | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await api<EditRequest[]>("/api/v1/admin/profile-edit-requests", { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const total = rows.length;
    const pending = rows.filter((r) => r.status === "pending").length;
    const approved = rows.filter((r) => r.status === "approved").length;
    const rejected = rows.filter((r) => r.status === "rejected").length;
    return { total, pending, approved, rejected };
  }, [rows]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab !== "all" && r.status !== tab) return false;
      if (q && !(r.full_name ?? "").toLowerCase().includes(q) && !(r.phone ?? "").includes(q)) return false;
      const created = (r.created_at ?? "").slice(0, 10);
      if (from && created < from) return false;
      if (to && created > to) return false;
      return true;
    });
  }, [rows, tab, search, from, to]);

  const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const pageRows = visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function changeTab(next: Tab) {
    setTab(next);
    setPage(1);
  }

  function clearFilters() {
    setSearch("");
    setFrom("");
    setTo("");
    setPage(1);
  }

  async function openDetail(row: EditRequest) {
    setDetailLoading(true);
    try {
      setDetail(await api<EditRequestDetail>(`/api/v1/admin/profile-edit-requests/${row.id}`, { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setDetailLoading(false);
    }
  }

  async function act(id: number, action: "approve" | "reject") {
    setBusy(true);
    try {
      const data = await api<{ applied_fields?: string[] }>(
        `/api/v1/admin/profile-edit-requests/${id}/${action}`,
        {
          method: "POST",
          auth: true,
          body: action === "reject" ? { reason: rejectReason.trim() } : {},
        }
      );
      setRejectReason("");
      setRejectTarget(null);
      setConfirmApprove(null);
      setDetail(null);
      success(
        action === "approve"
          ? `Approved${data.applied_fields?.length ? `: ${data.applied_fields.join(", ")}` : "."}`
          : "Request rejected. The resident's profile was not changed."
      );
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  const initials = (name?: string | null) =>
    (name ?? "?")
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase();

  return (
    <AdminShell>
      <PageHeader
        title="Edit Requests"
        sub="Name, phone or CNIC changes need your approval — the phone is the resident's login. Nothing changes until you approve it."
      />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : (
        <div className="grid gap-4">
          <MetricGrid>
            <MetricCard compact icon={FileEdit} label="Total Requests" value={String(counts.total)} sub="All time" onClick={() => changeTab("all")} />
            <MetricCard compact icon={Clock} label="Pending" value={String(counts.pending)} sub="Awaiting your review" tone="warning" onClick={() => changeTab("pending")} />
            <MetricCard compact icon={CheckCircle2} label="Approved" value={String(counts.approved)} sub="Changes applied" tone="success" onClick={() => changeTab("approved")} />
            <MetricCard compact icon={XCircle} label="Rejected" value={String(counts.rejected)} sub="Profile unchanged" tone="danger" onClick={() => changeTab("rejected")} />
          </MetricGrid>

          <FilterBar
            search={search}
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            searchPlaceholder="Search by name or phone…"
            activeCount={(search.trim() ? 1 : 0) + (from ? 1 : 0) + (to ? 1 : 0)}
            sheetTitle="Edit request filters"
            onReset={clearFilters}
            sheetChildren={
              <div className="grid gap-3">
                <Field label="From">
                  <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
                </Field>
                <Field label="To">
                  <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
                </Field>
                <div className="flex flex-wrap gap-1.5">
                  {TABS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => changeTab(s)}
                      className={`min-h-11 rounded-full px-3 py-2 text-sm font-semibold ${
                        tab === s ? "bg-brand text-white" : "bg-page text-muted hover:text-ink"
                      }`}
                    >
                      {s === "all" ? "All" : s[0].toUpperCase() + s.slice(1)}
                      {s !== "all" ? ` (${counts[s as keyof typeof counts]})` : ""}
                    </button>
                  ))}
                </div>
              </div>
            }
            desktopToolbar={
              <div className="mb-4 grid gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {TABS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => changeTab(s)}
                      className={`rounded-full px-3 py-1.5 text-sm font-semibold ${
                        tab === s ? "bg-brand text-white" : "bg-page text-muted hover:text-ink"
                      }`}
                    >
                      {s === "all" ? "All" : s[0].toUpperCase() + s.slice(1)}
                      {s !== "all" ? ` (${counts[s as keyof typeof counts]})` : ""}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <span className="w-full max-w-xs">
                    <SearchInput
                      label="Search by name or phone"
                      value={search}
                      onChange={(e) => {
                        setSearch(e.target.value);
                        setPage(1);
                      }}
                    />
                  </span>
                  <Field label="From">
                    <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
                  </Field>
                  <Field label="To">
                    <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
                  </Field>
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                </div>
              </div>
            }
          />

          <ResponsiveDataView
            empty={
              pageRows.length === 0 ? (
                <EmptyState
                  compact
                  icon={FileEdit}
                  title={rows.length === 0 ? "No edit requests yet." : "No requests match these filters."}
                  action={
                    rows.length === 0 ? undefined : (
                      <Button variant="secondary" onClick={clearFilters}>
                        Clear filters
                      </Button>
                    )
                  }
                />
              ) : null
            }
            page={safePage}
            pages={pages}
            total={visible.length}
            onPage={setPage}
            table={
              <DataTable>
                <TableHead>
                  <TableRow>
                    <TableHeadCell>Resident</TableHeadCell>
                    <TableHeadCell>Building &amp; room</TableHeadCell>
                    <TableHeadCell>Requested fields</TableHeadCell>
                    <TableHeadCell>Submitted</TableHeadCell>
                    <TableHeadCell>Status</TableHeadCell>
                    <TableHeadCell>Review date</TableHeadCell>
                    <TableHeadCell>Actions</TableHeadCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {pageRows.map((r) => (
                    <TableRow key={r.id} onClick={() => void openDetail(r)}>
                      <TableCell>
                        <span className="flex items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                            {initials(r.full_name)}
                          </span>
                          <span>
                            <span className="block break-words font-semibold text-ink">{r.full_name}</span>
                            <span className="block text-xs text-muted">{r.phone}</span>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>
                        {r.building_name ? `${r.building_name} · Room ${r.room_number ?? "—"}` : "—"}
                        {r.seat_label ? ` · ${r.seat_label}` : ""}
                      </TableCell>
                      <TableCell>
                        {(r.requested_fields ?? []).join(", ") || "—"}
                        {r.stale ? (
                          <span className="mt-0.5 block text-xs font-medium text-warning">Already applied</span>
                        ) : null}
                      </TableCell>
                      <TableCell>{formatDate(r.created_at)}</TableCell>
                      <TableCell>
                        <StatusPill status={r.status} />
                      </TableCell>
                      <TableCell>{r.reviewed_at ? formatDate(r.reviewed_at) : "—"}</TableCell>
                      <TableCell>
                        <DropdownMenu
                          label={`Actions for ${r.full_name ?? "this request"}`}
                          trigger={<IconButton label={`Actions for ${r.full_name ?? "this request"}`} icon={MoreVertical} />}
                        >
                          <DropdownMenuItem icon={Eye} onSelect={() => void openDetail(r)}>
                            View details
                          </DropdownMenuItem>
                          {r.status === "pending" ? (
                            <>
                              <DropdownMenuItem icon={CheckCircle2} onSelect={() => setConfirmApprove({ ...r, comparison: undefined })}>
                                Approve
                              </DropdownMenuItem>
                              <DropdownMenuItem icon={XCircle} danger onSelect={() => { setRejectTarget({ ...r, comparison: undefined }); setRejectReason(""); }}>
                                Reject
                              </DropdownMenuItem>
                            </>
                          ) : null}
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </DataTable>
            }
            cards={pageRows.map((r) => (
              <RecordCard
                key={r.id}
                onClick={() => void openDetail(r)}
                actions={
                  <DropdownMenu
                    label={`Actions for ${r.full_name ?? "this request"}`}
                    trigger={<IconButton label={`Actions for ${r.full_name ?? "this request"}`} icon={MoreVertical} className="h-11 w-11" />}
                  >
                    <DropdownMenuItem icon={Eye} onSelect={() => void openDetail(r)}>
                      View details
                    </DropdownMenuItem>
                    {r.status === "pending" ? (
                      <>
                        <DropdownMenuItem icon={CheckCircle2} onSelect={() => setConfirmApprove({ ...r, comparison: undefined })}>
                          Approve
                        </DropdownMenuItem>
                        <DropdownMenuItem icon={XCircle} danger onSelect={() => { setRejectTarget({ ...r, comparison: undefined }); setRejectReason(""); }}>
                          Reject
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenu>
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <RecordCardTitle>{r.full_name}</RecordCardTitle>
                    <RecordCardMeta>{r.phone}</RecordCardMeta>
                  </div>
                  <StatusPill status={r.status} />
                </div>
                <RecordCardRow
                  label="Room"
                  value={
                    r.building_name
                      ? `${r.building_name} · Room ${r.room_number ?? "—"}${r.seat_label ? ` · ${r.seat_label}` : ""}`
                      : "—"
                  }
                />
                <RecordCardRow label="Fields" value={(r.requested_fields ?? []).join(", ") || "—"} />
                <RecordCardRow label="Submitted" value={formatDate(r.created_at)} />
              </RecordCard>
            ))}
          />
        </div>
      )}

      {detailLoading && !detail ? <Loading label={t.loading} /> : null}

      {detail ? (
        <Modal
          title={`Edit request #${detail.id}`}
          onClose={() => setDetail(null)}
          size="lg"
          variant="full"
          closeAffordance="back"
          footerClassName="!p-3 sm:!px-5 sm:!py-4"
          footer={
            <DetailActions>
              <Button variant="secondary" className="min-h-11 w-full sm:w-auto" onClick={() => setDetail(null)}>
                Close
              </Button>
              {detail.status === "pending" ? (
                <>
                  <Button
                    variant="destructive"
                    className="min-h-11 w-full sm:w-auto"
                    onClick={() => {
                      setRejectTarget(detail);
                      setRejectReason("");
                    }}
                  >
                    Reject
                  </Button>
                  <Button
                    className="min-h-11 w-full sm:w-auto"
                    loading={busy}
                    onClick={() => {
                      setConfirmApprove(detail);
                    }}
                  >
                    Approve
                  </Button>
                </>
              ) : null}
            </DetailActions>
          }
        >
          <div className="grid gap-4">
            <DetailIdentity
              initials={initials(detail.full_name)}
              title={detail.full_name}
              status={<StatusPill status={detail.status} />}
              meta={[
                detail.phone,
                detail.building_name ? `${detail.building_name}, Room ${detail.room_number ?? "—"}` : "",
                detail.seat_label ?? "",
              ]
                .filter(Boolean)
                .join(" · ")}
            />

            <DetailSection title="Request meta" columns={2}>
              <DetailRow label="Submitted" value={formatDate(detail.created_at)} />
              <DetailRow
                label="Review"
                value={
                  detail.reviewed_at
                    ? `${formatDate(detail.reviewed_at)}${detail.reviewed_by_name ? ` by ${detail.reviewed_by_name}` : ""}`
                    : "Not reviewed yet"
                }
              />
            </DetailSection>

            <DetailSection title="Why they asked">
              <p className="py-2.5 text-sm text-muted">
                {detail.request_reason?.trim() ? detail.request_reason : "No reason given."}
              </p>
            </DetailSection>

            <section className="grid gap-0">
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Requested changes</h3>
              <div className="overflow-x-auto border-t border-line">
                <table className="w-full min-w-80 border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-line text-start text-xs uppercase tracking-wide text-muted">
                      <th className="py-2 pe-2 text-start font-semibold">Field</th>
                      <th className="py-2 pe-2 text-start font-semibold">Current</th>
                      <th className="py-2 text-start font-semibold">Requested</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(detail.comparison ?? []).map((row) => (
                      <tr key={row.field} className="border-b border-line last:border-0">
                        <td className="py-2 pe-2 font-medium text-ink">{row.label}</td>
                        <td className="py-2 pe-2 text-muted">{row.current ?? "—"}</td>
                        <td className="py-2">
                          <span className={row.stale ? "text-muted line-through" : "font-semibold text-brand"}>
                            {row.requested ?? "—"}
                          </span>
                          {row.stale ? (
                            <span className="ms-2 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-warning">
                              Already applied
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted">
                Only the highlighted requested values change on approval. Room, seat, rent and security are never changed here.
              </p>
            </section>

            {detail.status === "rejected" && detail.reason ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5">
                <p className="text-sm font-semibold text-danger">Rejected — {detail.reason}</p>
              </div>
            ) : null}
            {detail.status !== "pending" ? (
              <p className="text-sm text-muted">
                This request is a read-only record. The resident can send a new request if anything is still wrong.
              </p>
            ) : null}
          </div>
        </Modal>
      ) : null}

      <ConfirmDialog
        open={confirmApprove !== null}
        title="Approve this edit request?"
        message={
          confirmApprove
            ? `Apply the requested changes to ${confirmApprove.full_name ?? "this resident"}'s profile? Room, seat, rent and security stay unchanged.`
            : ""
        }
        confirmLabel="Approve"
        onConfirm={() => confirmApprove && act(confirmApprove.id, "approve")}
        onCancel={() => setConfirmApprove(null)}
        loading={busy}
      />

      {rejectTarget ? (
        <Modal title="Reject this edit request?" onClose={() => setRejectTarget(null)}>
          <p className="text-sm text-muted">
            Nothing changes for the resident. They will see your reason and can send a corrected request.
          </p>
          <div className="mt-3">
            <Input
              label="Rejection reason (required)"
              placeholder="Why is this change not approved?"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant="destructive"
              disabled={rejectReason.trim().length < 3}
              loading={busy}
              onClick={() => act(rejectTarget.id, "reject")}
            >
              Reject request
            </Button>
            <Button variant="secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
          </div>
        </Modal>
      ) : null}
    </AdminShell>
  );
}
