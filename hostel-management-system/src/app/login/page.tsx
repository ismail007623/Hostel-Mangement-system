"use client";

/* Single login page for everyone — no role choice. The backend
   decides the role from the database: admin -> /admin/dashboard,
   resident -> /resident/home. */

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api, loadSession, login } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthSuccess, authInputCls, authLabelCls } from "@/components/AuthShell";

export default function LoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const existing = loadSession();
    if (existing) {
      router.replace(existing.role === "admin" ? "/admin/dashboard" : "/resident/home");
    }
  }, [router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice(""); setBusy(true);
    try {
      const session = await login(phone.trim(), password);
      router.push(session.role === "admin" ? "/admin/dashboard" : "/resident/home");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Invalid phone or password. If you applied as a resident, your login starts after the hostel admin approves you.");
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally { setBusy(false); }
  }

  async function forgot() {
    setError(""); setNotice("");
    if (!/^03\d{9}$/.test(phone.trim())) {
      setError("Enter your mobile number above first, then tap Forgot password.");
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ whatsapp: string | null }>("/api/v1/auth/forgot-password", {
        method: "POST", body: { phone: phone.trim() },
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
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div>
          <label className={authLabelCls} htmlFor="phone">Mobile number</label>
          <input id="phone" className={authInputCls} inputMode="tel" autoComplete="tel"
            placeholder="03001234567" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="password">Password</label>
          <input id="password" type="password" className={authInputCls} autoComplete="current-password"
            placeholder="Your password" value={password} onChange={(e) => setPassword(e.target.value)} required />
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
