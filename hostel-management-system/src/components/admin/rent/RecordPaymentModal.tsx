"use client";

import { formatDate, formatRs } from "@/lib/api";
import { Button, ErrorBox, Input, Modal, Select } from "@/components/ui";
import type { OverviewRow } from "./types";
import { ProofUploadField } from "@/components/admin/payments/ProofUploadField";

export function RecordPaymentModal({
  row,
  cycleId,
  amount,
  method,
  paymentDate,
  proofFile,
  error,
  saving,
  onCycleId,
  onAmount,
  onMethod,
  onPaymentDate,
  onProofFile,
  onClose,
  onSubmit,
}: {
  row: OverviewRow;
  cycleId: number | "";
  amount: string;
  method: string;
  paymentDate: string;
  proofFile: File | null;
  error: string;
  saving: boolean;
  onCycleId: (id: number | "", remaining?: number) => void;
  onAmount: (v: string) => void;
  onMethod: (v: string) => void;
  onPaymentDate: (v: string) => void;
  onProofFile: (f: File | null) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const openCycles = row.cycles.filter((c) => c.remaining > 0);
  const selected = openCycles.find((c) => c.id === cycleId);

  return (
    <Modal
      title={`Record payment — ${row.full_name}`}
      variant="full"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" className="min-h-11" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            className="min-h-11"
            loading={saving}
            disabled={!cycleId || !amount}
            onClick={onSubmit}
          >
            Record payment
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-sm text-muted">
          For money received in hand. Recorded as approved immediately and updates the rent cycle.
        </p>
        {selected ? (
          <div className="rounded-card border border-line px-3 py-2.5 text-sm">
            <p className="font-semibold text-ink">
              Remaining: <span className="tabular-nums text-warning">{formatRs(selected.remaining)}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted">
              {formatDate(selected.start_date)} – {formatDate(selected.due_date)}
            </p>
          </div>
        ) : null}
        {error ? <ErrorBox message={error} /> : null}
        <Select
          label="Rent cycle"
          value={cycleId === "" ? "" : String(cycleId)}
          onChange={(e) => {
            const id = e.target.value === "" ? "" : Number(e.target.value);
            const c = openCycles.find((x) => x.id === id);
            onCycleId(id, c?.remaining);
          }}
          options={
            openCycles.length === 0
              ? [{ value: "", label: "No open cycles" }]
              : openCycles.map((c) => ({
                  value: String(c.id),
                  label: `${formatDate(c.start_date)} – ${formatDate(c.due_date)} · ${formatRs(c.remaining)} due`,
                }))
          }
        />
        <Input
          label="Amount (Rs)"
          type="number"
          min={1}
          required
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
        />
        <Select
          label="Method"
          value={method}
          onChange={(e) => onMethod(e.target.value)}
          options={[
            { value: "Cash", label: "Cash" },
            { value: "JazzCash", label: "JazzCash" },
            { value: "Easypaisa", label: "Easypaisa" },
            { value: "Bank", label: "Bank" },
          ]}
        />
        <ProofUploadField method={method} file={proofFile} onFile={onProofFile} />
        <Input
          label="Payment date"
          type="date"
          value={paymentDate}
          onChange={(e) => onPaymentDate(e.target.value)}
        />
      </div>
    </Modal>
  );
}
