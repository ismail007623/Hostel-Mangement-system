/* Admin settings (Phase 10): one tab per section, each with its own
   Save. Rent duration is fixed at 30 days — the backend refuses any
   other value, so the page shows it as fixed and never lets it be
   edited here. The On Notice / Checked Out workflow does not exist
   yet; the notice and checkout fields here are the rules that
   workflow will use when it is built. */

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Banknote,
  Building2,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Languages,
  Plus,
  ReceiptText,
  ScrollText,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { api, ApiError, formatDate, logout } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { AdminShell } from "@/components/AdminShell";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorBox,
  Field,
  Input,
  Loading,
  Toggle,
  inputCls,
  useToast,
} from "@/components/ui";
import { PageHeader } from "@/components/responsive/PageHeader";

interface PaymentAccount {
  method: string;
  account_title: string | null;
  provider_name: string | null;
  account_number: string | null;
  wallet_number: string | null;
  instructions: string | null;
  is_active: boolean;
}

interface Settings {
  hostel_id: number;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  contact_phone: string | null;
  whatsapp_number: string | null;
  email: string | null;
  logo_url: string | null;
  facilities: string[];
  image_urls: string[];
  rent_duration_days: number;
  grace_days: number;
  security_standard: number;
  default_monthly_rent: number;
  notice_period_days: number;
  default_ac_amount: number;
  default_cooler_amount: number;
  default_geyser_amount: number;
  rules_text: string | null;
  admission_requirements: string | null;
  payment_policy: string | null;
  notice_policy: string | null;
  security_terms: string | null;
  hostel_timings: string | null;
  checkout_rules: string | null;
  refund_policy: string | null;
  deduction_policy: string | null;
  final_month_policy: string | null;
  payment_accounts: PaymentAccount[];
  account: { full_name: string; phone: string; email: string | null };
}

interface AuditEntry {
  id: number;
  section: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  admin_name: string | null;
  created_at: string | null;
}

type Tab = "general" | "rent" | "security" | "payments" | "policies" | "account" | "language";

const TABS: { key: Tab; label: string; icon: typeof Building2 }[] = [
  { key: "general", label: "General", icon: Building2 },
  { key: "rent", label: "Rent & Billing", icon: ReceiptText },
  { key: "security", label: "Security & Notice", icon: ShieldCheck },
  { key: "payments", label: "Payment Methods", icon: Banknote },
  { key: "policies", label: "Rules & Policies", icon: ScrollText },
  { key: "account", label: "Account & Security", icon: UserRound },
  { key: "language", label: "Language", icon: Languages },
];

