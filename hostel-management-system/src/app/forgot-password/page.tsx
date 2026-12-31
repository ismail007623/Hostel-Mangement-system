"use client";

/* Forgot password: email -> 6-digit code -> new password.
   WhatsApp-support fallback for accounts without email. */

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthFieldError, AuthSuccess, authInputCls, authInputErrorCls, authLabelCls } from "@/components/AuthShell";
import { normalizeEmail, EMAIL_MESSAGE } from "@/lib/email";
import { normalizePhone, PHONE_MESSAGE } from "@/lib/phone";

type Step = "email" | "code" | "done";

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(""); setNotice("");
    const normalized = normalizeEmail(email);
    if (!normalized) {
      setFieldErrors({ email: EMAIL_MESSAGE });
      document.getElementById("email")?.focus();
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ whatsapp: string | null }>("/api/v1/auth/forgot-password", {
        method: "POST", body: { email: normalized },
      });
      setWhatsapp(data.whatsapp);
      setStep("code");
      setCooldown(60);
      setNotice("Agar is email par account hai to 6-digit code bhej diya gaya hai. Code 10 minute mein expire ho jayega.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice("");
    const errors: Record<string, string> = {};
    if (!/^\d{6}$/.test(code.trim())) errors.code = "Enter the 6-digit code from your email";
    if (password.length < 8) errors.password = "Password must be at least 8 characters";
    else if (!/[A-Za-z]/.test(password) || !/\d/.test(password))
      errors.password = "Password must contain a letter and a number";
    if (confirm !== password) errors.confirm = "Passwords do not match";
    setFieldErrors(errors);
    if (Object.keys(errors).length) {
      document.getElementById(errors.code ? "code" : errors.password ? "password" : "confirm")?.focus();
      return;
    }
    setBusy(true);
    try {
      await api("/api/v1/auth/reset-password", {
        method: "POST",
        body: { email: normalizeEmail(email), code: code.trim(), new_password: password },
      });
      setStep("done");
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.length) {
        const mapped: Record<string, string> = {};
        for (const fe of err.fieldErrors) mapped[fe.field === "new_password" ? "password" : fe.field] = fe.message;
        setFieldErrors(mapped);
      } else {
        setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      }
    } finally { setBusy(false); }
  }

  async function whatsappFallback(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice("");
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setFieldErrors({ phone: PHONE_MESSAGE });
      document.getElementById("phone")?.focus();
      return;
    }
    setBusy(true);
    try {
      const data = await api<{ whatsapp: string | null }>("/api/v1/auth/forgot-password/whatsapp", {
        method: "POST", body: { phone: normalized },
      });
      setWhatsapp(data.whatsapp);
      setNotice(
        data.whatsapp
          ? `Request mil gayi. Isi number se WhatsApp support ${data.whatsapp} par message karein, password reset kar diya jayega.`
          : "Request mil gayi. Isi number se WhatsApp support par message karein, password reset kar diya jayega.",
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Forgot password"
      subtitle="Apni email likhein, hum 6-digit reset code bhejenge."
      footer={<>Password yaad aa gaya? <Link href="/login" className="font-semibold text-[#087F5B] hover:underline">Login</Link></>}
    >
      <AuthError message={error} />
      <AuthSuccess message={notice} />

      {step === "email" && (
        <form onSubmit={sendCode} className="mt-6 grid gap-4" noValidate>
          <div>
            <label className={authLabelCls} htmlFor="email">Email</label>
            <input id="email" type="email" className={fieldErrors.email ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.email}
              autoComplete="email" placeholder="you@example.com" value={email}
              onChange={(e) => { setEmail(e.target.value); setFieldErrors((p) => ({ ...p, email: "" })); }} />
            <AuthFieldError message={fieldErrors.email} />
          </div>
          <AuthButton busy={busy}>Send reset code</AuthButton>
        </form>
      )}

      {step === "code" && (
        <form onSubmit={reset} className="mt-6 grid gap-4" noValidate>
          <div>
            <label className={authLabelCls} htmlFor="code">6-digit code</label>
            <input id="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
              className={fieldErrors.code ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.code}
              placeholder="123456" value={code}
              onChange={(e) => { setCode(e.target.value.replace(/\D/g, "")); setFieldErrors((p) => ({ ...p, code: "" })); }} />
            <AuthFieldError message={fieldErrors.code} />
          </div>
          <div>
            <label className={authLabelCls} htmlFor="password">New password</label>
            <input id="password" type="password" autoComplete="new-password"
              className={fieldErrors.password ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.password}
              placeholder="8+ characters, letter + number" value={password}
              onChange={(e) => { setPassword(e.target.value); setFieldErrors((p) => ({ ...p, password: "" })); }} />
            <AuthFieldError message={fieldErrors.password} />
          </div>
          <div>
            <label className={authLabelCls} htmlFor="confirm">Confirm new password</label>
            <input id="confirm" type="password" autoComplete="new-password"
              className={fieldErrors.confirm ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.confirm}
              placeholder="Dobara likhein" value={confirm}
              onChange={(e) => { setConfirm(e.target.value); setFieldErrors((p) => ({ ...p, confirm: "" })); }} />
            <AuthFieldError message={fieldErrors.confirm} />
          </div>
          <AuthButton busy={busy}>Set new password</AuthButton>
          <button type="button" disabled={busy || cooldown > 0} onClick={() => sendCode()}
            className="text-[14px] font-medium text-[#526560] hover:text-[#087F5B] disabled:opacity-50">
            {cooldown > 0 ? `Code dobara bhejein (${cooldown}s)` : "Code nahi aaya? Dobara bhejein"}
          </button>
        </form>
      )}

      {step === "done" && (
        <div className="mt-6 grid gap-4">
          <AuthSuccess message="Password reset ho gaya. Ab naye password se login karein." />
          <button type="button" onClick={() => router.push("/login")}
            className="h-12 rounded-[10px] bg-[#087F5B] text-[15px] font-semibold text-white hover:bg-[#103C30]">
            Login karein
          </button>
        </div>
      )}

      {step !== "done" && (
        <form onSubmit={whatsappFallback} className="mt-8 grid gap-3 border-t border-[#DCE7E2] pt-6" noValidate>
          <p className="text-[14px] font-medium text-[#526560]">
            Email nahi hai? WhatsApp support se reset karwayen
            {whatsapp ? <> — <a className="font-semibold text-[#087F5B] hover:underline" href={`https://wa.me/${whatsapp.replace(/\D/g, "").replace(/^0/, "92")}`} target="_blank" rel="noreferrer">{whatsapp}</a></> : null}
          </p>
          <div>
            <label className={authLabelCls} htmlFor="phone">Mobile number</label>
            <input id="phone" inputMode="tel" autoComplete="tel"
              className={fieldErrors.phone ? authInputErrorCls : authInputCls} aria-invalid={!!fieldErrors.phone}
              placeholder="03001234567" value={phone}
              onChange={(e) => { setPhone(e.target.value); setFieldErrors((p) => ({ ...p, phone: "" })); }} />
            <AuthFieldError message={fieldErrors.phone} />
          </div>
          <button type="submit" disabled={busy}
            className="h-11 rounded-[10px] border border-[#DCE7E2] text-[14.5px] font-semibold text-[#103C30] hover:bg-[#E8F5EE] disabled:opacity-50">
            WhatsApp support ko request bhejein
          </button>
        </form>
      )}
    </AuthShell>
  );
}
