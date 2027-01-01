/* Admin applications & admissions: invite link, list/filter applications,
   review details, approve with a 3-step wizard or reject with a reason.
   Approving creates the resident login — before that, login is not possible.
   List endpoint returns an unpaginated array; tabs, search, dates and
   pagination are client-side. */

"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { api, ApiError, unwrapPage, type Page } from "@/lib/api";
import { EXTRA_PRESETS } from "@/components/ExtraCharges";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import type { PersonCardData } from "@/components/PersonCard";
import { ErrorBox, useToast } from "@/components/ui";
import { ApplicationsHeader } from "@/components/admin/applications/ApplicationsHeader";
import { ApplicationsStats } from "@/components/admin/applications/ApplicationsStats";
import { ApplicationsToolbar } from "@/components/admin/applications/ApplicationsToolbar";
import { ApplicationsTable } from "@/components/admin/applications/ApplicationsTable";
import { InviteResidentModal, validateInvitePhone } from "@/components/admin/applications/InviteResidentModal";
import { ApplicationDetailsModal } from "@/components/admin/applications/ApplicationDetailsModal";
import { ApproveApplicationWizard } from "@/components/admin/applications/ApproveApplicationWizard";
import { RejectApplicationModal } from "@/components/admin/applications/RejectApplicationModal";
import {
  PAGE_SIZE,
  type Application,
  type Building,
  type Invite,
  type Room,
  type Seat,
  type StatusTab,
} from "@/components/admin/applications/types";

