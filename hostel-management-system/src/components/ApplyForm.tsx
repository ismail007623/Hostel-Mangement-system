/* Public onboarding form (also used by the invite link /apply?token=).
   Creates a PENDING application — the admin reviews it and decides
   rent/security at approval. No resident login/password for now. */

"use client";

import { useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { isValidPhone, PHONE_MESSAGE } from "@/lib/phone";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { Card, ErrorBox, Field, PrimaryButton, inputCls } from "./ui";

const CNIC_RE = /^\d{5}-\d{7}-\d$/;

function maskCnic(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 13);
  if (digits.length <= 5) return digits;
  if (digits.length <= 12) return `${digits.slice(0, 5)}-${digits.slice(5)}`;
  return `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}`;
}

export default function ApplyForm() {
  const { t } = useLang();
  const searchParams = useSearchParams();
  // When the form came from an invite link, the token is sent with
  // the submission so the backend can check the link is still live
  // and mark it used. Without a token it is a plain website apply.
  const token = searchParams.get("token") ?? "";
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState({
    full_name: "",
    father_name: "",
    phone: "",
    guardian_phone: "",
    cnic_number: "",
    start_date: new Date().toISOString().slice(0, 10),
    preferred_room_type: "",
  });

  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  function validate(): Record<string, string> {
    const e: Record<string, string> = {};
    if (form.full_name.trim().length < 3) e.full_name = "Enter your full name (at least 3 letters).";
    if (form.father_name.trim().length < 3) e.father_name = "Enter your father name (at least 3 letters).";
    if (!isValidPhone(form.phone)) e.phone = PHONE_MESSAGE;
    if (!isValidPhone(form.guardian_phone)) e.guardian_phone = PHONE_MESSAGE;
    if (!CNIC_RE.test(form.cnic_number.trim())) e.cnic_number = "CNIC must be 12345-1234567-1.";
    if (!form.start_date) e.start_date = "Pick a joining date.";
    return e;
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    // Errors only on submit, all together, focus on the first one.
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      const order = ["full_name", "father_name", "phone", "guardian_phone", "cnic_number", "start_date"];
      const first = order.find((k) => errs[k]);
      if (first) formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      const url = token ? `/api/v1/public/apply?token=${encodeURIComponent(token)}` : "/api/v1/public/apply";
      await api(url, {
        method: "POST",
        body: { ...form, preferred_room_type: form.preferred_room_type || null },
      });
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length > 0) {
        const mapped: Record<string, string> = {};
        for (const fe of err.fieldErrors) mapped[fe.field] = fe.message;
        setErrors(mapped);
      }
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Card className="border-green-200 bg-green-50 p-6 text-center sm:p-8">
        <CheckCircle2 className="mx-auto h-10 w-10 text-success" aria-hidden />
        <p className="mt-3 text-lg font-bold text-green-800">{t.submitted}</p>
        <p className="mt-1 text-sm text-green-800/80">
          The hostel admin will review your application and contact you on your phone number.
        </p>
      </Card>
    );
  }

  const fieldCls = (key: string) =>
    `${inputCls} ${errors[key] ? "border-danger focus:border-danger" : ""}`;

  return (
    <Card className="p-5 shadow-[0_20px_50px_-24px_rgba(11,46,36,0.3)] sm:p-7">
      <div className="mb-5 border-b border-line pb-4">
        <h2 className="text-lg font-bold tracking-tight text-ink">Your details</h2>
        <p className="mt-0.5 text-sm text-muted">
          Fill this in once — the admin reviews it and assigns your room.
        </p>
      </div>
      <form ref={formRef} onSubmit={submit} noValidate autoComplete="off" className="grid gap-x-4 gap-y-4 sm:grid-cols-2">
        <Field label={t.fullName} error={errors.full_name}>
          <input className={fieldCls("full_name")} name="full_name" autoComplete="name" value={form.full_name} onChange={(e) => set("full_name", e.target.value)} />
        </Field>
        <Field label={t.fatherName} error={errors.father_name}>
          <input className={fieldCls("father_name")} name="father_name" autoComplete="off" value={form.father_name} onChange={(e) => set("father_name", e.target.value)} />
        </Field>
        <Field label={t.phone} error={errors.phone}>
          <input className={fieldCls("phone")} name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300XXXXXXX" value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label={t.guardianPhone} error={errors.guardian_phone}>
          <input className={fieldCls("guardian_phone")} name="guardian_phone" type="tel" inputMode="tel" autoComplete="off" placeholder="0300XXXXXXX" value={form.guardian_phone} onChange={(e) => set("guardian_phone", e.target.value)} />
        </Field>
        <Field label={t.cnic} error={errors.cnic_number}>
          {/* autoComplete off + numeric: browser must not autofill the
              phone number into the CNIC field. */}
          <input className={fieldCls("cnic_number")} name="cnic_number" autoComplete="off" inputMode="numeric" placeholder="35202-1234567-1" value={form.cnic_number} onChange={(e) => set("cnic_number", maskCnic(e.target.value))} />
        </Field>
        <Field label={t.startDate} error={errors.start_date}>
          <input className={fieldCls("start_date")} name="start_date" type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
        </Field>
        <Field label="Preferred room (optional)">
          <select
            className={inputCls}
            name="preferred_room_type"
            value={form.preferred_room_type}
            onChange={(e) => set("preferred_room_type", e.target.value)}
          >
            <option value="">No preference</option>
            <option value="2-seater">2-seater</option>
            <option value="3-seater">3-seater</option>
            <option value="4-seater">4-seater</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          {error ? <ErrorBox message={error} /> : null}
          <div className="mt-2 border-t border-line pt-4">
            <PrimaryButton disabled={busy}>{busy ? t.loading : t.submit}</PrimaryButton>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-muted">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden />
              Your details go only to this hostel&apos;s admin. No account or password needed.
            </p>
          </div>
        </div>
      </form>
    </Card>
  );
}
