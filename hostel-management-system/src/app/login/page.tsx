"use client";

/* Single login page for everyone — no role choice. The backend
   decides the role from the database: admin -> /admin/dashboard,
   resident -> /resident/home. */

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api, loadSession, login } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthFieldError, AuthSuccess, authInputCls, authInputErrorCls, authLabelCls } from "@/components/AuthShell";
import { normalizePhone } from "@/lib/phone";
import { normalizeEmail } from "@/lib/email";

const IDENTIFIER_MESSAGE = "Enter a valid mobile number or email, e.g. 03001234567 or you@example.com";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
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
    const raw = identifier.trim();
    const normalized = raw.includes("@") ? normalizeEmail(raw) : normalizePhone(raw);
    if (!normalized) errors.identifier = IDENTIFIER_MESSAGE;
    if (!password) errors.password = "Enter your password";
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      document.getElementById(errors.identifier ? "identifier" : "password")?.focus();
      return;
    }
    setBusy(true);
    try {
      const session = await login(normalized as string, password);
      router.push(session.role === "admin" ? "/admin/dashboard" : "/resident/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Invalid mobile number/email or password. If you applied as a resident, your login starts after the hostel admin approves you.");
      } else if (err instanceof ApiError && err.fieldErrors.length) {
        const mapped: Record<string, string> = {};
        for (const fe of err.fieldErrors) mapped[fe.field === "phone" ? "identifier" : fe.field] = fe.message;
        setFieldErrors(mapped);
        document.getElementById(mapped.identifier ? "identifier" : "password")?.focus();
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Login with your mobile number or email. Hostel owners and residents use the same login."
      footer={<>New hostel owner? <Link href="/signup" className="font-semibold text-[#087F5B] hover:underline">Start free trial</Link></>}
    >
      <AuthError message={error} />
      <AuthSuccess message={notice} />
      <form onSubmit={submit} className="mt-6 grid gap-4" noValidate>
        <div>
          <label className={authLabelCls} htmlFor="identifier">Mobile number or email</label>
          <input id="identifier" className={fieldErrors.identifier ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.identifier} autoComplete="username"
            placeholder="03001234567 or you@example.com" value={identifier} onChange={(e) => { setIdentifier(e.target.value); setFieldErrors((p) => ({ ...p, identifier: "" })); }} />
          <AuthFieldError message={fieldErrors.identifier} />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="password">Password</label>
          <input id="password" type="password" className={fieldErrors.password ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.password} autoComplete="current-password"
            placeholder="Your password" value={password} onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: "" })); }} />
          <AuthFieldError message={fieldErrors.password} />
        </div>
        <AuthButton busy={busy}>Login</AuthButton>
        <Link href="/forgot-password"
          className="text-center text-[14px] font-medium text-[#526560] hover:text-[#087F5B]">
          Forgot password?
        </Link>
      </form>
    </AuthShell>
  );
}
