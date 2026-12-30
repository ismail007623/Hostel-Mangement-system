"use client";

/* Hostel owner signup: creates the hostel, makes the owner its
   admin, starts a 14-day free trial. Residents join by invite. */

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ApiError, signup } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, authInputCls, authLabelCls } from "@/components/AuthShell";

export default function SignupPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: "", phone: "", password: "", hostel_name: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setBusy(true);
    try {
      await signup({ ...form, phone: form.phone.trim() });
      router.push("/admin/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Start your free trial"
      subtitle="14 days free, no card. You become admin of your own hostel — set up rooms and seats in minutes."
      footer={<>Already have an account? <Link href="/login" className="font-semibold text-[#087F5B] hover:underline">Login</Link></>}
    >
      <AuthError message={error} />
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div>
          <label className={authLabelCls} htmlFor="full_name">Your name</label>
          <input id="full_name" className={authInputCls} autoComplete="name" placeholder="e.g. Muhammad Ahmed"
            value={form.full_name} onChange={set("full_name")} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="hostel_name">Hostel name</label>
          <input id="hostel_name" className={authInputCls} placeholder="e.g. Ahmed Boys Hostel"
            value={form.hostel_name} onChange={set("hostel_name")} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="phone">Mobile number</label>
          <input id="phone" className={authInputCls} inputMode="tel" autoComplete="tel" placeholder="03001234567"
            value={form.phone} onChange={set("phone")} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="password">Password</label>
          <input id="password" type="password" className={authInputCls} autoComplete="new-password"
            placeholder="8+ characters, letter + number" value={form.password} onChange={set("password")} required />
        </div>
        <AuthButton busy={busy}>Create account — start free</AuthButton>
        <p className="text-center text-[12.5px] leading-relaxed text-[#93A69B]">
          After the trial, pay monthly via JazzCash / Easypaisa. Cancel anytime.
        </p>
      </form>
    </AuthShell>
  );
}
