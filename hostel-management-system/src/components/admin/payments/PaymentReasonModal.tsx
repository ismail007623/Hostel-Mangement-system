"use client";

import { formatRs } from "@/lib/api";
import { Button, Input, Modal } from "@/components/ui";
import type { Payment } from "./types";

export function PaymentReasonModal({
  mode,
  payment,
  reason,
  onReason,
  saving,
  onClose,
  onConfirm,
}: {
  mode: "reject" | "reverse";
  payment: Payment;
  reason: string;
  onReason: (v: string) => void;
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const isReject = mode === "reject";
  return (
    <Modal
      title={isReject ? "Reject payment" : "Reverse payment"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={reason.trim().length < 3}
            loading={saving}
            onClick={onConfirm}
          >
            {isReject ? "Reject payment" : "Reverse payment"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-sm text-muted">
          {isReject
            ? `Reject ${formatRs(payment.amount)} from ${payment.full_name}? The payment stays in history and the rent cycle is unchanged.`
            : `Reverse ${formatRs(payment.amount)} from ${payment.full_name}? The original payment is kept as reversed, the rent balance is restored, and this cannot be undone.`}
        </p>
        <Input
          label="Reason (required)"
          value={reason}
          onChange={(e) => onReason(e.target.value)}
          placeholder={isReject ? "Why is this payment rejected?" : "Why is this payment reversed?"}
        />
      </div>
    </Modal>
  );
}
