"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronDown } from "lucide-react";
import { formatDate } from "@/lib/api";
import { inputCls } from "@/components/ui";

export function DateRangeControl({
  from,
  to,
  onFrom,
  onTo,
  className = "",
}: {
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-11 w-full items-center gap-2 rounded-lg border border-line bg-white px-3 text-left text-sm font-medium text-ink hover:border-brand/40"
      >
        <Calendar className="h-4 w-4 shrink-0 text-brand" aria-hidden />
        <span className="min-w-0 flex-1 truncate">
          {formatDate(from)} – {formatDate(to)}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 z-30 mt-1.5 min-w-[16rem] rounded-card border border-line bg-white p-3 shadow-card sm:left-auto sm:right-0">
          <div className="grid gap-2">
            <label className="grid gap-1 text-xs font-semibold text-ink">
              From
              <input type="date" value={from} onChange={(e) => onFrom(e.target.value)} className={inputCls} />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-ink">
              To
              <input type="date" value={to} onChange={(e) => onTo(e.target.value)} className={inputCls} />
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}