export default function AdminApplicationsPage() {
  const { t } = useLang();
  const toast = useToast();
  const [rows, setRows] = useState<Application[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Default "all": a default pending tab counted as an active
  // filter and showed a badge "1" with no filter applied.
  const [tab, setTab] = useState<StatusTab>("all");
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitePhone, setInvitePhone] = useState("");
  const [invitePhoneError, setInvitePhoneError] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteCreated, setInviteCreated] = useState("");
  const [inviteExpires, setInviteExpires] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [inviteSaving, setInviteSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);
  const [inviteBusy, setInviteBusy] = useState<number | null>(null);

  const [detail, setDetail] = useState<Application | null>(null);
  const [person, setPerson] = useState<PersonCardData | null>(null);
  const [personLoading, setPersonLoading] = useState(false);

  const [wizard, setWizard] = useState<Application | null>(null);
  const [wizardStep, setWizardStep] = useState(1);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomId, setRoomId] = useState("");
  const [seats, setSeats] = useState<Seat[]>([]);
  const [seatId, setSeatId] = useState("");
  const [joiningDate, setJoiningDate] = useState("");
  const [rent, setRent] = useState("");
  const [security, setSecurity] = useState("");
  const [extraOn, setExtraOn] = useState<Record<string, boolean>>({});
  const [extraAmount, setExtraAmount] = useState<Record<string, string>>({});
  const [defaultExtras, setDefaultExtras] = useState<Record<string, number>>({ AC: 0, Cooler: 0, Geyser: 0 });
  const [approvedResident, setApprovedResident] = useState<PersonCardData | null>(null);
  const [actionError, setActionError] = useState("");
  const [actionSaving, setActionSaving] = useState(false);

  const [rejecting, setRejecting] = useState<Application | null>(null);
  const [rejectReason, setRejectReason] = useState("");

  useEffect(() => {
    api<{ default_ac_amount: number; default_cooler_amount: number; default_geyser_amount: number }>(
      "/api/v1/admin/settings",
      { auth: true },
    )
      .then((s) =>
        setDefaultExtras({
          AC: s.default_ac_amount,
          Cooler: s.default_cooler_amount,
          Geyser: s.default_geyser_amount,
        }),
      )
      .catch(() => null);
  }, []);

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

  // Rooms for the approve wizard: every room in the hostel, no
  // building picker (buildings are not shown in the UI anymore).
  useEffect(() => {
    if (wizard === null) return;
    api<Page<Building>>("/api/v1/admin/buildings?page=1&page_size=100", { auth: true })
      .then(async (d) => {
        const lists = await Promise.all(
          unwrapPage(d).map((bd) =>
            api<Page<Room>>(`/api/v1/admin/buildings/${bd.id}/rooms?page=1&page_size=100`, { auth: true })
              .then((r) => unwrapPage(r))
              .catch(() => [] as Room[]),
          ),
        );
        setRooms(lists.flat());
      })
      .catch(() => undefined);
  }, [wizard]);

  useEffect(() => {
    if (!roomId) return;
    api<Seat[]>(`/api/v1/admin/rooms/${roomId}/seats`, { auth: true }).then((s) => {
      setSeats(s);
      setSeatId("");
    });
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

  const filtersActive = Boolean(query.trim() || dateFrom || dateTo || tab !== "all");

  function selectTab(next: StatusTab) {
    setTab(next);
    setPage(1);
  }

  function clearFilters() {
    setTab("all");
    setQuery("");
    setDateFrom("");
    setDateTo("");
    setPage(1);
  }

  const extrasTotal = useMemo(
    () =>
      EXTRA_PRESETS.filter((p) => extraOn[p] && Number(extraAmount[p]) > 0).reduce(
        (s, p) => s + Number(extraAmount[p]),
        0,
      ),
    [extraOn, extraAmount],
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
    setInvitePhoneError("");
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
    setInviteCreated("");
    setInviteExpires("");
    setInvitePhone("");
    setInvitePhoneError("");
    setInviteError("");
    setCopied(false);
  }

  async function invite(e: FormEvent) {
    e.preventDefault();
    const phoneErr = validateInvitePhone(invitePhone);
    setInvitePhoneError(phoneErr);
    if (phoneErr) return;
    setInviteError("");
    setInviteSaving(true);
    try {
      const data = await api<{ invite_link: string; created_at: string; expires_at: string }>(
        "/api/v1/admin/applications/invite",
        { method: "POST", auth: true, body: { phone: invitePhone.trim() } },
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
      const full = inviteLink.startsWith("http")
        ? inviteLink
        : `${window.location.origin}${inviteLink}`;
      await navigator.clipboard.writeText(full);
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
        { method: "POST", auth: true },
      );
      setInviteLink(data.invite_link);
      setInviteCreated(new Date().toISOString());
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
    setRooms([]);
    setRoomId("");
    setSeats([]);
    setSeatId("");
    setJoiningDate(a.start_date);
    // Rent/security are set by the admin here; the applicant no
    // longer states them (stored 0), so start blank unless an old
    // application still carries stated values.
    setRent(a.monthly_rent > 0 ? String(a.monthly_rent) : "");
    setSecurity(a.security_paid > 0 ? String(a.security_paid) : "");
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
    if (!(Number(rent) > 0)) {
      setActionError("Enter the monthly rent for this resident first.");
      return;
    }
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
          monthly_rent: Number(rent),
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

  function statusLabel(status: string) {
    return t[status as keyof typeof t] ?? status;
  }

  return (
    <AdminShell>
      <ApplicationsHeader title={t.applications} onInvite={openInvite} />

      {error ? (
        <div className="mb-4">
          <ErrorBox message={error} />
        </div>
      ) : null}

      <ApplicationsStats counts={counts} onSelect={selectTab} />

      <ApplicationsToolbar
        query={query}
        onQuery={(v) => {
          setQuery(v);
          setPage(1);
        }}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDateFrom={(v) => {
          setDateFrom(v);
          setPage(1);
        }}
        onDateTo={(v) => {
          setDateTo(v);
          setPage(1);
        }}
        filtersActive={filtersActive}
        onClear={clearFilters}
        tab={tab}
        counts={counts}
        onTab={selectTab}
      />

      <ApplicationsTable
        loading={loading}
        hasAnyRows={rows.length > 0}
        rows={paged}
        filtersActive={filtersActive}
        page={safePage}
        pages={pages}
        total={filtered.length}
        onPage={setPage}
        statusLabel={statusLabel}
        onView={openDetail}
        onApprove={startWizard}
        onReject={startReject}
        onClearFilters={clearFilters}
        onInvite={openInvite}
      />

      {detail ? (
        <ApplicationDetailsModal
          application={detail}
          person={person}
          personLoading={personLoading}
          statusLabel={statusLabel}
          onClose={() => setDetail(null)}
          onApprove={() => startWizard(detail)}
          onReject={() => startReject(detail)}
        />
      ) : null}

      {wizard ? (
        <ApproveApplicationWizard
          application={wizard}
          step={wizardStep}
          rooms={rooms}
          roomId={roomId}
          seats={seats}
          seatId={seatId}
          joiningDate={joiningDate}
          rent={rent}
          security={security}
          extraOn={extraOn}
          extraAmount={extraAmount}
          defaultExtras={defaultExtras}
          monthlyTotal={monthlyTotal}
          extrasTotal={extrasTotal}
          actionError={actionError}
          actionSaving={actionSaving}
          approvedResident={approvedResident}
          onClose={() => {
            setWizard(null);
            setApprovedResident(null);
            setActionError("");
          }}
          onStep={(s) => {
            setActionError("");
            if (s > wizardStep && wizardStep === 2 && !seatId) {
              setActionError("Please choose an available seat first.");
              return;
            }
            setWizardStep(s);
          }}
          onRoom={(id) => {
            setRoomId(id);
            setSeats([]);
            setSeatId("");
            const picked = rooms.find((r) => String(r.id) === id);
            if (picked?.default_rent) setRent(String(picked.default_rent));
          }}
          onSeat={setSeatId}
          onJoiningDate={setJoiningDate}
          onRent={setRent}
          onSecurity={setSecurity}
          onExtraToggle={(name, on) => setExtraOn((o) => ({ ...o, [name]: on }))}
          onExtraAmount={(name, amount) => setExtraAmount((x) => ({ ...x, [name]: amount }))}
          onUseRoomDefault={() => {
            const picked = rooms.find((r) => String(r.id) === roomId);
            if (picked?.default_rent) setRent(String(picked.default_rent));
          }}
          onApprove={approve}
        />
      ) : null}

      {rejecting ? (
        <RejectApplicationModal
          application={rejecting}
          reason={rejectReason}
          onReason={(v) => {
            setRejectReason(v);
            if (actionError) setActionError("");
          }}
          error={actionError}
          saving={actionSaving}
          onClose={() => {
            setRejecting(null);
            setRejectReason("");
            setActionError("");
          }}
          onConfirm={reject}
        />
      ) : null}

      {inviteOpen ? (
        <InviteResidentModal
          phone={invitePhone}
          onPhone={(v) => {
            setInvitePhone(v);
            if (invitePhoneError) setInvitePhoneError("");
          }}
          phoneError={invitePhoneError}
          link={inviteLink}
          createdAt={inviteCreated}
          expiresAt={inviteExpires}
          error={inviteError}
          saving={inviteSaving}
          copied={copied}
          invites={invites}
          invitesLoading={invitesLoading}
          inviteBusy={inviteBusy}
          onClose={closeInvite}
          onSubmit={invite}
          onCopy={copyLink}
          onCreateAnother={() => {
            setInviteLink("");
            setInviteCreated("");
            setInviteExpires("");
          }}
          onRegenerate={regenerateInvite}
          onRevoke={revokeInvite}
        />
      ) : null}
    </AdminShell>
  );
}
