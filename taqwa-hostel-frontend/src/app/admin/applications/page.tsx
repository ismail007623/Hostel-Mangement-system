/* Admin applications & admissions: invite link (Qari sends it on
   WhatsApp himself), list applications, review them in a details
   view, approve with a 3-step wizard (review -> accommodation ->
   rent & security) or reject with a reason. Approving creates the
   resident login — before that, login is not possible. The approve
   wizard only ever lists vacant seats, and the backend revalidates
   the seat, phone and CNIC before creating anything.
   Invite links are one-time and live 7 days: once used, expired or
   revoked, the link stops working.
   The list endpoint returns a plain (unpaginated) array, so the
   status tabs, search, date filters and pagination below are
   client-side over the loaded list. */

"use client";

import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Fan,
  Flame,
  Inbox,
  Link2,
  MessageCircle,
  Plus,
  RefreshCw,
  Snowflake,
  Trash2,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { api, ApiError, formatDate, formatRs, unwrapPage, type Page } from "@/lib/api";
import { EXTRA_PRESETS } from "@/components/ExtraCharges";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import PersonCard, { type PersonCardData } from "@/components/PersonCard";
import {
  Button,
  DataTable,
  EmptyState,
  ErrorBox,
  Input,
  Loading,
  MetricCard,
  Modal,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  TableBody,
  TableCell,
  TableHead,
  TableHeadCell,
  TableRow,
  Toolbar,
  useToast,
} from "@/components/ui";

interface Application {
  id: number;
  full_name: string;
  father_name: string;
  phone: string;
  guardian_phone: string;
  cnic_number: string;
  start_date: string;
  monthly_rent: number;
  security_paid: number;
  preferred_room_type: string | null;
  status: string;
  reject_reason: string | null;
  source: string;
  created_at: string | null;
  reviewed_at: string | null;
  resident_id: number | null;
}
interface Invite {
  id: number;
  phone: string;
  full_name: string | null;
  created_at: string | null;
  expires_at: string | null;
  expired: boolean;
}
interface Building {
  id: number;
  name: string;
}
interface Room {
  id: number;
  room_number: string;
  room_type: string;
  default_rent?: number | null;
}
interface Seat {
  id: number;
  seat_label: string;
  status: string;
}

type StatusTab = "all" | "pending" | "approved" | "rejected";

const TABS: { value: StatusTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const PAGE_SIZE = 10;

/** Amenity icons for the approval wizard (AC, Cooler, Geyser). */
const AMENITY_ICON: Record<string, typeof Snowflake> = {
  AC: Snowflake,
  Cooler: Fan,
  Geyser: Flame,
};

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-sm font-medium text-ink">{value}</dd>
    </div>
  );
}

