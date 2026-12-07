/* Resident pay rent: upload a payment screenshot for the current
   cycle. The cycle only changes when Qari approves the payment —
   submitting never marks rent as paid by itself. */

"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { api, ApiError, formatRs } from "@/lib/api";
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
  due_date: string;
  total_amount: number;
  paid_amount: number;
  remaining: number;
  status: string;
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

export default function ResidentPayPage() {
  const { t } = useLang();
  const { success } = useToast();
  const [cycle, setCycle] = useState<Cycle | null>(null);
  const [methods, setMethods] = useState<PaymentMethodInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("JazzCash");
  const [methodDetail, setMethodDetail] = useState("");
  const [txnRef, setTxnRef] = useState("");
  const [remarks, setRemarks] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Cycle>("/api/v1/resident/rent/current", { auth: true })
      .then((c) => {
        setCycle(c);
        setAmount(String(c.remaining));
      })
      .catch(() => setCycle(null))
      .finally(() => setLoading(false));
    api<PaymentMethodInfo[]>("/api/v1/resident/payments/payment-methods", { auth: true })
      .then(setMethods)
      .catch(() => null);
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!cycle || !file) return;
    if (method === "Other" && !methodDetail.trim()) {
      setError("A description is required when the method is Other.");
      return;
    }
    if (DIGITAL_METHODS.includes(method) && !txnRef.trim()) {
      setError(`A transaction reference is required for ${method}.`);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const form = new FormData();
      form.append("rent_cycle_id", String(cycle.id));
      form.append("amount", amount);
      form.append("method", method);
      form.append("screenshot", file);
      if (txnRef.trim()) form.append("transaction_ref", txnRef.trim());
      if (methodDetail.trim()) form.append("method_detail", methodDetail.trim());
      if (remarks.trim()) form.append("remarks", remarks.trim());
      await api("/api/v1/resident/payments", { method: "POST", auth: true, formData: form });
      setDone(true);
      success("Payment sent for approval.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  return (
    <ResidentShell>
      <SectionTitle eyebrow={t.resident} title={t.payRent} sub="Send a payment screenshot — Qari approves it before your rent is marked paid." />
      {loading ? (
        <Loading label={t.loading} />
      ) : !cycle ? (
        <Card>
          <p className="text-muted">No open rent cycle. Please ask Qari Sahib.</p>
        </Card>
      ) : done ? (
        <Card className="border-line bg-active">
          <p className="flex items-start gap-2 font-semibold text-brand">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            Payment sent for approval. Qari Sahib will check the screenshot and approve it.
          </p>
        </Card>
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
          <p className="mb-4 text-sm text-muted">
            Current cycle: remaining <strong className="text-ink">{formatRs(cycle.remaining)}</strong> of{" "}
            {formatRs(cycle.total_amount)}.
          </p>
          <form onSubmit={submit} className="grid gap-4">
            <Input
              label="Amount (Rs)"
              required
              type="number"
              min={1}
              max={cycle.remaining}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              helperText={`Up to ${formatRs(cycle.remaining)} for this cycle.`}
            />
            <Select
              label="Payment method"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              options={METHODS.map((m) => ({ value: m, label: m }))}
            />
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
              label="Remarks (optional)"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Anything Qari should know"
            />
            <Field label="Rent screenshot (PNG or JPG, max 5MB)">
              <input
                className={inputCls}
                required
                type="file"
                accept="image/png,image/jpeg"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </Field>
            {file ? <p className="text-xs text-muted">Selected: {file.name}</p> : null}
            {error ? <ErrorBox message={error} /> : null}
            <Button type="submit" loading={busy} disabled={!file}>
              {busy ? t.loading : "Send for approval"}
            </Button>
          </form>
          </Card>
        </div>
      )}
    </ResidentShell>
  );
}
