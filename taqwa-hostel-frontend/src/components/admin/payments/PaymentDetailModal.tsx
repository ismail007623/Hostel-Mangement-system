"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BedSingle,
  Building2,
  Calendar,
  CheckCircle2,
  Copy,
  FileImage,
  Hash,
  MoreVertical,
  Phone,
  ReceiptText,
  RefreshCw,
  User,
  Wallet,
} from "lucide-react";
import { formatDate, formatRs } from "@/lib/api";
import {
  Button,
  DropdownMenu,
  DropdownMenuItem,
  IconButton,
  Loading,
  Modal,
  useToast,
} from "@/components/ui";
import type { Payment } from "./types";

function statusMessage(status: string): string {
  if (status === "approved") return "Payment received successfully";
  if (status === "pending") return "Awaiting admin verification";
  if (status === "rejected") return "Payment was rejected";
  if (status === "reversed") return "Payment was reversed";
  return "Payment details";
}

function statusPillLabel(status: string): string {
  return status.replace(/^\w/, (c) => c.toUpperCase());
}

/** SS desired: icon · label (left) · value (right) on one row */
function IconRow({
  icon: Icon,
  label,
  value,
  trailing,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  trailing?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 border-b border-line py-3.5 last:border-b-0">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-active text-brand">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <p className="shrink-0 text-sm text-muted">{label}</p>
      <div className="min-w-0 flex-1 text-end text-sm font-semibold text-ink">{value}</div>
      {trailing}
    </div>
  );
}

