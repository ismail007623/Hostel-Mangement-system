"use client";

/* Hostel owner signup: creates the hostel, makes the owner its
   admin, starts a 14-day free trial. Residents join by invite. */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, signup } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthFieldError, authInputCls, authInputErrorCls, authLabelCls } from "@/components/AuthShell";
import { normalizePhone, PHONE_MESSAGE } from "@/lib/phone";
import { normalizeEmail, EMAIL_MESSAGE } from "@/lib/email";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", phone: "", email: "", password: "", hostel_name: "" });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => {
    // Functional update: browser autofill fires several change
    // events in a row; spreading stale `form` wiped earlier fields
    // (mobile number cleared after submit, 31 Dec screenshot).
    setForm((prev) => ({ ...prev, [k]: e.target.value }));
    setFieldErrors((prev) => ({ ...prev, [k]: "" }));
  };

  function focusFirst(errors: Record<string, string>) {
    const order = ["full_name", "hostel_name", "phone", "email", "password"];
    const first = order.find((k) => errors[k]);
    if (first) document.getElementById(first)?.focus();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const errors: Record<string, string> = {};
    if (form.full_name.trim().length < 2) errors.full_name = "Enter your name";
    if (form.hostel_name.trim().length < 2) errors.hostel_name = "Enter your hostel name";
    const phone = normalizePhone(form.phone);
    if (!phone) errors.phone = PHONE_MESSAGE;
    const email = normalizeEmail(form.email);
    if (!email) errors.email = EMAIL_MESSAGE;
    if (form.password.length < 8) errors.password = "Password must be at least 8 characters";
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password))
      errors.password = "Password must contain a letter and a number";
    setFieldErrors(errors);
    if (Object.keys(errors).length) { focusFirst(errors); return; }
    setBusy(true);
    try {
      await signup({ ...form, phone: phone as string, email: email as string });
      router.push("/admin/dashboard");
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length) {
        const mapped: Record<string, string> = {};
        for (const fe of err.fieldErrors) mapped[fe.field] = fe.message;
        setFieldErrors(mapped); focusFirst(mapped);
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Start your free trial"
      subtitle="14 days free, no card. You become admin of your own hostel — set up rooms and seats in minutes."
      footer={<>Already have an account? <Link href="/login" className="font-semibold text-[#087F5B] hover:underline">Login</Link></>}
    >
      <AuthError message={error} />
      <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
        <div>
          <label className={authLabelCls} htmlFor="full_name">Your name</label>
          <input id="full_name" className={fieldErrors.full_name ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.full_name} autoComplete="name" placeholder="e.g. Muhammad Ahmed"
            value={form.full_name} onChange={set("full_name")} />
          <AuthFieldError message={fieldErrors.full_name} />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="hostel_name">Hostel name</label>
          <input id="hostel_name" className={fieldErrors.hostel_name ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.hostel_name} placeholder="e.g. Ahmed Boys Hostel"
            value={form.hostel_name} onChange={set("hostel_name")} />
          <AuthFieldError message={fieldErrors.hostel_name} />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="phone">Mobile number</label>
          <input id="phone" className={fieldErrors.phone ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.phone} inputMode="tel" autoComplete="tel" placeholder="03001234567 or +923001234567"
            value={form.phone} onChange={set("phone")} />
          <AuthFieldError message={fieldErrors.phone} />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="email">Email</label>
          <input id="email" type="email" className={fieldErrors.email ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.email} autoComplete="email" placeholder="you@example.com"
            value={form.email} onChange={set("email")} />
          <AuthFieldError message={fieldErrors.email} />
          <p className="mt-1 text-[12.5px] text-[#93A69B]">Password bhool jayen to reset code isi email par aayega.</p>
        </div>
        <div>
          <label className={authLabelCls} htmlFor="password">Password</label>
          <input id="password" type="password" className={fieldErrors.password ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.password} autoComplete="new-password"
            placeholder="8+ characters, letter + number" value={form.password} onChange={set("password")} />
          <AuthFieldError message={fieldErrors.password} />
        </div>
        <AuthButton busy={busy}>Create account — start free</AuthButton>
        <p className="text-center text-[12.5px] leading-relaxed text-[#93A69B]">
          After the trial, pay monthly via JazzCash / Easypaisa. Cancel anytime.
        </p>
      </form>
    </AuthShell>
  );
}
