"use client";

import { MessageCircle } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { reminderText, type OverviewRow } from "./types";

export function WhatsAppReminderModal({
  row,
  onClose,
}: {
  row: OverviewRow;
  onClose: () => void;
}) {
  return (
    <Modal
      title={`WhatsApp reminder — ${row.full_name}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {row.whatsapp_url ? (
            <a
              href={row.whatsapp_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
              Open WhatsApp
            </a>
          ) : null}
        </>
      }
    >
      <p className="text-sm text-muted">
        Review the message, then open WhatsApp to send it yourself. Nothing is sent automatically.
      </p>
      <div className="mt-3 rounded-card border border-line bg-page px-3 py-2.5 text-sm whitespace-pre-wrap text-ink">
        {reminderText(row)}
      </div>
    </Modal>
  );
}