export function PaymentDetailModal({
  payment,
  loading,
  onClose,
  onApprove,
  onReject,
  onReceipt,
  onReverse,
}: {
  payment: Payment;
  loading: boolean;
  onClose: () => void;
  onApprove: () => void;
  onReject: () => void;
  onReceipt: () => void;
  onReverse: () => void;
}) {
  const { success, error } = useToast();
  const roomLine = [
    payment.room_number ? `Room ${payment.room_number}` : null,
    payment.seat_label ? `Seat ${payment.seat_label.replace(/^Seat\s*/i, "")}` : null,
  ]
    .filter(Boolean)
    .join(" - ");

  async function copyRef() {
    if (!payment.reference) return;
    try {
      await navigator.clipboard.writeText(payment.reference);
      success("Reference copied");
    } catch {
      error("Could not copy reference");
    }
  }

  const pillTone =
    payment.status === "approved"
      ? "bg-brand text-white"
      : payment.status === "pending"
        ? "bg-warning text-white"
        : "bg-danger text-white";

  return (
    <Modal
      title="Payment Details"
      size="lg"
      variant="full"
      closeAffordance="back"
      onClose={onClose}
      footerClassName="!p-3 sm:!px-5 sm:!py-4"
      headerActions={
        <DropdownMenu
          label="Payment actions"
          trigger={<IconButton label="More actions" icon={MoreVertical} className="h-11 w-11 sm:h-9 sm:w-9" />}
        >
          {payment.status === "pending" ? (
            <>
              <DropdownMenuItem onSelect={onApprove}>Approve</DropdownMenuItem>
              <DropdownMenuItem danger onSelect={onReject}>
                Reject
              </DropdownMenuItem>
            </>
          ) : null}
          {payment.status === "approved" ? (
            <DropdownMenuItem danger onSelect={onReverse}>
              Reverse payment
            </DropdownMenuItem>
          ) : null}
          {payment.status === "approved" || payment.status === "reversed" ? (
            <DropdownMenuItem icon={ReceiptText} onSelect={onReceipt}>
              Download receipt
            </DropdownMenuItem>
          ) : null}
        </DropdownMenu>
      }
      footer={
        <div className="flex w-full flex-col gap-2">
          {payment.status === "pending" ? (
            <>
              <Button variant="primary" className="min-h-11 w-full" onClick={onApprove}>
                Approve
              </Button>
              <Button variant="destructive" className="min-h-11 w-full" onClick={onReject}>
                Reject
              </Button>
            </>
          ) : (
            <>
              {(payment.status === "approved" || payment.status === "reversed") && (
                <Button variant="primary" icon={ReceiptText} className="min-h-11 w-full" onClick={onReceipt}>
                  Download Receipt
                </Button>
              )}
              {payment.status === "approved" ? (
                <Button
                  variant="secondary"
                  icon={RefreshCw}
                  className="min-h-11 w-full border-brand text-brand"
                  onClick={onReverse}
                >
                  Change Status
                </Button>
              ) : null}
            </>
          )}
        </div>
      }
    >
      {loading ? <Loading label="Refreshing proof…" /> : null}

      <div className="grid gap-4">
        {/* Desired hero: green Approved pill + amount + success line */}
        <div className="flex flex-col items-center px-2 pb-1 pt-2 text-center">
          <span className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-sm ${pillTone}`}>
            {payment.status === "approved" ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> : null}
            {statusPillLabel(payment.status)}
          </span>
          <p className="text-[2rem] font-bold leading-none tabular-nums tracking-tight text-ink">
            {formatRs(payment.amount)}
          </p>
          <p className="mt-2 text-sm text-muted">{statusMessage(payment.status)}</p>
        </div>

        <section className="rounded-2xl border border-line bg-white px-3.5 shadow-sm">
          <IconRow
            icon={Hash}
            label="Reference No."
            value={
              <span className="inline-flex items-center justify-end gap-1.5">
                <span className="break-all">{payment.reference ?? "—"}</span>
              </span>
            }
            trailing={
              payment.reference ? (
                <button
                  type="button"
                  onClick={() => void copyRef()}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-page hover:text-brand"
                  aria-label="Copy reference"
                >
                  <Copy className="h-4 w-4" />
                </button>
              ) : null
            }
          />
          <IconRow icon={User} label="Resident" value={payment.full_name} />
          <IconRow icon={Phone} label="Phone" value={payment.phone} />
          <IconRow icon={BedSingle} label="Room" value={roomLine || "—"} />
          <IconRow icon={Building2} label="Building" value={payment.building_name ?? "—"} />
          <IconRow
            icon={Wallet}
            label="Method"
            value={`${payment.method}${payment.method_detail ? ` (${payment.method_detail})` : ""}`}
          />
          <IconRow icon={Calendar} label="Date" value={formatDate(payment.payment_date)} />
          <IconRow
            icon={FileImage}
            label="Proof"
            value={
              payment.has_proof && payment.screenshot_url ? (
                <Image
                  src={
                    payment.screenshot_url.startsWith("/")
                      ? payment.screenshot_url
                      : `/${payment.screenshot_url}`
                  }
                  alt={`Payment proof from ${payment.full_name}`}
                  width={160}
                  height={100}
                  className="ml-auto max-h-20 rounded-lg border border-line object-contain"
                />
              ) : (
                "No Proof"
              )
            }
          />
        </section>

        {/* Extra admin fields — desktop only so mobile matches desired SS */}
        {(payment.cycle ||
          payment.balance_after !== null ||
          payment.remarks ||
          payment.reviewed_by ||
          payment.reject_reason ||
          payment.status === "reversed") && (
          <section className="hidden rounded-2xl border border-line bg-white px-3.5 shadow-sm sm:block">
            {payment.cycle ? (
              <IconRow
                icon={Calendar}
                label="Billing cycle"
                value={`${formatDate(payment.cycle.start_date)} – ${formatDate(payment.cycle.due_date)} · outstanding ${formatRs(payment.cycle.remaining)}`}
              />
            ) : null}
            {payment.balance_after !== null ? (
              <IconRow icon={Wallet} label="Balance after" value={formatRs(payment.balance_after)} />
            ) : null}
            {payment.remarks ? <IconRow icon={Hash} label="Remarks" value={payment.remarks} /> : null}
            {payment.reviewed_by ? (
              <IconRow
                icon={User}
                label="Reviewed by"
                value={`${payment.reviewed_by}${payment.reviewed_at ? ` · ${formatDate(payment.reviewed_at)}` : ""}`}
              />
            ) : null}
            {payment.reject_reason ? (
              <IconRow icon={Hash} label="Rejection reason" value={payment.reject_reason} />
            ) : null}
            {payment.status === "reversed" ? (
              <IconRow
                icon={RefreshCw}
                label="Reversal"
                value={`${payment.reversed_by ? `By ${payment.reversed_by}` : "Reversed"}${
                  payment.reversed_at ? ` · ${formatDate(payment.reversed_at)}` : ""
                }${payment.reversal_reason ? ` · ${payment.reversal_reason}` : ""}`}
              />
            ) : null}
          </section>
        )}
      </div>
    </Modal>
  );
}
