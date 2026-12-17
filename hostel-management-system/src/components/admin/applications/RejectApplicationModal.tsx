"use client";

import { Button, ErrorBox, Input, Modal } from "@/components/ui";
import type { Application } from "./types";

export function RejectApplicationModal({
  application,
  reason,
  onReason,
  error,
  saving,
  onClose,
  onConfirm,
}: {
  application: Application;
  reason: string;
  onReason: (v: string) => void;
  error: string;
  saving: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal
      title={`Reject — ${application.full_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="destructive" loading={saving} onClick={onConfirm}>
            Reject application
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <p className="text-sm text-muted">
          No resident account or seat is created. The application and your reason are kept on record.
        </p>
        {error ? <ErrorBox message={error} /> : null}
        <Input
          label="Rejection reason"
          required
          placeholder="Why is this application being rejected?"
          value={reason}
          onChange={(e) => onReason(e.target.value)}
        />
      </div>
    </Modal>
  );
}
