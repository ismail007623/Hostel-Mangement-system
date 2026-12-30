"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ApiError, api } from "@/lib/api";
import AuthShell, { AuthButton, AuthError, AuthSuccess, authInputCls, authLabelCls } from "@/components/AuthShell";

export default function BookDemoPage() {
  const [form, setForm] = useState({ name: "", phone: "", hostel_name: "", city: "", seats: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(""); setNotice(""); setBusy(true);
    try {
      await api("/api/v1/public/demo-request", {
        method: "POST",
        body: {
          name: form.name, phone: form.phone.trim(),
          hostel_name: form.hostel_name || undefined,
          city: form.city || undefined,
          seats: form.seats ? Number(form.seats) : undefined,
        },
      });
      setNotice("Demo request received. We will contact you on WhatsApp shortly.");
      setForm({ name: "", phone: "", hostel_name: "", city: "", seats: "" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <AuthShell
      title="Book a free demo"
      subtitle="See Hostel Munshi with your own rooms and rent. We will call or WhatsApp you — no obligation."
      footer={<>Ready to start? <Link href="/signup" className="font-semibold text-[#087F5B] hover:underline">Start free trial</Link></>}
    >
      <AuthError message={error} />
      <AuthSuccess message={notice} />
      <form onSubmit={submit} className="mt-6 grid gap-4">
        <div>
          <label className={authLabelCls} htmlFor="name">Your name</label>
          <input id="name" className={authInputCls} placeholder="Your name" value={form.name} onChange={set("name")} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="phone">WhatsApp number</label>
          <input id="phone" className={authInputCls} inputMode="tel" placeholder="03001234567" value={form.phone} onChange={set("phone")} required />
        </div>
        <div>
          <label className={authLabelCls} htmlFor="hostel_name">Hostel name (optional)</label>
          <input id="hostel_name" className={authInputCls} placeholder="e.g. Ahmed Boys Hostel" value={form.hostel_name} onChange={set("hostel_name")} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={authLabelCls} htmlFor="city">City</label>
            <input id="city" className={authInputCls} placeholder="Lahore" value={form.city} onChange={set("city")} />
          </div>
          <div>
            <label className={authLabelCls} htmlFor="seats">Total seats</label>
            <input id="seats" className={authInputCls} inputMode="numeric" placeholder="60" value={form.seats} onChange={set("seats")} />
          </div>
        </div>
        <AuthButton busy={busy}>Request demo</AuthButton>
      </form>
    </AuthShell>
  );
}
