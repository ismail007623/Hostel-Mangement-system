"use client";

/* Single login page for everyone — no role choice. The backend
   decides the role from the database: admin -> /admin/dashboard,
   resident -> /resident/home. */

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api, loadSession, login } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthFieldError, AuthSuccess, authInputCls, authInputErrorCls, authLabelCls } from "@/components/AuthShell";
import { normalizePhone, PHONE_MESSAGE } from "@/lib/phone";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const existing = loadSession();
    if (existing) {
      router.replace(existing.role === "admin" ? "/admin/dashboard" : "/resident/home");
    }
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice("");
    const errors: Record<string, string> = {};
    const normalized = normalizePhone(phone);
    if (!normalized) errors.phone = PHONE_MESSAGE;
    if (!password) errors.password = "Enter your password";
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      document.getElementById(errors.phone ? "phone" : "password")?.focus();
      return;
    }
    setBusy(true);
    try {
      const session = await login(normalized as string, password);
      router.push(session.role === "admin" ? "/admin/dashboard" : "/resident/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Invalid phone or password. If you applied as a resident, your login starts after the hostel admin approves you.");
      } else if (err instanceof ApiError && err.fieldErrors.length) {
        const mapped: Record<string, string> = {};
        for (const fe of err.fieldErrors) mapped[fe.field] = fe.message;
        setFieldErrors(mapped);
        document.getElementById(mapped.phone ? "phone" : "password")?.focus();
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally { setBusy(false); }
  }

  async function forgot() {
    setError(""); setNotice("");
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setFieldErrors({ phone: PHONE_MESSAGE });
      document.getElementById("phone")?.focus();
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ whatsapp: string | null }>("/api/v1/auth/forgot-password", {
        method: "POST", body: { phone: normalized },
      });
      setNotice(
        data.whatsapp
          ? `Request received. WhatsApp support at ${data.whatsapp} from this number to reset your password.`
          : "Request received. Please WhatsApp support from this number to reset your password.",
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Login with your mobile number. Hostel owners and residents use the same login."
      footer={<>New hostel owner? <Link href="/signup" className="font-semibold text-[#087F5B] hover:underline">Start free trial</Link></>}
    >
      <AuthError message={error} />
      <AuthSuccess message={notice} />
      <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
        <div>
          <label className={authLabelCls} htmlFor="phone">Mobile number</label>
          <input id="phone" className={fieldErrors.phone ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.phone} inputMode="tel" autoComplete="tel"
            placeholder="03001234567 or +923001234567" value={phone} onChange={(e) => { setPhone(e.target.value); setFieldErrors((p) => ({ ...p, phone: "" })); }} />
          <AuthFieldError message={fieldErrors.phone} />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="password">Password</label>
          <input id="password" type="password" className={fieldErrors.password ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.password} autoComplete="current-password"
            placeholder="Your password" value={password} onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: "" })); }} />
          <AuthFieldError message={fieldErrors.password} />
        </div>
        <AuthButton busy={busy}>Login</AuthButton>
        <button type="button" onClick={forgot} disabled={busy}
          className="text-[14px] font-medium text-[#526560] hover:text-[#087F5B]">
          Forgot password?
        </button>
      </form>
    </AuthShell>
  );
}