const METHOD_LABELS: Record<string, string> = {
  Cash: "Cash",
  Bank: "Bank Transfer",
  Easypaisa: "Easypaisa",
  JazzCash: "JazzCash",
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const lines = (list: string[]) => list.join("\n");
const parseLines = (text: string) => text.split("\n").map((s) => s.trim()).filter(Boolean);
const str = (v: string | null | undefined) => v ?? "";

export default function AdminSettingsPage() {
  const { t, lang, setLang } = useLang();
  const { success } = useToast();
  const router = useRouter();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [tab, setTab] = useState<Tab>("general");
  const [pendingTab, setPendingTab] = useState<Tab | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [general, setGeneral] = useState({ name: "", description: "", address: "", contact_phone: "", whatsapp_number: "", email: "", logo_url: "", facilities: "", image_urls: "" });
  const [rent, setRent] = useState({ default_monthly_rent: 8000, grace_days: 3, default_ac_amount: 0, default_cooler_amount: 0, default_geyser_amount: 0 });
  const [security, setSecurity] = useState({ security_standard: 10000, notice_period_days: 30, checkout_rules: "", refund_policy: "", deduction_policy: "", final_month_policy: "" });
  const [accounts, setAccounts] = useState<PaymentAccount[]>([]);
  const [confirmAccounts, setConfirmAccounts] = useState(false);
  const [policies, setPolicies] = useState({ rules_text: "", admission_requirements: "", payment_policy: "", notice_policy: "", security_terms: "", hostel_timings: "" });
  const [accountForm, setAccountForm] = useState({ full_name: "", phone: "", email: "", current_password: "" });
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [showPw, setShowPw] = useState({ current: false, next: false, confirm: false });
  const [newFacility, setNewFacility] = useState("");
  const [photoUrl, setPhotoUrl] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);

  const loadForms = useCallback((s: Settings) => {
    setGeneral({
      name: s.name,
      description: str(s.description),
      address: str(s.address),
      contact_phone: str(s.contact_phone),
      whatsapp_number: str(s.whatsapp_number),
      email: str(s.email),
      logo_url: str(s.logo_url),
      facilities: lines(s.facilities),
      image_urls: lines(s.image_urls),
    });
    setRent({
      default_monthly_rent: s.default_monthly_rent,
      grace_days: s.grace_days,
      default_ac_amount: s.default_ac_amount,
      default_cooler_amount: s.default_cooler_amount,
      default_geyser_amount: s.default_geyser_amount,
    });
    setSecurity({
      security_standard: s.security_standard,
      notice_period_days: s.notice_period_days,
      checkout_rules: str(s.checkout_rules),
      refund_policy: str(s.refund_policy),
      deduction_policy: str(s.deduction_policy),
      final_month_policy: str(s.final_month_policy),
    });
    setAccounts(s.payment_accounts);
    setPolicies({
      rules_text: str(s.rules_text),
      admission_requirements: str(s.admission_requirements),
      payment_policy: str(s.payment_policy),
      notice_policy: str(s.notice_policy),
      security_terms: str(s.security_terms),
      hostel_timings: str(s.hostel_timings),
    });
    setAccountForm({ full_name: s.account.full_name, phone: s.account.phone, email: s.account.email ?? "", current_password: "" });
  }, []);

  useEffect(() => {
    api<Settings>("/api/v1/admin/settings", { auth: true })
      .then((s) => {
        setSettings(s);
        loadForms(s);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : t.tryAgain));
    api<AuditEntry[]>("/api/v1/admin/settings/audit", { auth: true })
      .then(setAudit)
      .catch(() => null);
  }, [t, loadForms]);

  const dirty = {
    general: !!settings && !same(general, {
      name: settings.name, description: str(settings.description), address: str(settings.address),
      contact_phone: str(settings.contact_phone), whatsapp_number: str(settings.whatsapp_number),
      email: str(settings.email), logo_url: str(settings.logo_url),
      facilities: lines(settings.facilities), image_urls: lines(settings.image_urls),
    }),
    rent: !!settings && !same(rent, {
      default_monthly_rent: settings.default_monthly_rent, grace_days: settings.grace_days,
      default_ac_amount: settings.default_ac_amount, default_cooler_amount: settings.default_cooler_amount,
      default_geyser_amount: settings.default_geyser_amount,
    }),
    security: !!settings && !same(security, {
      security_standard: settings.security_standard, notice_period_days: settings.notice_period_days,
      checkout_rules: str(settings.checkout_rules), refund_policy: str(settings.refund_policy),
      deduction_policy: str(settings.deduction_policy), final_month_policy: str(settings.final_month_policy),
    }),
    payments: !!settings && !same(accounts, settings.payment_accounts),
    policies: !!settings && !same(policies, {
      rules_text: str(settings.rules_text), admission_requirements: str(settings.admission_requirements),
      payment_policy: str(settings.payment_policy), notice_policy: str(settings.notice_policy),
      security_terms: str(settings.security_terms), hostel_timings: str(settings.hostel_timings),
    }),
    account: !!settings && (accountForm.full_name !== settings.account.full_name || accountForm.phone !== settings.account.phone || accountForm.email.trim().toLowerCase() !== (settings.account.email ?? "")),
  };
  const anyDirty = Object.values(dirty).some(Boolean);

  useEffect(() => {
    if (!anyDirty) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [anyDirty]);

  function switchTab(next: Tab) {
    if (next === tab) return;
    if (anyDirty) {
      setPendingTab(next);
      return;
    }
    setTab(next);
  }

  function discardAndSwitch() {
    if (!settings || !pendingTab) return;
    loadForms(settings);
    setTab(pendingTab);
    setPendingTab(null);
  }

  async function saveSection(path: string, body: unknown, savedMessage: string) {
    setError("");
    setBusy(true);
    try {
      const s = await api<Settings>(`/api/v1/admin/settings${path}`, { method: "PUT", auth: true, body });
      setSettings(s);
      loadForms(s);
      success(savedMessage);
      const a = await api<AuditEntry[]>("/api/v1/admin/settings/audit", { auth: true }).catch(() => null);
      if (a) setAudit(a);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  const facilityList = parseLines(general.facilities);
  const photoList = parseLines(general.image_urls);

  function addFacility() {
    const name = newFacility.trim();
    if (!name || facilityList.some((f) => f.toLowerCase() === name.toLowerCase())) return;
    setGeneral({ ...general, facilities: lines([...facilityList, name]) });
    setNewFacility("");
  }

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      setError("Photo is larger than 1MB. Please choose a smaller photo.");
      return;
    }
    setError("");
    setPhotoBusy(true);
    try {
      const form = new FormData();
      form.append("photo", file);
      const data = await api<{ url: string }>("/api/v1/admin/settings/photo", {
        method: "POST",
        auth: true,
        formData: form,
      });
      setGeneral((g) => ({ ...g, image_urls: lines([...parseLines(g.image_urls), data.url]) }));
      success("Photo uploaded. Save changes to show it on the website.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setPhotoBusy(false);
    }
  }

  function submitGeneral(e: FormEvent) {
    e.preventDefault();
    void saveSection("/general", {
      name: general.name.trim(),
      description: general.description.trim() || null,
      address: general.address.trim() || null,
      contact_phone: general.contact_phone.trim() || null,
      whatsapp_number: general.whatsapp_number.trim() || null,
      email: general.email.trim() || null,
      logo_url: general.logo_url.trim() || null,
      facilities: parseLines(general.facilities),
      image_urls: parseLines(general.image_urls),
    }, "General information saved.");
  }

  function submitRent(e: FormEvent) {
    e.preventDefault();
    void saveSection("/rent", rent, "Rent settings saved. New defaults apply to future cycles only.");
  }

  function submitSecurity(e: FormEvent) {
    e.preventDefault();
    void saveSection("/security", {
      security_standard: security.security_standard,
      notice_period_days: security.notice_period_days,
      checkout_rules: security.checkout_rules.trim() || null,
      refund_policy: security.refund_policy.trim() || null,
      deduction_policy: security.deduction_policy.trim() || null,
      final_month_policy: security.final_month_policy.trim() || null,
    }, "Security settings saved.");
  }

  function submitPolicies(e: FormEvent) {
    e.preventDefault();
    void saveSection("/policies", {
      rules_text: policies.rules_text.trim() || null,
      admission_requirements: policies.admission_requirements.trim() || null,
      payment_policy: policies.payment_policy.trim() || null,
      notice_policy: policies.notice_policy.trim() || null,
      security_terms: policies.security_terms.trim() || null,
      hostel_timings: policies.hostel_timings.trim() || null,
    }, "Policies saved and shown on the website and resident portal.");
  }

  function accountsDetailsChanged() {
    if (!settings) return false;
    return accounts.some((a, i) => {
      const orig = settings.payment_accounts[i];
      return a.account_title !== orig.account_title || a.provider_name !== orig.provider_name
        || a.account_number !== orig.account_number || a.wallet_number !== orig.wallet_number
        || a.instructions !== orig.instructions;
    });
  }

  function submitPayments(e: FormEvent) {
    e.preventDefault();
    const invalid = accounts.find((a) => a.is_active && missingDetails(a));
    if (invalid) {
      setError(
        `${METHOD_LABELS[invalid.method]} cannot be active without ${missingDetails(invalid)}. Fill it or turn the method off.`,
      );
      return;
    }
    if (accountsDetailsChanged()) {
      setConfirmAccounts(true);
      return;
    }
    void saveSection("/payment-accounts", { accounts }, "Payment methods saved.");
  }

  function submitAccount(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const email = accountForm.email.trim().toLowerCase();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      setError("Enter a valid email address, e.g. you@example.com");
      return;
    }
    void saveSection("/account", {
      full_name: accountForm.full_name.trim(),
      phone: accountForm.phone.trim(),
      email: accountForm.email.trim().toLowerCase() || null,
      current_password: accountForm.phone.trim() !== settings.account.phone ? accountForm.current_password : undefined,
    }, "Account updated.");
  }

  const pwChecks = {
    length: pw.next.length >= 8,
    letter: /[A-Za-z]/.test(pw.next),
    digit: /\d/.test(pw.next),
    different: pw.next.length > 0 && pw.next !== pw.current,
    match: pw.next.length > 0 && pw.next === pw.confirm,
  };
  const pwValid = pw.current.length > 0 && Object.values(pwChecks).every(Boolean);

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    if (!pwValid) return;
    setError("");
    setBusy(true);
    try {
      await api("/api/v1/auth/change-password", {
        method: "POST",
        auth: true,
        body: { current_password: pw.current, new_password: pw.next },
      });
      success("Password changed. Please sign in again.");
      logout();
      router.push("/login");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.tryAgain);
    } finally {
      setBusy(false);
    }
  }

  function missingDetails(a: PaymentAccount): string {
    if (a.method === "Bank") {
      if (!str(a.account_title).trim()) return "account title";
      if (!str(a.account_number).trim()) return "account number / IBAN";
    }
    if (a.method === "Easypaisa" || a.method === "JazzCash") {
      if (!str(a.account_title).trim()) return "account title";
      if (!str(a.wallet_number).trim()) return "mobile wallet number";
    }
    return "";
  }

  function setAccountField(method: string, field: keyof PaymentAccount, value: string | boolean) {
    // A method cannot be switched Active with empty required details.
    if (field === "is_active" && value === true) {
      const account = accounts.find((a) => a.method === method);
      const missing = account ? missingDetails(account) : "";
      if (missing) {
        setError(`${METHOD_LABELS[method]} cannot be active without ${missing}. Fill it first, then turn it on.`);
        return;
      }
    }
    setAccounts((prev) => prev.map((a) => (a.method === method ? { ...a, [field]: value } : a)));
  }

  if (!settings) {
    return (
      <AdminShell>
        <PageHeader title={t.settings} sub="Hostel information, rent rules, payments, policies and your account." />
        {error ? <ErrorBox message={error} /> : <Loading label={t.loading} />}
      </AdminShell>
    );
  }

  return (
    <AdminShell>
      <PageHeader title={t.settings} sub="Hostel information, rent rules, payments, policies and your account." />
      {error ? <ErrorBox message={error} /> : null}
      {anyDirty ? (
        <p className="mb-4 rounded-btn border border-amber-200 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-800">
          You have unsaved changes. Save them before leaving this page.
        </p>
      ) : null}

      <div className="flex gap-4">
        <nav className="hidden w-52 shrink-0 flex-col gap-1 lg:flex" aria-label="Settings sections">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => switchTab(key)}
              aria-current={tab === key ? "page" : undefined}
              className={`flex h-11 items-center gap-2 rounded-btn px-3 text-left text-sm font-semibold ${
                tab === key ? "bg-active text-brand" : "text-muted hover:bg-page hover:text-ink"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
              {label}
              {dirty[key as keyof typeof dirty] ? <span className="ml-auto h-2 w-2 rounded-full bg-warning" title="Unsaved changes" /> : null}
            </button>
          ))}
        </nav>

        <div className="min-w-0 flex-1">
          <div className="relative mb-4 lg:hidden">
            <div
              className="flex gap-1 overflow-x-auto rounded-btn bg-page p-1 [scrollbar-width:thin]"
              role="tablist"
              aria-label="Settings sections"
            >
              {TABS.map(({ key, label }) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => switchTab(key)}
                  className={`h-11 shrink-0 rounded-md px-3.5 text-sm font-semibold ${
                    tab === key ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-btn bg-gradient-to-l from-page to-transparent"
              aria-hidden
            />
          </div>

          {tab === "general" && (
            <form onSubmit={submitGeneral}>
              <Card>
                <h2 className="text-lg font-semibold text-ink">General information</h2>
                <p className="mt-1 text-sm text-muted">Shown on the public website, the resident portal and payment receipts.</p>
                <div className="mt-4 grid gap-3 sm:gap-4">
                  <Input label="Hostel name" value={general.name} onChange={(e) => setGeneral({ ...general, name: e.target.value })} required />
                  <Field label="About the hostel" hint="Shown on the public website.">
                    <textarea rows={3} className={inputCls} value={general.description} onChange={(e) => setGeneral({ ...general, description: e.target.value })} />
                  </Field>
                  <Input label="Address" value={general.address} onChange={(e) => setGeneral({ ...general, address: e.target.value })} />
                  <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                    <Input label="Contact number" value={general.contact_phone} onChange={(e) => setGeneral({ ...general, contact_phone: e.target.value })} helperText="Shown on the website and receipts." />
                    <Input label="WhatsApp number" value={general.whatsapp_number} onChange={(e) => setGeneral({ ...general, whatsapp_number: e.target.value })} />
                    <Input label="Email address" type="email" value={general.email} onChange={(e) => setGeneral({ ...general, email: e.target.value })} />
                    <Input label="Logo image link (optional)" value={general.logo_url} onChange={(e) => setGeneral({ ...general, logo_url: e.target.value })} helperText="A link starting with http:// or https://." />
                  </div>
                  <Field label="Facilities" hint="Shown as chips on the public website.">
                    <div className="grid gap-2.5">
                      {facilityList.length > 0 ? (
                        <ul className="flex flex-wrap gap-1.5" aria-label="Facilities">
                          {facilityList.map((f) => (
                            <li
                              key={f}
                              className="inline-flex items-center gap-1 rounded-full bg-active py-1 pe-1.5 ps-3 text-[13px] font-semibold text-brand"
                            >
                              {f}
                              <button
                                type="button"
                                aria-label={`Remove ${f}`}
                                onClick={() =>
                                  setGeneral({ ...general, facilities: lines(facilityList.filter((x) => x !== f)) })
                                }
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-brand/70 transition hover:bg-white hover:text-brand"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-sm text-muted">No facilities yet — add WiFi, Mess, Parking…</p>
                      )}
                      <div className="flex gap-2">
                        <input
                          className={inputCls}
                          value={newFacility}
                          onChange={(e) => setNewFacility(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              addFacility();
                            }
                          }}
                          placeholder="Add a facility, e.g. WiFi"
                          aria-label="New facility"
                        />
                        <Button type="button" variant="secondary" icon={Plus} onClick={addFacility}>
                          Add
                        </Button>
                      </div>
                    </div>
                  </Field>
                  <Field label="Hostel photos (optional)" hint="Shown as a gallery on the public website. JPG/PNG/WebP, max 1MB each.">
                    <div className="grid gap-2.5">
                      {photoList.length > 0 ? (
                        <ul className="flex flex-wrap gap-2" aria-label="Hostel photos">
                          {photoList.map((url) => (
                            <li key={url} className="group relative">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={url}
                                alt="Hostel"
                                className="h-20 w-28 rounded-card border border-line object-cover"
                              />
                              <button
                                type="button"
                                aria-label="Remove photo"
                                onClick={() =>
                                  setGeneral({ ...general, image_urls: lines(photoList.filter((x) => x !== url)) })
                                }
                                className="absolute -end-1.5 -top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-danger shadow-card ring-1 ring-line transition hover:bg-red-50"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden />
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white transition hover:bg-brand-800 sm:h-10">
                          <ImagePlus className="h-4 w-4" aria-hidden />
                          {photoBusy ? "Uploading…" : "Upload photo"}
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            disabled={photoBusy}
                            onChange={(e) => {
                              void uploadPhoto(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                        <span className="text-xs text-muted">or paste a photo link:</span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          className={inputCls}
                          value={photoUrl}
                          onChange={(e) => setPhotoUrl(e.target.value)}
                          placeholder="https://…"
                          aria-label="Photo link"
                        />
                        <Button
                          type="button"
                          variant="secondary"
                          icon={Plus}
                          onClick={() => {
                            const url = photoUrl.trim();
                            if (!url) return;
                            setGeneral({ ...general, image_urls: lines([...photoList, url]) });
                            setPhotoUrl("");
                          }}
                        >
                          Add
                        </Button>
                      </div>
                    </div>
                  </Field>
                </div>
                <div className="mt-5">
                  <Button type="submit" loading={busy} disabled={!dirty.general}>Save changes</Button>
                </div>
              </Card>
            </form>
          )}

          {tab === "rent" && (
            <form onSubmit={submitRent}>
              <Card>
                <h2 className="text-lg font-semibold text-ink">Rent &amp; billing</h2>
                <p className="mt-1 text-sm text-muted">Defaults used when a resident is registered. Changing them never rewrites past rent cycles or payments.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Input label="Default monthly rent (Rs)" type="number" min={1} value={rent.default_monthly_rent} onChange={(e) => setRent({ ...rent, default_monthly_rent: Number(e.target.value) })} helperText="Used when the room has no default rent of its own." />
                  <Input label="Rent duration (days)" type="number" value={30} disabled helperText="Fixed at 30 days for every resident — due date is start date + 30 days." />
                  <Input label="Grace days (after due date)" type="number" min={0} max={30} value={rent.grace_days} onChange={(e) => setRent({ ...rent, grace_days: Number(e.target.value) })} helperText="Extra days after the due date before rent counts as overdue." />
                </div>
                <h3 className="mt-6 text-sm font-semibold text-ink">Default additional charges (Rs per month)</h3>
                <p className="mt-1 text-sm text-muted">Suggested amounts when AC, Cooler or Geyser is added to a resident. Room facilities are not charged automatically — a charge only exists when you add it to a resident.</p>
                <div className="mt-3 grid gap-4 sm:grid-cols-3">
                  <Input label="AC" type="number" min={0} value={rent.default_ac_amount} onChange={(e) => setRent({ ...rent, default_ac_amount: Number(e.target.value) })} />
                  <Input label="Cooler" type="number" min={0} value={rent.default_cooler_amount} onChange={(e) => setRent({ ...rent, default_cooler_amount: Number(e.target.value) })} />
                  <Input label="Geyser" type="number" min={0} value={rent.default_geyser_amount} onChange={(e) => setRent({ ...rent, default_geyser_amount: Number(e.target.value) })} />
                </div>
                <div className="mt-5">
                  <Button type="submit" loading={busy} disabled={!dirty.rent}>Save changes</Button>
                </div>
              </Card>
            </form>
          )}

          {tab === "security" && (
            <form onSubmit={submitSecurity}>
              <Card>
                <h2 className="text-lg font-semibold text-ink">Security deposit &amp; notice period</h2>
                <p className="mt-1 text-sm text-muted">Seats are never released automatically. Checkout is always confirmed by you — these are the rules that checkout will follow.</p>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <Input label="Default security deposit (Rs)" type="number" min={0} value={security.security_standard} onChange={(e) => setSecurity({ ...security, security_standard: Number(e.target.value) })} helperText="Only the standard amount. The system tracks what each person actually paid — it never enforces it." />
                  <Input label="Required notice period (days)" type="number" min={0} max={90} value={security.notice_period_days} onChange={(e) => setSecurity({ ...security, notice_period_days: Number(e.target.value) })} helperText="30 days is the usual notice. The On Notice workflow is not built yet — this is the rule it will use." />
                </div>
                <div className="mt-4 grid gap-4">
                  <Field label="Checkout rules">
                    <textarea rows={3} className={inputCls} value={security.checkout_rules} onChange={(e) => setSecurity({ ...security, checkout_rules: e.target.value })} />
                  </Field>
                  <Field label="Security deposit refund policy">
                    <textarea rows={3} className={inputCls} value={security.refund_policy} onChange={(e) => setSecurity({ ...security, refund_policy: e.target.value })} />
                  </Field>
                  <Field label="Authorized deduction policy">
                    <textarea rows={3} className={inputCls} value={security.deduction_policy} onChange={(e) => setSecurity({ ...security, deduction_policy: e.target.value })} />
                  </Field>
                  <Field label="Final-month rent settlement policy">
                    <textarea rows={3} className={inputCls} value={security.final_month_policy} onChange={(e) => setSecurity({ ...security, final_month_policy: e.target.value })} />
                  </Field>
                </div>
                <div className="mt-5">
                  <Button type="submit" loading={busy} disabled={!dirty.security}>Save changes</Button>
                </div>
              </Card>
            </form>
          )}

          {tab === "payments" && (
            <form onSubmit={submitPayments}>
              <Card>
                <h2 className="text-lg font-semibold text-ink">Payment methods</h2>
                <p className="mt-1 text-sm text-muted">Residents see only the active methods that have the details they need to pay. Turning a method off never affects past payments. No online payment gateway is connected.</p>
                <div className="mt-4 grid gap-4">
                  {accounts.map((a) => (
                    <div key={a.method} className="rounded-card border border-line p-4">
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-ink">{METHOD_LABELS[a.method]}</span>
                        <span className="ml-auto flex items-center gap-2 text-sm text-muted">
                          {a.is_active ? "Active" : "Inactive"}
                          <Toggle label={`${METHOD_LABELS[a.method]} active`} checked={a.is_active} onChange={(v) => setAccountField(a.method, "is_active", v)} />
                        </span>
                      </div>
                      <div className="mt-3 grid gap-4 sm:grid-cols-2">
                        {a.method !== "Cash" ? (
                          <Input label="Account title" value={str(a.account_title)} onChange={(e) => setAccountField(a.method, "account_title", e.target.value)} />
                        ) : null}
                        {a.method === "Bank" ? (
                          <Input label="Bank name" value={str(a.provider_name)} onChange={(e) => setAccountField(a.method, "provider_name", e.target.value)} />
                        ) : a.method === "Cash" ? (
                          <span />
                        ) : (
                          <Input label="Provider" value={str(a.provider_name)} onChange={(e) => setAccountField(a.method, "provider_name", e.target.value)} helperText={a.method === "Easypaisa" ? "Easypaisa" : "JazzCash"} />
                        )}
                        {a.method === "Bank" ? (
                          <Input label="Account number / IBAN" value={str(a.account_number)} onChange={(e) => setAccountField(a.method, "account_number", e.target.value)} />
                        ) : a.method === "Cash" ? (
                          <span />
                        ) : (
                          <Input label="Mobile wallet number" value={str(a.wallet_number)} onChange={(e) => setAccountField(a.method, "wallet_number", e.target.value)} helperText="The number residents send money to." />
                        )}
                        <Field label="Payment instructions">
                          <textarea rows={2} className={inputCls} value={str(a.instructions)} onChange={(e) => setAccountField(a.method, "instructions", e.target.value)} />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-5">
                  <Button type="submit" loading={busy} disabled={!dirty.payments}>Save changes</Button>
                </div>
              </Card>
            </form>
          )}

          {tab === "policies" && (
            <form onSubmit={submitPolicies}>
              <Card>
                <h2 className="text-lg font-semibold text-ink">Hostel rules &amp; policies</h2>
                <p className="mt-1 text-sm text-muted">Shown on the public website and in the resident portal. Every save is kept in the change history below.</p>
                <div className="mt-4 grid gap-4">
                  <Field label="General hostel rules">
                    <textarea rows={4} className={inputCls} value={policies.rules_text} onChange={(e) => setPolicies({ ...policies, rules_text: e.target.value })} />
                  </Field>
                  <Field label="Admission requirements">
                    <textarea rows={3} className={inputCls} value={policies.admission_requirements} onChange={(e) => setPolicies({ ...policies, admission_requirements: e.target.value })} />
                  </Field>
                  <Field label="Payment policy">
                    <textarea rows={3} className={inputCls} value={policies.payment_policy} onChange={(e) => setPolicies({ ...policies, payment_policy: e.target.value })} />
                  </Field>
                  <Field label="Notice period & checkout policy">
                    <textarea rows={3} className={inputCls} value={policies.notice_policy} onChange={(e) => setPolicies({ ...policies, notice_policy: e.target.value })} />
                  </Field>
                  <Field label="Security deposit terms">
                    <textarea rows={3} className={inputCls} value={policies.security_terms} onChange={(e) => setPolicies({ ...policies, security_terms: e.target.value })} />
                  </Field>
                  <Input label="Hostel timings" value={policies.hostel_timings} onChange={(e) => setPolicies({ ...policies, hostel_timings: e.target.value })} helperText="For example: Gate 6:00 AM – 12:00 AM." />
                </div>
                <div className="mt-5">
                  <Button type="submit" loading={busy} disabled={!dirty.policies}>Save changes</Button>
                </div>
              </Card>
            </form>
          )}

          {tab === "account" && (
            <div className="grid gap-4">
              <form onSubmit={submitAccount}>
                <Card>
                  <h2 className="text-lg font-semibold text-ink">Your account</h2>
                  <p className="mt-1 text-sm text-muted">Your phone number is your login. Changing it needs your current password.</p>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Input label="Your name" value={accountForm.full_name} onChange={(e) => setAccountForm({ ...accountForm, full_name: e.target.value })} required />
                    <Input label="Phone number (login)" value={accountForm.phone} onChange={(e) => setAccountForm({ ...accountForm, phone: e.target.value })} required />
                    <Input label="Email (password reset code yahan aayega)" type="email" value={accountForm.email} onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })} placeholder="you@example.com" />
                    {accountForm.phone.trim() !== settings.account.phone ? (
                      <Field label="Current password (to change the phone)">
                        <div className="relative">
                          <input
                            type={showPw.current ? "text" : "password"}
                            className={inputCls}
                            value={accountForm.current_password}
                            onChange={(e) => setAccountForm({ ...accountForm, current_password: e.target.value })}
                            autoComplete="current-password"
                          />
                          <button
                            type="button"
                            aria-label={showPw.current ? "Hide password" : "Show password"}
                            onClick={() => setShowPw({ ...showPw, current: !showPw.current })}
                            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-btn text-muted hover:bg-page hover:text-ink"
                          >
                            {showPw.current ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </Field>
                    ) : null}
                  </div>
                  <div className="mt-5">
                    <Button type="submit" loading={busy} disabled={!dirty.account}>Save changes</Button>
                  </div>
                </Card>
              </form>

              <form onSubmit={submitPassword}>
                <Card>
                  <h2 className="text-lg font-semibold text-ink">Change password</h2>
                  <p className="mt-1 text-sm text-muted">After changing, you will be signed out on this device and asked to sign in again. Other devices are signed out too.</p>
                  <div className="mt-4 grid gap-4">
                    {(
                      [
                        { key: "current", label: "Current password" },
                        { key: "next", label: "New password" },
                        { key: "confirm", label: "Confirm new password" },
                      ] as const
                    ).map(({ key, label }) => (
                      <Field key={key} label={label}>
                        <div className="relative">
                          <input
                            type={showPw[key] ? "text" : "password"}
                            className={inputCls}
                            value={pw[key]}
                            onChange={(e) => setPw({ ...pw, [key]: e.target.value })}
                            autoComplete={key === "current" ? "current-password" : "new-password"}
                          />
                          <button
                            type="button"
                            aria-label={showPw[key] ? "Hide password" : "Show password"}
                            onClick={() => setShowPw({ ...showPw, [key]: !showPw[key] })}
                            className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-btn text-muted hover:bg-page hover:text-ink"
                          >
                            {showPw[key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </button>
                        </div>
                      </Field>
                    ))}
                  </div>
                  <ul className="mt-3 grid gap-1 text-sm">
                    {(
                      [
                        ["length", "At least 8 characters"],
                        ["letter", "Contains a letter"],
                        ["digit", "Contains a digit"],
                        ["different", "Different from the current password"],
                        ["match", "New passwords match"],
                      ] as const
                    ).map(([key, label]) => (
                      <li key={key} className={`flex items-center gap-2 ${pwChecks[key] ? "text-success" : "text-muted"}`}>
                        <Check className="h-4 w-4" aria-hidden />
                        {label}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-5">
                    <Button type="submit" loading={busy} disabled={!pwValid}>Change password</Button>
                  </div>
                </Card>
              </form>
            </div>
          )}

          {tab === "language" && (
            <Card>
              <h2 className="text-lg font-semibold text-ink">Language &amp; appearance</h2>
              <div className="mt-4">
                <p className="mb-2 text-sm font-semibold text-ink">Language</p>
                <div className="inline-flex gap-1 rounded-btn bg-page p-1" role="group" aria-label="Language">
                  {(
                    [
                      { key: "en", label: "English" },
                      { key: "ur", label: "اردو" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={lang === opt.key}
                      onClick={() => setLang(opt.key)}
                      className={`h-10 rounded-md px-4 text-sm font-semibold ${
                        lang === opt.key ? "bg-white text-brand shadow-sm" : "text-muted hover:text-ink"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted">Applies everywhere — admin, resident and the public pages. Your choice is remembered on this device.</p>
              </div>
            </Card>
          )}

          <Card className="mt-4">
            <h2 className="text-lg font-semibold text-ink">Recent changes</h2>
            <p className="mt-1 text-sm text-muted">Who changed which setting, and what it was before.</p>
            {audit.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No settings changes recorded yet.</p>
            ) : (
              <ul className="mt-3 grid gap-2">
                {audit.slice(0, 10).map((a) => (
                  <li key={a.id} className="rounded-md border border-line px-3 py-2 text-sm">
                    <span className="font-semibold text-ink">{a.section} · {a.field}</span>
                    <span className="text-muted"> — {a.old_value ?? "empty"} → {a.new_value ?? "empty"}</span>
                    <span className="block text-xs text-muted">{a.admin_name ?? "Admin"} · {a.created_at ? formatDate(a.created_at) : ""}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={pendingTab !== null}
        title="Discard unsaved changes?"
        message="You have changes on this section that are not saved yet. Switching will throw them away."
        confirmLabel="Discard changes"
        onConfirm={discardAndSwitch}
        onCancel={() => setPendingTab(null)}
      />
      <ConfirmDialog
        open={confirmAccounts}
        title="Change payment details?"
        message="Residents use these account details to send money. Make sure the account numbers and wallet numbers are correct before saving."
        confirmLabel="Save payment methods"
        onConfirm={() => {
          setConfirmAccounts(false);
          void saveSection("/payment-accounts", { accounts }, "Payment methods saved.");
        }}
        onCancel={() => setConfirmAccounts(false)}
        loading={busy}
      />
    </AdminShell>
  );
}
