"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle2, ChevronDown, Search } from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import { Button, ErrorBox, Input, Loading, Modal, Select, inputCls } from "@/components/ui";
import { ProofUploadField } from "./ProofUploadField";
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
  proofFile,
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
  onProofFile,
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
  proofFile: File | null;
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
  onProofFile: (f: File | null) => void;
  onSubmit: () => void;
}) {
  const amountNum = Number(amount) || 0;

  // Searchable resident combobox: type to filter by name/phone/room,
  // so 100 residents stay usable (a plain dropdown does not).
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const comboRef = useRef<HTMLDivElement>(null);
  const selectedResident = residents.find((r) => String(r.id) === residentId) ?? null;
  const residentLabel = (r: ResidentRow) =>
    `${r.full_name} · ${r.phone}${r.room_number ? ` · Room ${r.room_number}` : ""}`;
  const filteredResidents = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return residents;
    return residents.filter((r) =>
      `${r.full_name} ${r.phone} ${r.room_number ?? ""} ${r.seat_label ?? ""}`.toLowerCase().includes(q),
    );
  }, [residents, query]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (comboRef.current && !comboRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  function pickResident(r: ResidentRow) {
    onResident(String(r.id));
    setQuery("");
    setOpen(false);
  }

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
          <div ref={comboRef} className="relative">
            <label htmlFor="record-resident-search" className="mb-1 block text-sm font-semibold text-ink">
              Resident
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <input
                id="record-resident-search"
                className={`${inputCls} pl-9 pr-9`}
                role="combobox"
                aria-expanded={open}
                aria-controls="record-resident-listbox"
                aria-autocomplete="list"
                autoComplete="off"
                placeholder="Type name, phone or room…"
                value={open ? query : selectedResident ? residentLabel(selectedResident) : query}
                onFocus={() => {
                  setOpen(true);
                  setQuery("");
                  setHighlight(0);
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setOpen(true);
                  setHighlight(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                    e.preventDefault();
                    setOpen(true);
                    setHighlight((h) =>
                      filteredResidents.length === 0
                        ? 0
                        : (h + (e.key === "ArrowDown" ? 1 : -1) + filteredResidents.length) %
                          filteredResidents.length,
                    );
                  } else if (e.key === "Enter" && open && filteredResidents[highlight]) {
                    e.preventDefault();
                    pickResident(filteredResidents[highlight]);
                  } else if (e.key === "Escape") {
                    setOpen(false);
                  }
                }}
              />
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            </div>
            {open ? (
              <ul
                id="record-resident-listbox"
                role="listbox"
                aria-label="Residents"
                className="absolute left-0 right-0 top-full z-[70] mt-1.5 max-h-60 overflow-y-auto rounded-card border border-line bg-white py-1.5 shadow-card"
              >
                {filteredResidents.length === 0 ? (
                  <li className="px-3 py-2.5 text-sm text-muted">No resident matches “{query}”.</li>
                ) : (
                  filteredResidents.map((r, i) => (
                    <li key={r.id} role="presentation">
                      <button
                        type="button"
                        role="option"
                        aria-selected={String(r.id) === residentId}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickResident(r)}
                        onMouseEnter={() => setHighlight(i)}
                        className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm font-medium ${
                          i === highlight ? "bg-active text-brand" : "text-ink hover:bg-page"
                        }`}
                      >
                        <span className="min-w-0 truncate">{residentLabel(r)}</span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            ) : null}
            <span className="mt-1 block min-h-4 text-xs text-muted">
              {residents.length} resident{residents.length === 1 ? "" : "s"} — start typing to filter.
            </span>
          </div>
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
          <ProofUploadField method={method} file={proofFile} onFile={onProofFile} />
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
