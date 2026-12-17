"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { BedSingle, Check, Eye, EyeOff } from "lucide-react";
import { api, ApiError, formatRs } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { EXTRA_PRESETS } from "@/components/ExtraCharges";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorBox,
  Field,
  Input,
  Modal,
  Select,
  inputCls,
  useToast,
} from "@/components/ui";
import {
  CNIC_RE,
  EMPTY_FORM,
  PHONE_RE,
  WIZARD_STEPS,
  maskCnic,
  maskPhone,
  type Building,
  type RoomEx,
  type Seat,
} from "./types";

export function AddResidentWizard({
  buildings,
  allRooms,
  seatsByRoom,
  onClose,
  onAdded,
}: {
  buildings: Building[];
  allRooms: RoomEx[];
  seatsByRoom: Record<number, Seat[]>;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { t } = useLang();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY_FORM);
  const [defaults, setDefaults] = useState({ default_monthly_rent: 8000, security_standard: 0 });
  useEffect(() => {
    api<{ default_monthly_rent: number; security_standard: number }>("/api/v1/admin/settings", { auth: true })
      .then((s) => {
        setDefaults({ default_monthly_rent: s.default_monthly_rent, security_standard: s.security_standard });
        setForm((f) => ({
          ...f,
          monthly_rent: f.monthly_rent === EMPTY_FORM.monthly_rent ? s.default_monthly_rent : f.monthly_rent,
          security_paid: f.security_paid === 0 ? s.security_standard : f.security_paid,
        }));
      })
      .catch(() => null);
  }, []);
  const [buildingId, setBuildingId] = useState("");
  const [roomId, setRoomId] = useState("");
  const [seatId, setSeatId] = useState("");
  const [extraOn, setExtraOn] = useState<Record<string, boolean>>({});
  const [extraAmount, setExtraAmount] = useState<Record<string, string>>({});
  const [customExtra, setCustomExtra] = useState("");
  const [customAmount, setCustomAmount] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [wizardError, setWizardError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);

  const roomsForBuilding = useMemo(
    () => (buildingId ? allRooms.filter((r) => r.buildingId === Number(buildingId)) : []),
    [allRooms, buildingId],
  );
  const vacantSeats = useMemo(
    () => (roomId ? (seatsByRoom[Number(roomId)] ?? []).filter((s) => s.status === "vacant") : []),
    [seatsByRoom, roomId],
  );

  const extrasSum = useMemo(() => {
    let sum = EXTRA_PRESETS.filter((p) => extraOn[p]).reduce((s, p) => s + (Number(extraAmount[p]) || 0), 0);
    if (customExtra.trim()) sum += Number(customAmount) || 0;
    return sum;
  }, [extraOn, extraAmount, customExtra, customAmount]);
  const monthlyTotal = (Number(form.monthly_rent) || 0) + extrasSum;

  const isDirty = useMemo(
    () =>
      form.full_name !== "" ||
      form.father_name !== "" ||
      form.phone !== "" ||
      form.guardian_phone !== "" ||
      form.cnic_number !== "" ||
      form.password !== "" ||
      form.monthly_rent !== EMPTY_FORM.monthly_rent ||
      form.security_paid !== 0 ||
      buildingId !== "" ||
      roomId !== "" ||
      seatId !== "" ||
      Object.values(extraOn).some(Boolean) ||
      customExtra !== "" ||
      customAmount !== "",
    [form, buildingId, roomId, seatId, extraOn, customExtra, customAmount],
  );

  useEffect(() => {
    stepRef.current?.querySelector<HTMLElement>("input, select, button")?.focus();
  }, [step]);

  function clearError(key: string) {
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  const set = (key: keyof typeof EMPTY_FORM, value: string | number) => {
    setForm((f) => ({ ...f, [key]: value }));
    clearError(key);
  };

  function fieldError(key: string, snapshot = form): string {
    switch (key) {
      case "full_name":
        return snapshot.full_name.trim().length < 3 ? "Enter the full name (at least 3 letters)." : "";
      case "father_name":
        return snapshot.father_name.trim().length < 3 ? "Enter the father name (at least 3 letters)." : "";
      case "phone":
        return !PHONE_RE.test(snapshot.phone.trim()) ? "Phone must be 03XXXXXXXXX (11 digits)." : "";
      case "guardian_phone":
        return !PHONE_RE.test(snapshot.guardian_phone.trim())
          ? "Guardian phone must be 03XXXXXXXXX (11 digits)."
          : "";
      case "cnic_number":
        return !CNIC_RE.test(snapshot.cnic_number.trim()) ? "CNIC must be 12345-1234567-1." : "";
      case "password":
        return snapshot.password.length < 6 ? "Password must be at least 6 characters." : "";
      case "start_date":
        return !snapshot.start_date ? "Pick a joining date." : "";
      case "monthly_rent":
        return !(Number(snapshot.monthly_rent) > 0) ? "Monthly rent must be more than Rs 0." : "";
      case "security_paid":
        return Number(snapshot.security_paid) < 0 ? "Security paid cannot be negative." : "";
      case "building":
        return !buildingId ? "Pick a building." : "";
      case "room":
        return !roomId ? "Pick a room." : "";
      case "seat":
        return !seatId ? "Pick a vacant seat." : "";
      default:
        return "";
    }
  }

  function validateField(key: string) {
    const msg = fieldError(key);
    setErrors((prev) => {
      if (!msg) {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      }
      return { ...prev, [key]: msg };
    });
  }

  function validate(current: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (current === 1) {
      for (const key of ["full_name", "father_name", "phone", "guardian_phone", "cnic_number", "password"]) {
        const msg = fieldError(key);
        if (msg) e[key] = msg;
      }
    }
    if (current === 2) {
      for (const key of ["building", "room", "seat", "start_date"]) {
        const msg = fieldError(key);
        if (msg) e[key] = msg;
      }
    }
    if (current === 3) {
      for (const key of ["monthly_rent", "security_paid"]) {
        const msg = fieldError(key);
        if (msg) e[key] = msg;
      }
      for (const p of EXTRA_PRESETS) {
        if (extraOn[p] && !(Number(extraAmount[p]) > 0)) e[`extra_${p}`] = "Enter an amount above Rs 0.";
      }
      if (customExtra.trim() && !(Number(customAmount) > 0)) e.custom_amount = "Enter an amount above Rs 0.";
      if (!customExtra.trim() && Number(customAmount) > 0) e.custom_name = "Name the custom charge.";
    }
    return e;
  }

  function requestClose() {
    if (submitting) return;
    if (isDirty) setShowConfirm(true);
    else onClose();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    const errs = validate(step);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    if (step < 3) {
      setErrors({});
      setStep(step + 1);
      return;
    }
    const extras = EXTRA_PRESETS.filter((p) => extraOn[p] && Number(extraAmount[p]) > 0).map((p) => ({
      name: p,
      monthly_amount: Number(extraAmount[p]),
    }));
    if (customExtra.trim() && Number(customAmount) > 0) {
      extras.push({ name: customExtra.trim(), monthly_amount: Number(customAmount) });
    }
    setSubmitting(true);
    setWizardError("");
    try {
      await api("/api/v1/admin/residents", {
        method: "POST",
        auth: true,
        body: { ...form, seat_id: Number(seatId), extras },
      });
      toast.success(t.saved);
      onAdded();
      onClose();
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t.tryAgain;
      setWizardError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Modal
        title="Add resident"
        size="lg"
        variant="full"
        onClose={requestClose}
        footer={
          <div className="flex w-full flex-wrap justify-end gap-2">
            <Button variant="secondary" type="button" className="min-h-11" onClick={requestClose} disabled={submitting}>
              Cancel
            </Button>
            {step > 1 ? (
              <Button
                variant="secondary"
                type="button"
                className="min-h-11"
                onClick={() => setStep(step - 1)}
                disabled={submitting}
              >
                Back
              </Button>
            ) : null}
            <Button variant="primary" type="submit" form="add-resident-form" className="min-h-11" loading={submitting}>
              {step < 3 ? "Continue" : "Register resident"}
            </Button>
          </div>
        }
      >
        <ol className="mb-3 flex" aria-label="Registration progress">
          {WIZARD_STEPS.map((label, i) => {
            const n = i + 1;
            const done = n < step;
            const current = n === step;
            return (
              <li
                key={label}
                className="relative flex min-w-0 flex-1 flex-col items-center"
                aria-current={current ? "step" : undefined}
              >
                {i < WIZARD_STEPS.length - 1 ? (
                  <span
                    className={`absolute left-[calc(50%+1rem)] right-[calc(-50%+1rem)] top-4 h-0.5 -translate-y-1/2 rounded-full ${
                      step > n ? "bg-brand" : "bg-line"
                    }`}
                    aria-hidden
                  />
                ) : null}
                <span
                  className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold transition-colors ${
                    current
                      ? "bg-brand text-white"
                      : done
                        ? "bg-brand text-white"
                        : "border border-line bg-white text-muted"
                  }`}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden /> : n}
                </span>
                <span
                  className={`mt-1.5 hidden max-w-full truncate px-1 text-center text-[11px] font-medium sm:block ${
                    current || done ? "text-ink" : "text-muted"
                  }`}
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ol>

        {wizardError ? <ErrorBox message={wizardError} /> : null}

        <form id="add-resident-form" autoComplete="off" onSubmit={submit} noValidate>
          <div ref={stepRef} className="grid gap-3">
            {step === 1 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Full name"
                  required
                  value={form.full_name}
                  onChange={(e) => set("full_name", e.target.value)}
                  onBlur={() => validateField("full_name")}
                  error={errors.full_name}
                  placeholder="e.g. Muhammad Ali"
                />
                <Input
                  label="Father name"
                  required
                  value={form.father_name}
                  onChange={(e) => set("father_name", e.target.value)}
                  onBlur={() => validateField("father_name")}
                  error={errors.father_name}
                />
                <Input
                  label="Phone"
                  required
                  inputMode="tel"
                  value={form.phone}
                  onChange={(e) => set("phone", maskPhone(e.target.value))}
                  onBlur={() => validateField("phone")}
                  error={errors.phone}
                  helperText="Used for resident login"
                  placeholder="03XXXXXXXXX"
                />
                <Input
                  label="Guardian phone"
                  required
                  inputMode="tel"
                  value={form.guardian_phone}
                  onChange={(e) => set("guardian_phone", maskPhone(e.target.value))}
                  onBlur={() => validateField("guardian_phone")}
                  error={errors.guardian_phone}
                  placeholder="03XXXXXXXXX"
                />
                <Input
                  label="CNIC"
                  required
                  autoComplete="off"
                  inputMode="numeric"
                  value={form.cnic_number}
                  onChange={(e) => set("cnic_number", maskCnic(e.target.value))}
                  onBlur={() => validateField("cnic_number")}
                  error={errors.cnic_number}
                  placeholder="12345-1234567-1"
                />
                <Field label="Password" error={errors.password} hint="At least 6 characters">
                  <span className="relative block">
                    <input
                      className={`${inputCls} rounded-btn pr-11 ${
                        errors.password ? "border-danger focus:border-danger" : ""
                      }`}
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={form.password}
                      onChange={(e) => set("password", e.target.value)}
                      onBlur={() => validateField("password")}
                      aria-invalid={errors.password ? true : undefined}
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-btn p-1.5 text-muted hover:bg-page hover:text-ink"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
                    </button>
                  </span>
                </Field>
              </div>
            ) : null}

            {step === 2 ? (
              <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Select
                    label="Building"
                    required
                    value={buildingId}
                    onChange={(e) => {
                      setBuildingId(e.target.value);
                      setRoomId("");
                      setSeatId("");
                      clearError("building");
                      clearError("room");
                      clearError("seat");
                    }}
                    error={errors.building}
                    options={[
                      { value: "", label: "Pick a building" },
                      ...buildings.map((b) => ({ value: String(b.id), label: b.name })),
                    ]}
                  />
                  <Select
                    label="Room"
                    required
                    value={roomId}
                    disabled={!buildingId}
                    onChange={(e) => {
                      setRoomId(e.target.value);
                      setSeatId("");
                      clearError("room");
                      clearError("seat");
                      const picked = roomsForBuilding.find((r) => r.id === Number(e.target.value));
                      if (picked?.default_rent) set("monthly_rent", picked.default_rent);
                      else set("monthly_rent", defaults.default_monthly_rent);
                    }}
                    error={errors.room}
                    options={[
                      { value: "", label: buildingId ? "Pick a room" : "Pick a building first" },
                      ...roomsForBuilding.map((r) => ({
                        value: String(r.id),
                        label: `Room ${r.room_number} · ${r.room_type}`,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <p className="mb-1.5 text-sm font-semibold text-ink">Vacant seat</p>
                  {!roomId ? (
                    <p className="text-sm text-muted">Pick a room to see vacant seats.</p>
                  ) : vacantSeats.length === 0 ? (
                    <p className="text-sm text-muted">No vacant seats in this room.</p>
                  ) : (
                    <div className="flex flex-wrap gap-2" role="listbox" aria-label="Vacant seats">
                      {vacantSeats.map((s) => {
                        const selected = seatId === String(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            role="option"
                            aria-selected={selected}
                            onClick={() => {
                              setSeatId(String(s.id));
                              clearError("seat");
                            }}
                            className={`inline-flex h-10 items-center gap-1.5 rounded-card border px-3 text-sm font-semibold transition-colors ${
                              selected
                                ? "border-brand bg-active text-brand"
                                : "border-line bg-white text-ink hover:border-brand/40"
                            }`}
                          >
                            <BedSingle className="h-4 w-4" aria-hidden />
                            {s.seat_label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <p className={`mt-1 min-h-4 text-xs ${errors.seat ? "font-medium text-danger" : "text-muted"}`}>
                    {errors.seat ?? "\u00A0"}
                  </p>
                </div>

                <Input
                  label="Joining date"
                  required
                  type="date"
                  value={form.start_date}
                  onChange={(e) => set("start_date", e.target.value)}
                  onBlur={() => validateField("start_date")}
                  error={errors.start_date}
                  helperText="Rent is due 30 days after this date, then every 30 days."
                />
              </div>
            ) : null}

            {step === 3 ? (
              <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Monthly rent (Rs)"
                    required
                    type="number"
                    min={1}
                    value={form.monthly_rent}
                    onChange={(e) => set("monthly_rent", Number(e.target.value))}
                    onBlur={() => validateField("monthly_rent")}
                    error={errors.monthly_rent}
                  />
                  <Input
                    label="Security deposit paid (Rs)"
                    type="number"
                    min={0}
                    value={form.security_paid}
                    onChange={(e) => set("security_paid", Number(e.target.value))}
                    onBlur={() => validateField("security_paid")}
                    error={errors.security_paid}
                    helperText="One-time deposit, separate from monthly rent."
                  />
                </div>
                <div>
                  <p className="mb-1 text-sm font-semibold text-ink">
                    Additional charges <span className="font-normal text-muted">(optional)</span>
                  </p>
                  <p className="mb-2 text-xs text-muted">They apply from the first rent cycle.</p>
                  <div className="grid gap-2">
                    {EXTRA_PRESETS.map((p) => (
                      <div key={p} className="flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-ink">
                          <input
                            type="checkbox"
                            checked={!!extraOn[p]}
                            onChange={(e) => setExtraOn((o) => ({ ...o, [p]: e.target.checked }))}
                            className="h-4 w-4 accent-[#103D30]"
                          />
                          {p}
                        </label>
                        <input
                          className={`${inputCls} w-full min-w-0 sm:w-36 rounded-btn`}
                          type="number"
                          min={1}
                          placeholder="Rs/month"
                          disabled={!extraOn[p]}
                          value={extraAmount[p] ?? ""}
                          onChange={(e) => setExtraAmount((a) => ({ ...a, [p]: e.target.value }))}
                          aria-label={`${p} amount per month`}
                        />
                        {errors[`extra_${p}`] ? (
                          <span className="text-xs font-medium text-danger">{errors[`extra_${p}`]}</span>
                        ) : null}
                      </div>
                    ))}
                    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2.5">
                      <input
                        className={`${inputCls} w-full min-w-0 sm:w-36 rounded-btn`}
                        value={customExtra}
                        onChange={(e) => setCustomExtra(e.target.value)}
                        placeholder="Custom charge name"
                        aria-label="Custom charge name"
                      />
                      <input
                        className={`${inputCls} w-full min-w-0 sm:w-36 rounded-btn`}
                        type="number"
                        min={1}
                        value={customAmount}
                        onChange={(e) => setCustomAmount(e.target.value)}
                        placeholder="Rs/month"
                        aria-label="Custom charge amount per month"
                      />
                      {errors.custom_name || errors.custom_amount ? (
                        <span className="text-xs font-medium text-danger">
                          {errors.custom_name ?? errors.custom_amount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <Card className="border border-line bg-page p-4 shadow-none sm:p-4">
                  <h4 className="text-sm font-semibold text-ink">Monthly summary</h4>
                  <dl className="mt-2 grid gap-1.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-muted">Base rent</dt>
                      <dd className="font-semibold tabular-nums text-ink">{formatRs(Number(form.monthly_rent) || 0)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">Additional charges</dt>
                      <dd className="font-semibold tabular-nums text-ink">{formatRs(extrasSum)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-line pt-1.5">
                      <dt className="font-semibold text-ink">Total monthly rent</dt>
                      <dd className="font-semibold tabular-nums text-brand">{formatRs(monthlyTotal)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-muted">Security deposit (one-time)</dt>
                      <dd className="font-semibold tabular-nums text-ink">{formatRs(Number(form.security_paid) || 0)}</dd>
                    </div>
                  </dl>
                </Card>
              </div>
            ) : null}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={showConfirm}
        title="Discard this resident?"
        message="You have entered details that are not saved yet. Closing now will discard them."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => {
          setShowConfirm(false);
          onClose();
        }}
        onCancel={() => setShowConfirm(false)}
      />
    </>
  );
}
