/* Resident edit profile.
   Guardian phone changes directly. Name, father name, phone or
   CNIC changes go as a request to Qari — nothing changes until he
   approves it, because the phone is the login and must stay unique. */

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { FileEdit } from "lucide-react";
import { api, ApiError, formatDate } from "@/lib/api";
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

  useEffect(() => {
    api<EditReq[]>("/api/v1/resident/profile/edit-requests", { auth: true })
      .then(setRequests)
      .catch(() => setRequests([]))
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

  const changes = (r: EditReq) =>
    Object.entries(r.requested_changes ?? {})
      .map(([field, value]) => `${FIELD_LABELS[field] ?? field} → ${value}`)
      .filter(Boolean);

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.editProfile} sub="Guardian phone changes at once; name, father name, phone or CNIC needs Qari's approval." />
      {error ? <ErrorBox message={error} /> : null}
      <div className="grid gap-4">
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
            <Input
              label={t.fullName}
              minLength={3}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <Input
              label="Father's name"
              minLength={3}
              value={fatherName}
              onChange={(e) => setFatherName(e.target.value)}
            />
            <Input
              label={t.phone}
              pattern="^03\d{9}$"
              placeholder="0300XXXXXXX"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
            <Input
              label={t.cnic}
              pattern="^\d{5}-\d{7}-\d$"
              placeholder="35202-XXXXXXX-X"
              value={cnic}
              onChange={(e) => setCnic(e.target.value)}
            />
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
          {loading ? (
            <Loading label={t.loading} />
          ) : requests.length === 0 ? (
            <EmptyState icon={FileEdit} title="No edit requests yet." />
          ) : (
            <ul className="mt-3 grid gap-2">
              {requests.map((r) => (
                <li
                  key={r.id}
                  className="rounded-card bg-page px-3 py-2.5"
                >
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
                    <span className="mt-1 block text-sm font-medium text-danger">
                      Qari&apos;s reason: {r.reason}
                    </span>
                  ) : null}
                  {r.status === "rejected" ? (
                    <span className="mt-1 block text-xs text-muted">
                      You can send a corrected request using the form above.
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </ResidentShell>
  );
}
