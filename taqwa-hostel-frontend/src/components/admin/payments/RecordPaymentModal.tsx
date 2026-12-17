"use client";

import { CheckCircle2 } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import { Button, ErrorBox, Input, Loading, Modal, Select } from "@/components/ui";
import {
  DIGITAL_METHODS,
  METHODS,
  type LedgerCycle,
  type ResidentRow,
} from "./types";

export function RecordPaymentModal({
  done,
  residents,
  residentId,
  ledgerLoading,
  amount,
  method,
  methodDetail,
  txn,
  paymentDate,
  remarks,
  error,
  saving,
  openCycles,
  totalOutstanding,
  allocation,
  onClose,
  onResident,
  onAmount,
  onMethod,
  onMethodDetail,
  onTxn,
  onPaymentDate,
  onRemarks,
  onSubmit,
}: {
  done: { reference: string }[] | null;
  residents: ResidentRow[];
  residentId: string;
  ledgerLoading: boolean;
  amount: string;
  method: string;
  methodDetail: string;
  txn: string;
  paymentDate: string;
  remarks: string;
  error: string;
  saving: boolean;
  openCycles: LedgerCycle[];
  totalOutstanding: number;
  allocation: { cycle: LedgerCycle; amount: number }[];
  onClose: () => void;
  onResident: (id: string) => void;
  onAmount: (v: string) => void;
  onMethod: (v: string) => void;
  onMethodDetail: (v: string) => void;
  onTxn: (v: string) => void;
  onPaymentDate: (v: string) => void;
  onRemarks: (v: string) => void;
  onSubmit: () => void;
}) {
  const amountNum = Number(amount) || 0;

  return (
    <Modal
      title="Record payment"
      size="lg"
      variant="full"
      onClose={onClose}
      footer={
        done ? (
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={onSubmit}
              loading={saving}
              disabled={!residentId || amountNum <= 0}
            >
              Record payment
            </Button>
          </>
        )
      }
    >
      {done ? (
        <div className="grid gap-3">
          <p className="flex items-start gap-2 text-sm font-semibold text-brand">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
            Payment recorded and approved.
          </p>
          {done.map((p) => (
            <p key={p.reference} className="text-sm text-muted">
              Receipt {p.reference} is ready in the payments list.
            </p>
          ))}
        </div>
      ) : (
        <div className="grid gap-3">
          <Select
            label="Resident"
            value={residentId}
            onChange={(e) => onResident(e.target.value)}
            options={[
              { value: "", label: "Choose a resident…" },
              ...residents.map((r) => ({ value: String(r.id), label: `${r.full_name} · ${r.phone}` })),
            ]}
          />
          {ledgerLoading ? <Loading label="Loading outstanding…" /> : null}
          {residentId && !ledgerLoading ? (
            <div className="rounded-card border border-line px-3 py-2.5 text-sm">
              <p className="text-ink">
                Total outstanding: <strong className="tabular-nums">{formatRs(totalOutstanding)}</strong>
                {openCycles.length > 1 ? ` across ${openCycles.length} open cycles` : ""}
              </p>
              {openCycles.length === 0 ? (
                <p className="mt-1 text-muted">This resident has no outstanding rent.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-muted">
                  {openCycles.map((c) => (
                    <li key={c.id}>
                      {formatDate(c.start_date)} – {formatDate(c.due_date)} · {formatRs(c.remaining)} outstanding
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
          <Input
            label="Amount (Rs)"
            required
            type="number"
            min={1}
            max={totalOutstanding || undefined}
            value={amount}
            onChange={(e) => onAmount(e.target.value)}
            helperText={
              totalOutstanding > 0
                ? `Up to ${formatRs(totalOutstanding)}. Split across open cycles, oldest first.`
                : undefined
            }
          />
          {allocation.length > 0 ? (
            <div className="rounded-card border border-line px-3 py-2.5 text-sm">
              <p className="mb-1 font-semibold text-ink">Allocation</p>
              <ul className="space-y-1 text-muted">
                {allocation.map((a) => (
                  <li key={a.cycle.id}>
                    {formatDate(a.cycle.start_date)} – {formatDate(a.cycle.due_date)}: {formatRs(a.amount)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-ink">
                Remaining after: <strong className="tabular-nums">{formatRs(totalOutstanding - amountNum)}</strong>
              </p>
            </div>
          ) : null}
          <Select
            label="Payment method"
            value={method}
            onChange={(e) => onMethod(e.target.value)}
            options={METHODS.map((m) => ({ value: m, label: m }))}
          />
          {method === "Other" ? (
            <Input
              label="Method description (required)"
              value={methodDetail}
              onChange={(e) => onMethodDetail(e.target.value)}
              placeholder="How was it paid?"
            />
          ) : null}
          <Input
            label={
              DIGITAL_METHODS.includes(method)
                ? "Transaction reference (required)"
                : "Transaction reference (optional)"
            }
            value={txn}
            onChange={(e) => onTxn(e.target.value)}
            placeholder={
              DIGITAL_METHODS.includes(method)
                ? "Bank / JazzCash / Easypaisa transaction id"
                : "Transaction id, if any"
            }
          />
          <Input
            label="Payment date"
            type="date"
            value={paymentDate}
            onChange={(e) => onPaymentDate(e.target.value)}
          />
          <Input
            label="Remarks (optional)"
            value={remarks}
            onChange={(e) => onRemarks(e.target.value)}
            placeholder="Anything to remember about this payment"
          />
          {error ? <ErrorBox message={error} /> : null}
        </div>
      )}
    </Modal>
  );
}
