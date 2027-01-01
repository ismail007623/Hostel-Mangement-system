"use client";

import { type FormEvent } from "react";
import { Check, Copy, Link2, MessageCircle, Plus, RefreshCw, Trash2 } from "lucide-react";
import { formatDate } from "@/lib/api";
import { Button, ErrorBox, Input, Loading, Modal } from "@/components/ui";
import { maskPhone, type Invite } from "./types";
import { isValidPhone, PHONE_MESSAGE } from "@/lib/phone";

export function InviteResidentModal({
  phone,
  onPhone,
  phoneError,
  link,
  createdAt,
  expiresAt,
  error,
  saving,
  copied,
  invites,
  invitesLoading,
  inviteBusy,
  onClose,
  onSubmit,
  onCopy,
  onCreateAnother,
  onRegenerate,
  onRevoke,
}: {
  phone: string;
  onPhone: (v: string) => void;
  phoneError?: string;
  link: string;
  createdAt: string;
  expiresAt: string;
  error: string;
  saving: boolean;
  copied: boolean;
  invites: Invite[];
  invitesLoading: boolean;
  inviteBusy: number | null;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  onCopy: () => void;
  onCreateAnother: () => void;
  onRegenerate: (id: number) => void;
  onRevoke: (id: number) => void;
}) {
  const fullLink = link
    ? link.startsWith("http")
      ? link
      : `${typeof window !== "undefined" ? window.location.origin : ""}${link}`
    : "";
  const waShareHref = fullLink
    ? `https://wa.me/?text=${encodeURIComponent(`Your hostel invite link: ${fullLink}`)}`
    : "";

  return (
    <Modal
      title="Invite resident"
      variant="sheet"
      size="lg"
      onClose={onClose}
      footer={
        link ? (
          <Button variant="secondary" onClick={onClose}>
            Done
          </Button>
        ) : (
          <>
            <Button variant="secondary" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" form="invite-resident-form" loading={saving} icon={Plus}>
              Create invite link
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-4">
        <p className="text-sm text-muted">
          Create a one-time link (expires in 7 days) and share it on WhatsApp. Login starts only after approval.
        </p>
        {error ? <ErrorBox message={error} /> : null}

        {link ? (
          <div className="grid gap-3">
            <div className="flex items-stretch overflow-hidden rounded-card border border-line bg-page focus-within:border-brand/50">
              <span className="flex shrink-0 items-center ps-3 text-brand">
                <Link2 className="h-4 w-4" aria-hidden />
              </span>
              <p
                className="min-w-0 flex-1 truncate px-2 py-2.5 text-sm font-medium text-ink"
                title={fullLink}
              >
                {fullLink}
              </p>
              <button
                type="button"
                onClick={onCopy}
                className="inline-flex shrink-0 items-center gap-1.5 border-s border-line bg-white px-3 text-sm font-semibold text-brand transition hover:bg-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <p className="text-xs text-muted">
              {createdAt ? <>Created {formatDate(createdAt)}</> : null}
              {createdAt && expiresAt ? " · " : null}
              {expiresAt ? (
                <span className="font-semibold text-ink">Expires {formatDate(expiresAt)}</span>
              ) : null}
            </p>
            <div className="flex flex-wrap gap-2">
              <a
                href={waShareHref}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-11 items-center justify-center gap-2 rounded-btn bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-800"
              >
                <MessageCircle className="h-4 w-4" aria-hidden />
                Share on WhatsApp
              </a>
              <Button variant="tertiary" onClick={onCreateAnother}>
                Create another
              </Button>
            </div>
          </div>
        ) : (
          <form id="invite-resident-form" onSubmit={onSubmit} className="grid gap-1" noValidate>
            <Input
              label="Phone number"
              required
              inputMode="tel"
              placeholder="03001234567 or +923001234567"
              value={phone}
              onChange={(e) => onPhone(maskPhone(e.target.value))}
              error={phoneError}
              helperText="Used to match the applicant when they open the link"
            />
          </form>
        )}

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Active invites</p>
          {invitesLoading ? (
            <Loading label="Loading invites…" />
          ) : invites.length === 0 ? (
            <p className="text-sm text-muted">No unused invite links right now.</p>
          ) : (
            <ul className="grid gap-2">
              {invites.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line px-3 py-2"
                >
                  <span className="text-sm font-medium text-ink">
                    {inv.phone}
                    <span className="block text-xs font-normal text-muted">
                      Created {formatDate(inv.created_at)} · expires {formatDate(inv.expires_at)}
                    </span>
                  </span>
                  <span className="flex gap-2">
                    <Button
                      variant="secondary"
                      icon={RefreshCw}
                      disabled={inviteBusy === inv.id}
                      loading={inviteBusy === inv.id}
                      onClick={() => onRegenerate(inv.id)}
                    >
                      Regenerate
                    </Button>
                    <Button
                      variant="secondary"
                      icon={Trash2}
                      disabled={inviteBusy === inv.id}
                      onClick={() => onRevoke(inv.id)}
                    >
                      Revoke
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function validateInvitePhone(phone: string): string {
  if (!isValidPhone(phone)) return PHONE_MESSAGE;
  return "";
}