export default function AdminApplicationsPage() {
  const { t } = useLang();
  const toast = useToast();
  const [rows, setRows] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<StatusTab>("pending");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  // Invite modal
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteCreated, setInviteCreated] = useState("");
  const [inviteExpires, setInviteExpires] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSaving, setInviteSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<number | null>(null);

  // Applicant details modal
  const [detail, setDetail] = useState<Application | null>(null);
  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [personLoading, setPersonLoading] = useState(false);

  // Approval wizard (3 steps)
  const [wizard, setWizard] = useState<Application | null>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [buildingId, setBuildingId] = useState("");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [seats, setSeats] = useState<Seat[]>([]);
  const [seatId, setSeatId] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [rent, setRent] = useState("");
  const [security, setSecurity] = useState("");
  const [extraOn, setExtraOn] = useState<Record<string, boolean>>({});
  const [extraAmount, setExtraAmount] = useState<Record<string, string>>({});
  // Hostel default extra amounts from Settings, used to prefill the
  // amount when an extra is ticked.
  const [defaultExtras, setDefaultExtras] = useState<Record<string, number>>({ AC: 0, Cooler: 0, Geyser: 0 });
  useEffect(() => {
    api<{ default_ac_amount: number; default_cooler_amount: number; default_geyser_amount: number }>(
      "/api/v1/admin/settings",
      { auth: true }
    )
      .then((s) =>
        setDefaultExtras({ AC: s.default_ac_amount, Cooler: s.default_cooler_amount, Geyser: s.default_geyser_amount })
      )
      .catch(() => null);
  }, []);
  const [approvedResident, setApprovedResident] = useState<PersonCardData | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSaving, setActionSaving] = useState(false);

  // Reject modal
  const [rejecting, setRejecting] = useState<Application | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await api<Application[]>("/api/v1/admin/applications", { auth: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (wizard !== null)
      api<Page<Building>>("/api/v1/admin/buildings?page=1&page_size=100", { auth: true })
        .then((d) => setBuildings(unwrapPage(d)))
        .catch(() => undefined);
  }, [wizard]);

  useEffect(() => {
    if (!buildingId) return;
    api<Page<Room>>(`/api/v1/admin/buildings/${buildingId}/rooms?page=1&page_size=100`, { auth: true }).then((d) => {
      setRooms(unwrapPage(d));
      setRoomId("");
      setSeats([]);
      setSeatId("");
    });
  }, [buildingId]);

  useEffect(() => {
    if (!roomId) return;
    api<Seat[]>(`/api/v1/admin/rooms/${roomId}/seats`, { auth: true }).then((s) =>
      setSeats(s.filter((x) => x.status === "vacant"))
    );
  }, [roomId]);

  const counts = useMemo(() => {
    const c: Record<StatusTab, number> = { all: rows.length, pending: 0, approved: 0, rejected: 0 };
    for (const r of rows) {
      if (r.status === "pending") c.pending += 1;
      else if (r.status === "approved") c.approved += 1;
      else if (r.status === "rejected") c.rejected += 1;
    }
    return c;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab !== "all" && r.status !== tab) return false;
      if (q && ![r.full_name, r.phone, r.cnic_number].some((v) => v.toLowerCase().includes(q))) return false;
      const applied = (r.created_at ?? "").slice(0, 10);
      if (dateFrom && applied < dateFrom) return false;
      if (dateTo && applied > dateTo) return false;
      return true;
    });
  }, [rows, tab, query, dateFrom, dateTo]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pages);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  function selectTab(next: StatusTab) {
    setTab(next);
    setPage(1);
  }

  const extrasTotal = useMemo(
    () =>
      EXTRA_PRESETS.filter((p) => extraOn[p] && Number(extraAmount[p]) > 0).reduce(
        (s, p) => s + Number(extraAmount[p]),
        0
      ),
    [extraOn, extraAmount]
  );
  const monthlyTotal = (Number(rent) || 0) + extrasTotal;

  async function loadInvites() {
    setInvitesLoading(true);
    try {
      setInvites(await api<Invite[]>("/api/v1/admin/applications/invites", { auth: true }));
    } catch {
      setInvites([]);
    } finally {
      setInvitesLoading(false);
    }
  }

  function openInvite() {
    setInvitePhone("");
    setInviteLink("");
    setInviteCreated("");
    setInviteExpires("");
    setInviteError("");
    setCopied(false);
    setInviteOpen(true);
    loadInvites();
  }

  function closeInvite() {
    setInviteOpen(false);
    setInviteLink("");
    setInvitePhone("");
    setInviteError("");
    setCopied(false);
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    setInviteError("");
    setInviteSaving(true);
    try {
      const data = await api<{ invite_link: string; created_at: string; expires_at: string }>(
        "/api/v1/admin/applications/invite",
        { method: "POST", auth: true, body: { phone: invitePhone.trim() } }
      );
      setInviteLink(data.invite_link);
      setInviteCreated(data.created_at ?? "");
      setInviteExpires(data.expires_at ?? "");
      setInvitePhone("");
      loadInvites();
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setInviteSaving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setInviteError("Could not copy the link. Please copy it by hand.");
    }
  }

  async function regenerateInvite(id: number) {
    setInviteBusy(id);
    try {
      const data = await api<{ invite_link: string; expires_at: string }>(
        `/api/v1/admin/applications/invites/${id}/regenerate`,
        { method: "POST", auth: true }
      );
      setInviteLink(data.invite_link);
      setInviteExpires(data.expires_at ?? "");
      toast.success(t.saved);
      loadInvites();
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setInviteBusy(null);
    }
  }

  async function revokeInvite(id: number) {
    setInviteBusy(id);
    try {
      await api(`/api/v1/admin/applications/invites/${id}`, { method: "DELETE", auth: true });
      toast.success(t.saved);
      loadInvites();
    } catch (err) {
      setInviteError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setInviteBusy(null);
    }
  }

  function openDetail(a: Application) {
    setDetail(a);
    setPerson(null);
    if (a.resident_id) {
      setPersonLoading(true);
      api<PersonCardData>(`/api/v1/admin/residents/${a.resident_id}`, { auth: true })
        .then((d) => setPerson(d))
        .catch(() => undefined)
        .finally(() => setPersonLoading(false));
    }
  }

  function startWizard(a: Application) {
    setDetail(null);
    setActionError("");
    setWizardStep(1);
    setBuildingId("");
    setRooms([]);
    setRoomId("");
    setSeats([]);
    setSeatId("");
    setJoiningDate(a.start_date);
    setRent(String(a.monthly_rent));
    setSecurity(String(a.security_paid));
    setExtraOn({});
    setExtraAmount({});
    setApprovedResident(null);
    setWizard(a);
  }

  function startReject(a: Application) {
    setDetail(null);
    setActionError("");
    setRejectReason("");
    setRejecting(a);
  }

  async function approve() {
    if (!wizard || !seatId) return;
    const extras = EXTRA_PRESETS.filter((p) => extraOn[p] && Number(extraAmount[p]) > 0).map((p) => ({
      name: p,
      monthly_amount: Number(extraAmount[p]),
    }));
    setActionError("");
    setActionSaving(true);
    try {
      const data = await api<{ id: number }>(`/api/v1/admin/applications/${wizard.id}/approve`, {
        method: "POST",
        auth: true,
        body: {
          seat_id: Number(seatId),
          extras,
          monthly_rent: Number(rent) || wizard.monthly_rent,
          security_paid: Number(security) || 0,
          start_date: joiningDate || wizard.start_date,
        },
      });
      const personData = await api<PersonCardData>(`/api/v1/admin/residents/${data.id}`, { auth: true });
      setApprovedResident(personData);
      toast.success(t.saved);
      load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setActionSaving(false);
    }
  }

  async function reject() {
    if (!rejecting) return;
    if (rejectReason.trim().length < 3) {
      setActionError("Please write a short reason for the rejection.");
      return;
    }
    setActionError("");
    setActionSaving(true);
    try {
      await api(`/api/v1/admin/applications/${rejecting.id}/reject`, {
        method: "POST",
        auth: true,
        body: { reason: rejectReason.trim() },
      });
      setRejecting(null);
      setRejectReason("");
      toast.success(t.saved);
      load();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setActionSaving(false);
    }
  }

  const waShareHref = inviteLink
    ? `https://wa.me/?text=${encodeURIComponent(`Your hostel invite link: ${inviteLink}`)}`
    : "";
  const selectedRoom = rooms.find((r) => String(r.id) === roomId);

  return (
    <AdminShell>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-tight text-ink sm:text-[30px]">{t.applications}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Invite residents, review their applications, then approve them with a vacant seat or reject them. Login
            starts only after approval.
          </p>
        </div>
        <Button icon={UserPlus} onClick={openInvite}>
          Invite resident
        </Button>
      </div>

      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard icon={Users} label="Total applications" value={counts.all} onClick={() => selectTab("all")} />
        <MetricCard
          icon={Clock}
          label={t.pending}
          value={counts.pending}
          tone="warning"
          onClick={() => selectTab("pending")}
        />
        <MetricCard
          icon={CheckCircle2}
          label={t.approved}
          value={counts.approved}
          tone="success"
          onClick={() => selectTab("approved")}
        />
        <MetricCard
          icon={XCircle}
          label={t.rejected}
          value={counts.rejected}
          tone="danger"
          onClick={() => selectTab("rejected")}
        />
      </div>

      <Toolbar className="mb-4 flex-wrap gap-2" aria-label="Filter applications">
        <SearchInput
          label="Search name, phone or CNIC"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
        <Input
          label="From date"
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value);
            setPage(1);
          }}
          className="w-auto"
        />
        <Input
          label="To date"
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value);
            setPage(1);
          }}
          className="w-auto"
        />
      </Toolbar>

      <Toolbar className="mb-4" aria-label="Filter applications by status">
        {TABS.map((tb) => (
          <button
            key={tb.value}
            type="button"
            aria-pressed={tab === tb.value}
            onClick={() => selectTab(tb.value)}
            className={`inline-flex h-11 items-center gap-2 rounded-btn border px-4 text-sm font-semibold transition-colors ${
              tab === tb.value
                ? "border-brand bg-active text-brand"
                : "border-line bg-white text-ink hover:bg-page"
            }`}
          >
            {tb.label}
            <span
              className={`rounded-md px-1.5 py-0.5 text-xs font-semibold ${
                tab === tb.value ? "bg-brand text-white" : "bg-page text-muted"
              }`}
            >
              {counts[tb.value]}
            </span>
          </button>
        ))}
      </Toolbar>

      {loading ? (
        <Loading label={t.loading} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No applications yet"
          description="Invite a resident to apply. They fill the form, and you approve them and give them a seat."
          action={
            <Button icon={UserPlus} onClick={openInvite}>
              Create invitation
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No applications match"
          description="Try a different status, search or date filter to see more applications."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setTab("all");
                setQuery("");
                setDateFrom("");
                setDateTo("");
                setPage(1);
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <>
          <DataTable>
            <TableHead>
              <TableRow>
                <TableHeadCell>Applicant</TableHeadCell>
                <TableHeadCell>Phone</TableHeadCell>
                <TableHeadCell>Preferred</TableHeadCell>
                <TableHeadCell>Applied</TableHeadCell>
                <TableHeadCell>Source</TableHeadCell>
                <TableHeadCell>Status</TableHeadCell>
                <TableHeadCell>Actions</TableHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {paged.map((a) => (
                <TableRow key={a.id} className="cursor-pointer hover:bg-page" onClick={() => openDetail(a)}>
                  <TableCell className="font-semibold">{a.full_name}</TableCell>
                  <TableCell>{a.phone}</TableCell>
                  <TableCell>{a.preferred_room_type ?? "—"}</TableCell>
                  <TableCell>{formatDate(a.created_at)}</TableCell>
                  <TableCell>{a.source}</TableCell>
                  <TableCell>
                    <StatusBadge status={a.status} label={t[a.status as keyof typeof t] ?? a.status} />
                  </TableCell>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(a);
                        }}
                        className="inline-flex items-center gap-1 text-sm font-semibold text-brand hover:underline"
                      >
                        <Eye className="h-4 w-4" aria-hidden />
                        View
                      </button>
                      {a.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startWizard(a);
                            }}
                            className="text-sm font-semibold text-brand hover:underline"
                          >
                            {t.approve}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              startReject(a);
                            }}
                            className="text-sm font-semibold text-danger hover:underline"
                          >
                            {t.reject}
                          </button>
                        </>
                      ) : null}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </DataTable>
          {pages > 1 ? (
            <div className="mt-4">
              <Pagination page={safePage} pages={pages} total={filtered.length} onPage={setPage} />
            </div>
          ) : null}
        </>
      )}

      {detail ? (
        <Modal title={detail.full_name} onClose={() => setDetail(null)} size="lg">
          <div className="grid gap-5">
            <dl className="grid gap-4 sm:grid-cols-2">
              <DetailRow label="Full name" value={detail.full_name} />
              <DetailRow label="Father's name" value={detail.father_name} />
              <DetailRow label="Phone" value={detail.phone} />
              <DetailRow label="Guardian phone" value={detail.guardian_phone} />
              <DetailRow label="CNIC" value={detail.cnic_number} />
              <DetailRow label="Preferred accommodation" value={detail.preferred_room_type ?? "—"} />
              <DetailRow label="Monthly rent (stated)" value={`${formatRs(detail.monthly_rent)}/mo`} />
              <DetailRow label="Security (stated)" value={formatRs(detail.security_paid)} />
              <DetailRow label="Joining date (stated)" value={formatDate(detail.start_date)} />
              <DetailRow label="Applied on" value={formatDate(detail.created_at)} />
              <DetailRow label="Source" value={detail.source} />
              <DetailRow
                label="Status"
                value={t[detail.status as keyof typeof t] ?? detail.status}
              />
              {detail.reviewed_at ? (
                <DetailRow label="Reviewed on" value={formatDate(detail.reviewed_at)} />
              ) : null}
              {detail.status === "rejected" && detail.reject_reason ? (
                <DetailRow label="Rejection reason" value={detail.reject_reason} />
              ) : null}
            </dl>
            {personLoading ? <Loading label={t.loading} /> : null}
            {person ? (
              <div>
                <p className="mb-2 text-sm font-semibold text-ink">Resident profile</p>
                <PersonCard person={person} />
              </div>
            ) : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={() => setDetail(null)}>
                Close
              </Button>
              {detail.status === "pending" ? (
                <>
                  <Button variant="destructive" onClick={() => startReject(detail)}>
                    {t.reject}
                  </Button>
                  <Button onClick={() => startWizard(detail)}>{t.approve}</Button>
                </>
              ) : null}
            </div>
          </div>
        </Modal>
      ) : null}

      {wizard ? (
        <Modal
          title={approvedResident ? "Resident created" : `Approve — ${wizard.full_name}`}
          onClose={() => setWizard(null)}
          size="lg"
        >
          {approvedResident ? (
            <div className="grid gap-4">
              <p className="flex items-start gap-2 rounded-card border border-green-200 bg-green-50 px-3 py-2 text-sm font-medium text-green-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                {wizard.full_name} is now a resident. Their first rent cycle has started.
              </p>
              <div className="rounded-card border border-line bg-page px-3 py-2 text-sm text-ink">
                <p className="font-semibold">Resident login</p>
                <p className="mt-1">
                  Phone: <span className="font-semibold">{approvedResident.phone}</span> — password: the one they
                  set when they applied. Share it with them on WhatsApp yourself.
                </p>
              </div>
              <PersonCard person={approvedResident} />
              <div className="flex justify-end">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setWizard(null);
                    setApprovedResident(null);
                  }}
                >
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-4">
              <ol className="flex items-center gap-2 text-xs font-semibold">
                {["Review", "Accommodation", "Rent & security"].map((label, i) => (
                  <li key={label} className="flex items-center gap-2">
                    <span
                      className={`flex h-6 w-6 items-center justify-center rounded-full ${
                        wizardStep === i + 1
                          ? "bg-brand text-white"
                          : wizardStep > i + 1
                            ? "bg-active text-brand"
                            : "bg-page text-muted"
                      }`}
                    >
                      {wizardStep > i + 1 ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
                    </span>
                    <span className={wizardStep === i + 1 ? "text-brand" : "text-muted"}>{label}</span>
                    {i < 2 ? <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden /> : null}
                  </li>
                ))}
              </ol>
              {actionError ? <ErrorBox message={actionError} /> : null}

              {wizardStep === 1 ? (
                <dl className="grid gap-4 sm:grid-cols-2">
                  <DetailRow label="Full name" value={wizard.full_name} />
                  <DetailRow label="Father's name" value={wizard.father_name} />
                  <DetailRow label="Phone" value={wizard.phone} />
                  <DetailRow label="Guardian phone" value={wizard.guardian_phone} />
                  <DetailRow label="CNIC" value={wizard.cnic_number} />
                  <DetailRow label="Preferred accommodation" value={wizard.preferred_room_type ?? "—"} />
                  <DetailRow label="Monthly rent (stated)" value={`${formatRs(wizard.monthly_rent)}/mo`} />
                  <DetailRow label="Security (stated)" value={formatRs(wizard.security_paid)} />
                  <DetailRow label="Joining date (stated)" value={formatDate(wizard.start_date)} />
                  <DetailRow label="Applied on" value={formatDate(wizard.created_at)} />
                </dl>
              ) : null}

              {wizardStep === 2 ? (
                <div className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Select
                      label="Building"
                      value={buildingId}
                      onChange={(e) => setBuildingId(e.target.value)}
                      options={[
                        { value: "", label: "Building" },
                        ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
                      ]}
                    />
                    <Select
                      label="Room"
                      value={roomId}
                      onChange={(e) => setRoomId(e.target.value)}
                      options={[
                        { value: "", label: "Room" },
                        ...rooms.map((r) => ({ value: String(r.id), label: `Room ${r.room_number} (${r.room_type})` })),
                      ]}
                    />
                    <Select
                      label="Vacant seat"
                      value={seatId}
                      onChange={(e) => setSeatId(e.target.value)}
                      options={[
                        { value: "", label: "Vacant seat" },
                        ...seats.map((s) => ({ value: String(s.id), label: s.seat_label })),
                      ]}
                    />
                  </div>
                  {selectedRoom?.default_rent ? (
                    <p className="text-sm text-muted">
                      Room default rent is {formatRs(selectedRoom.default_rent)}/mo.{" "}
                      <button
                        type="button"
                        className="font-semibold text-brand hover:underline"
                        onClick={() => setRent(String(selectedRoom.default_rent))}
                      >
                        Use room default
                      </button>
                    </p>
                  ) : null}
                  <Input
                    label="Joining date"
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="max-w-xs"
                  />
                  <p className="text-xs text-muted">
                    Only vacant seats are listed. The seat is rechecked at approval time, so a seat taken just now
                    will be refused.
                  </p>
                </div>
              ) : null}

              {wizardStep === 3 ? (
                <div className="grid gap-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                      label="Base monthly rent (Rs)"
                      type="number"
                      min={1}
                      required
                      value={rent}
                      onChange={(e) => setRent(e.target.value)}
                    />
                    <Input
                      label="Security deposit (Rs)"
                      type="number"
                      min={0}
                      value={security}
                      onChange={(e) => setSecurity(e.target.value)}
                    />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-ink">
                      Extra charges (optional — apply from the first cycle, never automatic)
                    </p>
                    <div className="flex flex-wrap gap-4">
                      {EXTRA_PRESETS.map((p) => {
                        const Icon = AMENITY_ICON[p] ?? Flame;
                        return (
                          <label key={p} className="flex items-center gap-2 text-sm font-medium text-ink">
                            <input
                              type="checkbox"
                              checked={!!extraOn[p]}
                              onChange={(e) => {
                                const on = e.target.checked;
                                setExtraOn((o) => ({ ...o, [p]: on }));
                                if (on && !extraAmount[p] && defaultExtras[p] > 0) {
                                  setExtraAmount((x) => ({ ...x, [p]: String(defaultExtras[p]) }));
                                }
                              }}
                              className="h-4 w-4 accent-brand"
                            />
                            <Icon className="h-4 w-4 text-brand" aria-hidden />
                            {p}
                            <input
                              className="h-11 w-24 rounded-lg border border-line bg-white px-3 text-[15px] text-ink outline-none placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand-50 disabled:bg-slate-50 disabled:text-muted"
                              type="number"
                              min={1}
                              placeholder="Rs/mo"
                              disabled={!extraOn[p]}
                              value={extraAmount[p] ?? ""}
                              onChange={(e) => setExtraAmount((x) => ({ ...x, [p]: e.target.value }))}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <p className="rounded-card border border-line bg-page px-3 py-2 text-sm font-semibold text-ink">
                    Total monthly rent: {formatRs(monthlyTotal)}/mo
                    {extrasTotal > 0 ? ` (${formatRs(Number(rent) || 0)} base + ${formatRs(extrasTotal)} extras)` : ""}
                  </p>
                </div>
              ) : null}

              <div className="flex justify-between gap-2">
                <Button variant="secondary" onClick={() => setWizard(null)}>
                  Cancel
                </Button>
                <span className="flex gap-2">
                  {wizardStep > 1 ? (
                    <Button variant="secondary" onClick={() => setWizardStep((s) => s - 1)}>
                      <ArrowLeft className="h-4 w-4" aria-hidden /> Back
                    </Button>
                  ) : null}
                  {wizardStep < 3 ? (
                    <Button
                      onClick={() => {
                        setActionError("");
                        if (wizardStep === 2 && !seatId) {
                          setActionError("Please choose a vacant seat first.");
                          return;
                        }
                        setWizardStep((s) => s + 1);
                      }}
                    >
                      Continue <ArrowRight className="h-4 w-4" aria-hidden />
                    </Button>
                  ) : (
                    <Button disabled={!seatId || actionSaving} loading={actionSaving} onClick={approve}>
                      {t.approve}
                    </Button>
                  )}
                </span>
              </div>
            </div>
          )}
        </Modal>
      ) : null}

      {rejecting ? (
        <Modal title={`Reject — ${rejecting.full_name}`} onClose={() => setRejecting(null)}>
          <div className="grid gap-4">
            <p className="text-sm text-muted">
              This application will be marked Rejected. The applicant&apos;s details and your reason are kept, and no
              resident account or seat is created.
            </p>
            {actionError ? <ErrorBox message={actionError} /> : null}
            <Input
              label={t.reason}
              placeholder="Why is this application being rejected?"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setRejecting(null)}>
                Cancel
              </Button>
              <Button variant="destructive" loading={actionSaving} onClick={reject}>
                {t.reject}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}

      {inviteOpen ? (
        <Modal title="Invite a resident" onClose={closeInvite} size="lg">
          <div className="grid gap-4">
            <p className="text-sm text-muted">
              Create an invite link, then send it on WhatsApp yourself. The link works once and expires in 7 days.
              The resident fills the form; you approve and give a seat.
            </p>
            {inviteError ? <ErrorBox message={inviteError} /> : null}
            {inviteLink ? (
              <div className="grid gap-3">
                <p className="flex items-start gap-2 break-all rounded-card border border-line bg-page px-3 py-2 text-sm font-medium text-ink">
                  <Link2 className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
                  {inviteLink}
                </p>
                {inviteCreated || inviteExpires ? (
                  <p className="text-xs text-muted">
                    Created {formatDate(inviteCreated)}
                    {inviteExpires ? ` — expires ${formatDate(inviteExpires)}` : ""}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" icon={copied ? Check : Copy} onClick={copyLink}>
                    {copied ? "Copied" : "Copy link"}
                  </Button>
                  <a
                    href={waShareHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-800"
                  >
                    <MessageCircle className="h-4 w-4" aria-hidden />
                    Share on WhatsApp
                  </a>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setInviteLink("");
                      setInviteCreated("");
                      setInviteExpires("");
                    }}
                  >
                    Create another
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={invite} className="grid gap-4">
                <Input
                  label="Phone number"
                  required
                  pattern="^03\d{9}$"
                  placeholder="0300XXXXXXX"
                  value={invitePhone}
                  onChange={(e) => setInvitePhone(e.target.value)}
                  helperText="Pakistani mobile number, starting with 03."
                />
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" type="button" onClick={closeInvite}>
                    Cancel
                  </Button>
                  <Button type="submit" loading={inviteSaving} icon={Plus}>
                    Create invite link
                  </Button>
                </div>
              </form>
            )}
            <div>
              <p className="mb-2 text-sm font-semibold text-ink">Active invites</p>
              {invitesLoading ? (
                <Loading label={t.loading} />
              ) : invites.length === 0 ? (
                <p className="text-sm text-muted">No unused invite links right now.</p>
              ) : (
                <ul className="grid gap-2">
                  {invites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-page px-3 py-2"
                    >
                      <span className="text-sm font-medium text-ink">
                        {inv.phone}
                        <span className="block text-xs font-normal text-muted">
                          Created {formatDate(inv.created_at)} — expires {formatDate(inv.expires_at)}
                        </span>
                      </span>
                      <span className="flex gap-2">
                        <Button
                          variant="secondary"
                          icon={RefreshCw}
                          disabled={inviteBusy === inv.id}
                          loading={inviteBusy === inv.id}
                          onClick={() => regenerateInvite(inv.id)}
                        >
                          Regenerate
                        </Button>
                        <Button
                          variant="secondary"
                          icon={Trash2}
                          disabled={inviteBusy === inv.id}
                          onClick={() => revokeInvite(inv.id)}
                        >
                          Revoke
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      ) : null}
    </AdminShell>
  );
}
