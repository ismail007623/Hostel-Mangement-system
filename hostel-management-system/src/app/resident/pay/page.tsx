/* Resident pay rent: pick an open cycle, enter the amount and the
   payment details, review the summary, then send the screenshot
   for approval. Submitting never marks rent as paid — the cycle
   changes only when Qari approves the payment. Upload progress is
   shown while the screenshot sends. */

"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, ImageIcon } from "lucide-react";
import { api, ApiError, formatDate, formatRs, loadSession } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { ResidentShell } from "@/components/ResidentShell";
import {
  Button,
  Card,
  ErrorBox,
  Field,
  Input,
  Loading,
  SectionTitle,
  Select,
  inputCls,
  useToast,
} from "@/components/ui";

interface Cycle {
  id: number;
  start_date: string;
  due_date: string;
  total_amount: number;
  adjusted_total: number;
  paid_amount: number;
  remaining: number;
  status: string;
  display_status: string;
}

interface PaymentMethodInfo {
  method: string;
  account_title: string | null;
  provider_name: string | null;
  account_number: string | null;
  wallet_number: string | null;
  instructions: string | null;
  is_active: boolean;
}

const METHODS = ["JazzCash", "Easypaisa", "Bank", "Cash", "Other"];
const DIGITAL_METHODS = ["JazzCash", "Easypaisa", "Bank"];
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function ResidentPayPage() {
  const { t } = useLang();
  const { success } = useToast();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [methods, setMethods] = useState<PaymentMethodInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [cycleId, setCycleId] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("JazzCash");
  const [methodDetail, setMethodDetail] = useState("");
  const [txnRef, setTxnRef] = useState("");
  const [paymentDate, setPaymentDate] = useState(todayIso());
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ cycles: Cycle[] }>("/api/v1/resident/rent/ledger", { auth: true })
      .then((d) => {
        const open = (d.cycles ?? []).filter((c) => c.remaining > 0);
        setCycles(open);
        if (open.length > 0) {
          setCycleId(String(open[0].id));
          setAmount(String(open[0].remaining));
        }
      })
      .catch(() => setCycles([]))
      .finally(() => setLoading(false));
    api<PaymentMethodInfo[]>("/api/v1/resident/payments/payment-methods", { auth: true })
      .then(setMethods)
      .catch(() => null);
  }, []);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const cycle = useMemo(() => cycles.find((c) => String(c.id) === cycleId) ?? null, [cycles, cycleId]);
  const selectedMethod = methods.find((m) => m.method === method) ?? null;
  const amountNum = Number(amount);

  function pickCycle(id: string) {
    setCycleId(id);
    const c = cycles.find((x) => String(x.id) === id);
    if (c) setAmount(String(c.remaining));
  }

  function onFileChosen(f: File | null) {
    setError("");
    if (!f) {
      setFile(null);
      setPreview(null);
      return;
    }
    if (!["image/png", "image/jpeg"].includes(f.type)) {
      setError("Only PNG or JPG screenshots are accepted.");
      return;
    }
    if (f.size > MAX_FILE_BYTES) {
      setError("The screenshot must be 5MB or smaller.");
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  function validate(): string | null {
    if (!cycle) return "Choose a rent cycle to pay.";
    if (!amountNum || amountNum <= 0) return "Enter an amount more than zero.";
    if (amountNum > cycle.remaining) return `The amount cannot be more than ${formatRs(cycle.remaining)} for this cycle.`;
    if (method === "Other" && !methodDetail.trim()) return "A description is required when the method is Other.";
    if (DIGITAL_METHODS.includes(method) && !txnRef.trim()) return `A transaction reference is required for ${method}.`;
    if (!paymentDate) return "Choose the payment date.";
    if (paymentDate > todayIso()) return "The payment date cannot be in the future.";
    if (!file) return "Attach the payment screenshot.";
    return null;
  }

  function toReview(e: FormEvent) {
    e.preventDefault();
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setError("");
    setReviewing(true);
  }

  function upload(): Promise<void> {
    return new Promise((resolve, reject) => {
      const session = loadSession();
      if (!session) {
        reject(new Error("Your session ended. Please log in again."));
        return;
      }
      const form = new FormData();
      form.append("rent_cycle_id", String(cycle!.id));
      form.append("amount", String(amountNum));
      form.append("method", method);
      form.append("screenshot", file!);
      form.append("payment_date", paymentDate);
      if (txnRef.trim()) form.append("transaction_ref", txnRef.trim());
      if (methodDetail.trim()) form.append("method_detail", methodDetail.trim());
      if (remarks.trim()) form.append("remarks", remarks.trim());
      const xhr = new XMLHttpRequest();
      xhr.open("POST", "/api/v1/resident/payments");
      xhr.setRequestHeader("Authorization", `Bearer ${session.accessToken}`);
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) setProgress(Math.round((ev.loaded / ev.total) * 100));
      };
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText) as { succeed?: boolean; message?: string };
          if (xhr.status >= 200 && xhr.status < 300 && body.succeed) resolve();
          else reject(new Error(body.message || t.tryAgain));
        } catch {
          reject(new Error(t.tryAgain));
        }
      };
      xhr.onerror = () => reject(new Error("No connection to the server. Please check your internet and try again."));
      xhr.send(form);
    });
  }

  async function confirm() {
    setError("");
    setUploading(true);
    setProgress(0);
    try {
      await upload();
      setDone(true);
      success("Payment sent for approval.");
    } catch (err) {
      setError(err instanceof Error ? err.message : t.tryAgain);
    } finally {
      setUploading(false);
    }
  }

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.payRent} sub="Send a payment screenshot — Qari approves it before your rent is marked paid." />
      {loading ? (
        <Loading label={t.loading} />
      ) : cycles.length === 0 && !done ? (
        <Card>
          <p className="text-muted">No open rent cycle. Please ask Qari Sahib.</p>
        </Card>
      ) : done ? (
        <Card className="border-line bg-active">
          <p className="flex items-start gap-2 font-semibold text-brand">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            Payment sent for approval. Qari Sahib will check the screenshot and approve it.
          </p>
          <p className="mt-2 text-sm text-muted">
            Status: Pending Verification. Your balance stays the same until it is approved — you can follow it in
            Payments &amp; history.
          </p>
        </Card>
      ) : reviewing && cycle ? (
        <div className="grid max-w-lg gap-4">
          <Card>
            <h2 className="text-lg font-semibold text-ink">Check before sending</h2>
            <dl className="mt-3 grid gap-2">
              <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                <dt className="text-muted">Rent cycle</dt>
                <dd className="font-semibold text-ink">
                  {formatDate(cycle.start_date)} → {formatDate(cycle.due_date)}
                </dd>
              </div>
              <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                <dt className="text-muted">Amount</dt>
                <dd className="font-semibold text-ink">{formatRs(amountNum)}</dd>
              </div>
              <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                <dt className="text-muted">Remaining after this payment</dt>
                <dd className="font-semibold text-ink">{formatRs(cycle.remaining - amountNum)}</dd>
              </div>
              <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                <dt className="text-muted">Method</dt>
                <dd className="font-semibold text-ink">
                  {method}
                  {method === "Other" && methodDetail ? ` (${methodDetail})` : ""}
                </dd>
              </div>
              {txnRef ? (
                <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                  <dt className="text-muted">Transaction reference</dt>
                  <dd className="font-mono font-semibold text-ink">{txnRef}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-2 rounded-card bg-page px-3 py-2 text-sm">
                <dt className="text-muted">Payment date</dt>
                <dd className="font-semibold text-ink">{formatDate(paymentDate)}</dd>
              </div>
              {preview ? (
                <div className="rounded-card bg-page px-3 py-2">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">Screenshot</dt>
                  <dd className="mt-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt="Payment screenshot preview" className="max-h-64 w-auto rounded-btn" />
                  </dd>
                </div>
              ) : null}
            </dl>
            {error ? <div className="mt-3"><ErrorBox message={error} /></div> : null}
            {uploading ? (
              <div className="mt-4">
                <div className="h-2 overflow-hidden rounded-full bg-page">
                  <div className="h-full bg-brand transition-all" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-xs text-muted">Sending… {progress}%</p>
              </div>
            ) : null}
            <div className="mt-4 flex gap-2">
              <Button type="button" onClick={() => setReviewing(false)} disabled={uploading}>
                Back
              </Button>
              <Button type="button" onClick={() => void confirm()} loading={uploading}>
                {uploading ? t.loading : "Confirm & send"}
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid max-w-lg gap-4">
          {methods.length > 0 ? (
            <Card>
              <h2 className="text-lg font-semibold text-ink">How to pay</h2>
              <ul className="mt-3 grid gap-3">
                {methods.map((m) => (
                  <li key={m.method} className="rounded-md border border-line px-3 py-2 text-sm">
                    <span className="font-semibold text-ink">{m.method}</span>
                    {m.account_title ? <span className="text-muted"> · {m.account_title}</span> : null}
                    {m.provider_name ? <span className="block text-muted">{m.provider_name}</span> : null}
                    {m.account_number ? <span className="block font-mono text-ink">Account: {m.account_number}</span> : null}
                    {m.wallet_number ? <span className="block font-mono text-ink">Wallet: {m.wallet_number}</span> : null}
                    {m.instructions ? <span className="block text-muted">{m.instructions}</span> : null}
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
          <Card>
            <form onSubmit={toReview} className="grid gap-4">
              <Select
                label="Rent cycle"
                value={cycleId}
                onChange={(e) => pickCycle(e.target.value)}
                options={cycles.map((c) => ({
                  value: String(c.id),
                  label: `${formatDate(c.start_date)} → ${formatDate(c.due_date)} · ${formatRs(c.remaining)} left · ${c.display_status}`,
                }))}
              />
              {cycle ? (
                <p className="-mt-2 text-sm text-muted">
                  Outstanding for this cycle: <strong className="text-ink">{formatRs(cycle.remaining)}</strong> of{" "}
                  {formatRs(cycle.adjusted_total)}.
                </p>
              ) : null}
              <Input
                label="Amount (Rs)"
                required
                type="number"
                min={1}
                max={cycle?.remaining}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                helperText={cycle ? `Up to ${formatRs(cycle.remaining)} for this cycle. Full or partial — both are fine.` : undefined}
              />
              <Select
                label="Payment method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                options={METHODS.map((m) => ({ value: m, label: m }))}
              />
              {selectedMethod && method !== "Other" ? (
                <p className="-mt-2 rounded-card bg-page px-3 py-2 text-sm text-muted">
                  {selectedMethod.account_title ? <span className="font-semibold text-ink">{selectedMethod.account_title}</span> : null}
                  {selectedMethod.account_number ? <span className="block font-mono text-ink">Account: {selectedMethod.account_number}</span> : null}
                  {selectedMethod.wallet_number ? <span className="block font-mono text-ink">Wallet: {selectedMethod.wallet_number}</span> : null}
                  {selectedMethod.instructions ? <span className="block">{selectedMethod.instructions}</span> : null}
                </p>
              ) : null}
              {method === "Other" ? (
                <Input
                  label="Method description (required)"
                  value={methodDetail}
                  onChange={(e) => setMethodDetail(e.target.value)}
                  placeholder="How did you pay?"
                />
              ) : null}
              {DIGITAL_METHODS.includes(method) ? (
                <Input
                  label="Transaction reference (required)"
                  value={txnRef}
                  onChange={(e) => setTxnRef(e.target.value)}
                  placeholder="Bank / JazzCash / Easypaisa transaction id"
                />
              ) : (
                <Input
                  label="Transaction reference (optional)"
                  value={txnRef}
                  onChange={(e) => setTxnRef(e.target.value)}
                  placeholder="Transaction id, if any"
                />
              )}
              <Input
                label="Payment date"
                required
                type="date"
                max={todayIso()}
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                helperText="The day you actually sent the money."
              />
              <Input
                label="Remarks (optional)"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Anything Qari should know"
              />
              <Field label="Rent screenshot (PNG or JPG, max 5MB)">
                <input
                  ref={fileInputRef}
                  className={inputCls}
                  required
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)}
                />
              </Field>
              {preview ? (
                <div className="rounded-card border border-line p-2">
                  <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
                    <ImageIcon className="h-4 w-4 text-brand" aria-hidden />
                    Preview
                  </p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={preview} alt="Payment screenshot preview" className="max-h-64 w-auto rounded-btn" />
                  <button
                    type="button"
                    onClick={() => {
                      onFileChosen(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="mt-2 text-sm font-semibold text-brand hover:underline"
                  >
                    Remove screenshot
                  </button>
                </div>
              ) : null}
              {error ? <ErrorBox message={error} /> : null}
              <Button type="submit" disabled={!file || !cycle}>
                Review payment
              </Button>
            </form>
          </Card>
        </div>
      )}
    </ResidentShell>
  );
}
