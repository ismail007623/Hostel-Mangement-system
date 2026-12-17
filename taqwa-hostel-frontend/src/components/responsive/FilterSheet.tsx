"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui";

export function FilterSheet({
  open,
  title,
  children,
  onClose,
  onApply,
  onReset,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  onApply: () => void;
  onReset: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close filters" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-modal">
        <div className="flex shrink-0 items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-btn text-ink hover:bg-page"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        <div className="flex shrink-0 gap-2 border-t border-line px-4 py-3">
          <Button variant="secondary" className="h-11 flex-1" onClick={onReset}>
            Reset
          </Button>
          <Button variant="primary" className="h-11 flex-1" onClick={onApply}>
            Apply
          </Button>
        </div>
      </div>
    </div>
  );
}
