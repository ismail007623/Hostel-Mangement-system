/* Resident My Profile: my own details, guardian phone (changes at
   once), name / father name / phone / CNIC requests to Qari, my
   request history, security deposit, password change and hostel
   support. Nothing here changes rent, room, security or roles. */

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Check, Eye, EyeOff, FileEdit, MessageCircle, ShieldCheck, X } from "lucide-react";
import { api, ApiError, formatDate, formatRs, logout, waLink } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Input,
  Loading,
  SectionTitle,
  StatusPill,
  useToast,
} from "@/components/ui";

interface Me {
  full_name: string;
  phone: string;
  father_name: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  cnic_number: string | null;
  start_date: string | null;
  monthly_rent: number | null;
  security_paid: number | null;
  status: string;
}

interface EditReq {
  id: number;
  requested_changes?: Record<string, string>;
  requested_fields?: string[];
  status: string;
  reason?: string | null;
  request_reason?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  created_at?: string | null;
}

const FIELD_LABELS: Record<string, string> = {
  full_name: "Name",
  father_name: "Father's name",
  phone: "Phone",
  guardian_name: "Guardian name",
  guardian_phone: "Guardian phone",
  cnic_number: "CNIC",
};

export default function ResidentProfilePage() {
  const { t } = useLang();
  const { success } = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [hostel, setHostel] = useState<{ name: string | null; contact_phone: string | null; whatsapp_number: string | null } | null>(null);
  const [guardianPhone, setGuardianPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [fatherName, setFatherName] = useState("");
  const [phone, setPhone] = useState("");
  const [cnic, setCnic] = useState("");
  const [reason, setReason] = useState("");
  const [requests, setRequests] = useState<EditReq[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");

  useEffect(() => {
    Promise.all([
      api<Me>("/api/v1/resident/me", { auth: true }).catch(() => null),
      api<EditReq[]>("/api/v1/resident/profile/edit-requests", { auth: true }).catch(() => []),
      api<{ name: string | null; contact_phone: string | null; whatsapp_number: string | null }>("/api/v1/public/hostel").catch(() => null),
    ])
      .then(([m, rows, h]) => {
        setMe(m);
        setRequests(rows);
        setHostel(h);
      })
      .finally(() => setLoading(false));
  }, []);

  async function saveGuardian(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api("/api/v1/resident/profile", {
        method: "PUT",
        auth: true,
        body: { guardian_phone: guardianPhone.trim() },
      });
      success("Guardian phone updated.");
      const m = await api<Me>("/api/v1/resident/me", { auth: true }).catch(() => null);
      if (m) setMe(m);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  async function requestChange(e: FormEvent) {
    e.preventDefault();
    setError("");
    const body: Record<string, string> = {};
    if (fullName.trim()) body.full_name = fullName.trim();
    if (fatherName.trim()) body.father_name = fatherName.trim();
    if (phone.trim()) body.phone = phone.trim();
    if (cnic.trim()) body.cnic_number = cnic.trim();
    if (reason.trim()) body.reason = reason.trim();
    if (Object.keys(body).length === 0 || (Object.keys(body).length === 1 && body.reason)) {
      setError("Fill at least one field to change.");
      return;
    }
    setBusy(true);
    try {
      await api("/api/v1/resident/profile/edit-request", { method: "POST", auth: true, body });
      setFullName("");
      setFatherName("");
      setPhone("");
      setCnic("");
      setReason("");
      success("Request sent to Qari Sahib for approval.");
      const rows = await api<EditReq[]>("/api/v1/resident/profile/edit-requests", { auth: true }).catch(() => []);
      setRequests(rows);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  const pwChecks = [
    { label: "At least 8 characters", ok: newPw.length >= 8 },
    { label: "Has a letter", ok: /[A-Za-z]/.test(newPw) },
    { label: "Has a number", ok: /\d/.test(newPw) },
    { label: "Different from the current password", ok: newPw.length > 0 && newPw !== currentPw },
    { label: "New passwords match", ok: newPw.length > 0 && newPw === confirmPw },
  ];
  const pwValid = currentPw.length > 0 && pwChecks.every((c) => c.ok);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwError("");
    if (!pwValid) return;
    setPwBusy(true);
    try {
      await api("/api/v1/auth/change-password", {
        method: "POST",
        auth: true,
        body: { current_password: currentPw, new_password: newPw },
      });
      success("Password changed. Please log in again.");
      logout();
    } catch (err) {
      setPwError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setPwBusy(false);
    }
  }

  const changes = (r: EditReq) =>
    Object.entries(r.requested_changes ?? {})
      .map(([field, value]) => `${FIELD_LABELS[field] ?? field} → ${value}`)
      .filter(Boolean);

  const statusLabel = me?.status === "on_notice" ? "On Notice" : me?.status === "checked_out" ? "Checked Out" : "Active";
  const contactPhone = hostel?.whatsapp_number ?? hostel?.contact_phone;

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.myProfile} sub="Your details, requests, deposit and password." />
      {error ? <ErrorBox message={error} /> : null}
      {loading ? (
        <Loading label={t.loading} />
      ) : (
        <div className="grid gap-4">
          <Card className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{me?.full_name ?? "—"}</h2>
              {me ? <span className="ms-auto"><StatusPill status={me.status} label={statusLabel} /></span> : null}
            </div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-2">
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Father&apos;s name</dt>
                <dd className="font-semibold text-ink">{me?.father_name ?? "—"}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Phone (login)</dt>
                <dd className="font-semibold text-ink">{me?.phone ?? "—"}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">CNIC</dt>
                <dd className="font-semibold text-ink">{me?.cnic_number ?? "—"}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Guardian</dt>
                <dd className="font-semibold text-ink">
                  {me?.guardian_name ?? "—"}
                  {me?.guardian_phone ? <span className="block text-sm font-normal text-muted">{me.guardian_phone}</span> : null}
                </dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Joining date</dt>
                <dd className="font-semibold text-ink">{formatDate(me?.start_date)}</dd>
              </div>
              <div className="rounded-card bg-page px-3 py-2">
                <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Monthly rent</dt>
                <dd className="font-semibold text-ink">{me?.monthly_rent != null ? formatRs(me.monthly_rent) : "—"}</dd>
              </div>
            </dl>
            <p className="mt-3 text-sm text-muted">
              Rent, room, security deposit and your account role can never be changed from here.
            </p>
          </Card>

          <Card className="max-w-2xl">
            <h2 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <ShieldCheck className="h-5 w-5 text-brand" aria-hidden />
              Security deposit
            </h2>
            <p className="mt-2 text-sm text-muted">
              Deposit received: <strong className="text-ink">{formatRs(me?.security_paid ?? 0)}</strong> · Deductions:
              Rs 0 (none recorded) · Refundable balance:{" "}
              <strong className="text-ink">{formatRs(me?.security_paid ?? 0)}</strong>. Kept separate from rent;
              any refund is settled by Qari Sahib at checkout.
            </p>
          </Card>

          <Card className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink">Guardian phone — changes at once</h2>
            <form onSubmit={saveGuardian} className="mt-3 flex flex-wrap items-end gap-2">
              <span className="w-full max-w-xs">
                <Input
                  label="Guardian phone"
                  required
                  pattern="^03\d{9}$"
                  placeholder="0300XXXXXXX"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                />
              </span>
              <Button type="submit" loading={busy}>
                {t.save}
              </Button>
            </form>
          </Card>

          <Card className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink">Name, father name, phone, or CNIC — needs Qari&apos;s approval</h2>
            <p className="mt-1 text-sm text-muted">
              Your phone is your login, so Qari must approve the change first. Nothing changes until he approves it.
            </p>
            <form onSubmit={requestChange} className="mt-3 grid gap-3 sm:grid-cols-2">
              <Input label={t.fullName} minLength={3} value={fullName} onChange={(e) => setFullName(e.target.value)} />
              <Input label="Father's name" minLength={3} value={fatherName} onChange={(e) => setFatherName(e.target.value)} />
              <Input label={t.phone} pattern="^03\d{9}$" placeholder="0300XXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
              <Input label={t.cnic} pattern="^\d{5}-\d{7}-\d$" placeholder="35202-XXXXXXX-X" value={cnic} onChange={(e) => setCnic(e.target.value)} />
              <span className="sm:col-span-2">
                <Input
                  label="Why are you asking? (optional)"
                  maxLength={500}
                  placeholder="e.g. My CNIC was typed wrong at admission"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </span>
              <div className="sm:col-span-2">
                <Button type="submit" loading={busy}>
                  Send request to Qari
                </Button>
              </div>
            </form>
          </Card>

          <Card className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink">My requests</h2>
            {requests.length === 0 ? (
              <EmptyState icon={FileEdit} title="No edit requests yet." />
            ) : (
              <ul className="mt-3 grid gap-2">
                {requests.map((r) => (
                  <li key={r.id} className="rounded-card bg-page px-3 py-2.5">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink">{changes(r).join(" · ") || `Request #${r.id}`}</span>
                      <span className="ms-auto">
                        <StatusPill status={r.status} />
                      </span>
                    </span>
                    <span className="mt-1 block text-xs text-muted">
                      Sent {formatDate(r.created_at)}
                      {r.reviewed_at ? ` · Reviewed ${formatDate(r.reviewed_at)}${r.reviewed_by_name ? ` by ${r.reviewed_by_name}` : ""}` : ""}
                    </span>
                    {r.status === "rejected" && r.reason ? (
                      <span className="mt-1 block text-sm font-medium text-danger">Qari&apos;s reason: {r.reason}</span>
                    ) : null}
                    {r.status === "rejected" ? (
                      <span className="mt-1 block text-xs text-muted">You can send a corrected request using the form above.</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink">Change password</h2>
            <p className="mt-1 text-sm text-muted">
              You will be signed out on this device after changing it, and must log in again everywhere else.
            </p>
            <form onSubmit={changePassword} className="mt-3 grid gap-3">
              <div className="relative">
                <Input
                  label="Current password"
                  required
                  type={showCurrent ? "text" : "password"}
                  value={currentPw}
                  onChange={(e) => setCurrentPw(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showCurrent ? "Hide password" : "Show password"}
                  onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-2 top-8 inline-flex h-8 w-8 items-center justify-center rounded-btn text-muted hover:bg-page"
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <Input
                  label="New password"
                  required
                  type={showNew ? "text" : "password"}
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showNew ? "Hide password" : "Show password"}
                  onClick={() => setShowNew(!showNew)}
                  className="absolute right-2 top-8 inline-flex h-8 w-8 items-center justify-center rounded-btn text-muted hover:bg-page"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="relative">
                <Input
                  label="Confirm new password"
                  required
                  type={showConfirm ? "text" : "password"}
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  onClick={() => setShowConfirm(!showConfirm)}
                  className="absolute right-2 top-8 inline-flex h-8 w-8 items-center justify-center rounded-btn text-muted hover:bg-page"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <ul className="grid gap-1">
                {pwChecks.map((c) => (
                  <li key={c.label} className="flex items-center gap-2 text-sm">
                    {c.ok ? (
                      <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden />
                    ) : (
                      <X className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                    )}
                    <span className={c.ok ? "text-ink" : "text-muted"}>{c.label}</span>
                  </li>
                ))}
              </ul>
              {pwError ? <ErrorBox message={pwError} /> : null}
              <div>
                <Button type="submit" loading={pwBusy} disabled={!pwValid}>
                  Change password
                </Button>
              </div>
            </form>
          </Card>

          <Card className="max-w-2xl">
            <h2 className="text-lg font-semibold text-ink">Support</h2>
            <p className="mt-2 text-sm text-muted">
              {hostel?.name ?? "Taqwa Boys Hostel"}
              {hostel?.contact_phone ? ` · ${hostel.contact_phone}` : ""}
            </p>
            {contactPhone && me ? (
              <a
                href={waLink(contactPhone, `Assalam-o-Alaikum, I am ${me.full_name} (${me.phone}). I need help with the hostel.`)}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex h-11 items-center justify-center gap-2 rounded-btn bg-brand px-5 text-sm font-semibold text-white hover:bg-brand-800"
              >
                <MessageCircle className="h-4 w-4" aria-hidden />
                Contact admin on WhatsApp
              </a>
            ) : null}
          </Card>
        </div>
      )}
    </ResidentShell>
  );
}
