"use client";

/* Hostel Munshi subscription billing: plan status, trial days left,
   JazzCash/Easypaisa payment instructions + screenshot upload.
   Hostels without a subscription (founding) see a simple note. */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, ApiError, formatDate, formatRs } from "@/lib/api";
import { AdminShell } from "@/components/AdminShell";
import { Card, ErrorBox, Loading } from "@/components/ui";

interface BillingData {
  subscription: {
    hasSubscription: boolean;
    plan: string | null;
    status: string | null;
    locked: boolean;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    daysLeft: number | null;
    seatLimit: number | null;
    plans: Record<string, { price: number; seatLimit: number | null }>;
    instructions: { jazzcash: string; easypaisa: string; accountTitle: string };
  };
  payments: Array<{
    id: number; amount: number; method: string; transaction_ref: string | null;
    status: string; remarks: string | null; created_at: string;
  }>;
}

const PLAN_LABEL: Record<string, string> = { starter: "Starter", growth: "Growth", pro: "Pro" };

export default function BillingPage() {
  // Coming Soon for now (Ismail, 31 Dec 2026): the billing page is
  // built but must not be usable yet, even by direct URL.
  return (
    <AdminShell>
      <Card className="mx-auto mt-10 max-w-md text-center">
        <h1 className="text-lg font-semibold text-ink">Billing</h1>
        <p className="mt-2 inline-block rounded-full bg-active px-2 py-0.5 text-xs font-semibold text-brand">
          Coming Soon
        </p>
        <p className="mt-3 text-sm text-muted">
          Subscription billing is not open yet. Your hostel keeps running as it is.
        </p>
      </Card>
    </AdminShell>
  );
}

function BillingPageBuilt() {
  const [data, setData] = useState<BillingData | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState("growth");
  const [method, setMethod] = useState("jazzcash");
  const [txnRef, setTxnRef] = useState("");
  const [file, setFile] = useState<File | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<BillingData>("/api/v1/admin/billing", { auth: true });
      setData(d);
      if (d.subscription.plan) setPlan(d.subscription.plan);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load billing");
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice("");
    if (!file) { setError("Please attach the payment screenshot"); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("plan", plan);
      form.set("method", method);
      if (txnRef.trim()) form.set("transaction_ref", txnRef.trim());
      form.set("screenshot", file);
      await api("/api/v1/admin/billing", { method: "POST", auth: true, formData: form });
      setNotice("Payment submitted. Your plan will activate after verification.");
      setFile(null); setTxnRef("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to submit payment");
    } finally { setBusy(false); }
  }

  if (!data && !error) {
    return <AdminShell><Loading label="Loading billing…" /></AdminShell>;
  }
  const sub = data?.subscription;

  return (
    <AdminShell>
      <div className="mx-auto grid max-w-3xl gap-5">
        {error && <ErrorBox message={error} />}
        {notice && (
          <div className="rounded-xl border border-[#BFE6D2] bg-[#E8F5EE] px-4 py-3 text-sm font-medium text-[#0B5C3F]">{notice}</div>
        )}
        {sub && !sub.hasSubscription && (
          <Card>
            <h2 className="text-lg font-semibold">Founding hostel</h2>
            <p className="mt-1 text-sm text-muted">
              This hostel has no subscription and is never locked. Nothing to pay here.
            </p>
          </Card>
        )}
        {sub?.hasSubscription && (
          <>
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {PLAN_LABEL[sub.plan ?? ""] ?? sub.plan} plan
                  </h2>
                  <p className="mt-1 text-sm text-muted">
                    {sub.status === "trial" && `Free trial — ${sub.daysLeft} day(s) left (ends ${formatDate(sub.trialEndsAt)})`}
                    {sub.status === "active" && `Active — ${sub.daysLeft} day(s) left (until ${formatDate(sub.currentPeriodEnd)})`}
                    {sub.status === "expired" && "Expired — the app is read-only until you pay below."}
                  </p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${sub.locked ? "bg-red-50 text-red-700" : "bg-[#E8F5EE] text-[#087F5B]"}`}>
                  {(sub.status ?? "").toUpperCase()}
                </span>
              </div>
            </Card>

            <Card>
              <h2 className="text-lg font-semibold">Pay via JazzCash / Easypaisa</h2>
              <ol className="mt-3 grid gap-1.5 text-sm leading-relaxed text-muted">
                <li>1. Send the plan amount to one of these numbers:</li>
                <li className="pl-4">JazzCash: <b className="text-ink">{sub.instructions.jazzcash}</b> ({sub.instructions.accountTitle})</li>
                <li className="pl-4">Easypaisa: <b className="text-ink">{sub.instructions.easypaisa}</b> ({sub.instructions.accountTitle})</li>
                <li>2. Upload the payment screenshot below. Plan activates after verification.</li>
              </ol>
              <form onSubmit={submit} className="mt-5 grid gap-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  {Object.entries(sub.plans).map(([key, p]) => (
                    <button key={key} type="button" onClick={() => setPlan(key)}
                      className={`rounded-xl border px-4 py-3 text-left transition ${plan === key ? "border-[#087F5B] bg-[#E8F5EE]" : "border-[#DCE7E2] bg-white"}`}>
                      <span className="block text-sm font-bold">{PLAN_LABEL[key]}</span>
                      <span className="block text-sm">{formatRs(p.price)}/month</span>
                      <span className="block text-xs text-muted">{p.seatLimit ? `Up to ${p.seatLimit} seats` : "Unlimited seats"}</span>
                    </button>
                  ))}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <select value={method} onChange={(e) => setMethod(e.target.value)}
                    className="w-full rounded-xl border border-[#CFE3D6] px-4 py-3 text-[15px]">
                    <option value="jazzcash">JazzCash</option>
                    <option value="easypaisa">Easypaisa</option>
                    <option value="bank">Bank transfer</option>
                  </select>
                  <input value={txnRef} onChange={(e) => setTxnRef(e.target.value)}
                    placeholder="Transaction ID (optional)"
                    className="w-full rounded-xl border border-[#CFE3D6] px-4 py-3 text-[15px]" />
                </div>
                <input type="file" accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="w-full rounded-xl border border-dashed border-[#CFE3D6] px-4 py-3 text-sm" />
                <button type="submit" disabled={busy}
                  className="inline-flex items-center justify-center rounded-[14px] bg-gradient-to-br from-[#0E9F6E] to-[#076B45] px-6 py-3.5 text-[15px] font-semibold text-white disabled:opacity-60">
                  {busy ? "Submitting…" : `Submit payment — ${formatRs(sub.plans[plan]?.price)}`}
                </button>
              </form>
            </Card>

            {data && data.payments.length > 0 && (
              <Card>
                <h2 className="text-lg font-semibold">Payment history</h2>
                <div className="mt-3 grid gap-2">
                  {data.payments.map((p) => (
                    <div key={p.id} className="flex items-center justify-between border-b border-[#EFF6F1] py-2 text-sm last:border-none">
                      <span>{formatDate(p.created_at)} · {p.method} · {formatRs(p.amount)}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        p.status === "approved" ? "bg-[#E8F5EE] text-[#087F5B]"
                        : p.status === "rejected" ? "bg-red-50 text-red-700"
                        : "bg-amber-50 text-amber-700"}`}>
                        {p.status.toUpperCase()}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </AdminShell>
  );
}
