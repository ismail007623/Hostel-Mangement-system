"use client";

import { useState, type FormEvent } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, ApiError, formatRs } from "@/lib/api";
import { Button, ConfirmDialog, ErrorBox, Input, Select, Toggle } from "@/components/ui";
import { DetailRow } from "@/components/responsive/DetailRow";
import { EXTRA_PRESETS, extrasTotal, type ExtraCharge } from "@/components/ExtraCharges";

export function ResidentRentTab({
  residentId,
  baseRent,
  extras,
  onChanged,
}: {
  residentId: number;
  baseRent: number;
  extras: ExtraCharge[];
  onChanged: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [preset, setPreset] = useState("AC");
  const [customName, setCustomName] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [removing, setRemoving] = useState<ExtraCharge | null>(null);
  const [removingBusy, setRemovingBusy] = useState(false);

  const activeTotal = extrasTotal(extras);
  const monthlyTotal = baseRent + activeTotal;

  async function add(e: FormEvent) {
    e.preventDefault();
    setError("");
    const name = preset === "Custom" ? customName.trim() : preset;
    if (!name || !amount || !(Number(amount) > 0)) {
      setError("Enter a charge name and amount above Rs 0.");
      return;
    }
    try {
      await api(`/api/v1/admin/residents/${residentId}/extras`, {
        method: "POST",
        auth: true,
        body: { name, monthly_amount: Number(amount) },
      });
      setCustomName("");
      setAmount("");
      setShowAdd(false);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    }
  }

  async function toggle(charge: ExtraCharge) {
    setBusyId(charge.id);
    setError("");
    try {
      await api(`/api/v1/admin/residents/${residentId}/extras/${charge.id}/toggle`, {
        method: "POST",
        auth: true,
        body: { is_active: !charge.is_active },
      });
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setRemovingBusy(true);
    setError("");
    try {
      await api(`/api/v1/admin/residents/${residentId}/extras/${removing.id}`, {
        method: "DELETE",
        auth: true,
      });
      setRemoving(null);
      onChanged();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
    } finally {
      setRemovingBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <section aria-label="Rent breakdown">
        <h4 className="mb-1 text-sm font-semibold text-ink">Rent breakdown</h4>
        <dl>
          <DetailRow label="Base rent" value={formatRs(baseRent)} />
          <DetailRow label="Active extras" value={formatRs(activeTotal)} />
          <DetailRow label="Monthly total" value={<span className="text-brand">{formatRs(monthlyTotal)}</span>} emphasize />
        </dl>
        <p className="mt-2 text-xs text-muted">Changes apply from the next rent cycle.</p>
      </section>

      {error ? <ErrorBox message={error} /> : null}

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-ink">Extra charges</h4>
          {!showAdd ? (
            <Button variant="secondary" className="h-11 px-3 text-xs sm:h-9" icon={Plus} onClick={() => setShowAdd(true)}>
              Add Extra
            </Button>
          ) : null}
        </div>

        <ul className="grid gap-2">
          {extras.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-3 rounded-lg border border-line bg-white px-3 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <p className="break-words text-sm font-semibold text-ink">{c.name}</p>
                <p className="text-xs tabular-nums text-muted">{formatRs(c.monthly_amount)}/mo</p>
              </div>
              <Toggle
                label={`${c.is_active ? "Deactivate" : "Activate"} ${c.name}`}
                checked={c.is_active}
                disabled={busyId === c.id}
                onChange={() => void toggle(c)}
              />
              <button
                type="button"
                aria-label={`Remove ${c.name}`}
                onClick={() => setRemoving(c)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-btn text-danger hover:bg-red-50 sm:h-9 sm:w-9"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
              </button>
            </li>
          ))}
          {extras.length === 0 ? (
            <li className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-sm text-muted">
              No extra charges yet.
            </li>
          ) : null}
        </ul>

        {showAdd ? (
          <form onSubmit={add} className="mt-3 grid gap-3 rounded-card border border-line bg-white p-3 sm:grid-cols-2">
            <Select
              label="Charge"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
              options={[
                ...EXTRA_PRESETS.map((p) => ({ value: p, label: p })),
                { value: "Custom", label: "Custom…" },
              ]}
            />
            {preset === "Custom" ? (
              <Input
                label="Custom name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g. Heater"
                required
              />
            ) : (
              <Input
                label="Amount (Rs/month)"
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 3000"
              />
            )}
            {preset === "Custom" ? (
              <Input
                label="Amount (Rs/month)"
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 3000"
              />
            ) : null}
            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" className="h-11">
                Save extra
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="h-11"
                onClick={() => {
                  setShowAdd(false);
                  setError("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : null}
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={removing ? `Remove ${removing.name}?` : "Remove extra?"}
        message="This extra charge will be removed. The change applies from the next rent cycle."
        confirmLabel="Remove"
        onConfirm={() => void confirmRemove()}
        onCancel={() => setRemoving(null)}
        loading={removingBusy}
      />
    </div>
  );
}
