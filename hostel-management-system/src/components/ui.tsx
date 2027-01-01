"use client";

/**
 * Shared UI primitives — Taqwa frontend redesign (foundation).
 * All components use the new tokens (brand #103D30, active #E8F2EC,
 * page #F7F8FA, line #E2E8E5, ink #172B25, muted #64748B,
 * success #28805A, warning #B78119, danger #DC2626) and Lucide icons
 * (no emoji). Buttons are 40-44px high, radius 8px; inputs 44px;
 * cards radius 12px, padding 20-24px; modals radius 16px.
 * Only the primary button is visually dominant.
 */

import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ChangeEvent } from "react";

/* ------------------------------------------------------------------ */
/* Card                                                                */
/* ------------------------------------------------------------------ */

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-card border border-line bg-white p-5 shadow-card sm:p-6 ${className}`}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* SectionTitle — page heading (28-30px semibold)                     */
/* ------------------------------------------------------------------ */

export function SectionTitle({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow: string;
  title: string;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-start gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-success">{eyebrow}</p>
        <h2 className="mt-1 text-[28px] font-semibold leading-tight text-ink sm:text-[30px]">{title}</h2>
        {sub ? <p className="mt-2 max-w-2xl text-sm text-muted">{sub}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* StatusBadge / StatusPill (kept name — pages import StatusPill)     */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<string, string> = {
  paid: "bg-active text-brand",
  approved: "bg-active text-brand",
  active: "bg-active text-brand",
  vacant: "bg-active text-brand",
  due: "bg-amber-50 text-warning",
  due_soon: "bg-amber-50 text-warning",
  pending: "bg-amber-50 text-warning",
  partial: "bg-amber-50 text-warning",
  on_notice: "bg-amber-50 text-warning",
  reversed: "bg-slate-100 text-muted",
  upcoming: "bg-slate-100 text-muted",
  checked_out: "bg-slate-100 text-muted",
  overdue: "bg-red-50 text-danger",
  rejected: "bg-red-50 text-danger",
  inactive: "bg-slate-100 text-muted",
  occupied: "bg-slate-100 text-muted",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
  const cls = STATUS_STYLES[status] ?? "bg-slate-100 text-muted";
  return (
    <span className={`inline-block rounded-md px-2.5 py-1 text-xs font-semibold ${cls}`}>
      {label ?? status.replaceAll("_", " ")}
    </span>
  );
}

/** Backwards-compatible name — existing pages import `StatusPill`. */
export const StatusPill = StatusBadge;

/* ------------------------------------------------------------------ */
/* Loading / ErrorBox                                                  */
/* ------------------------------------------------------------------ */

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
      {label}
    </p>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-card border border-red-200 bg-red-50 p-4 text-sm font-semibold text-danger"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Field + inputCls (kept — pages use them with raw inputs/selects)    */
/* ------------------------------------------------------------------ */

export const inputCls =
  "h-11 w-full rounded-lg border border-line bg-white px-3 text-[15px] text-ink outline-none placeholder:text-muted/70 focus:border-brand focus:ring-0 disabled:bg-slate-50 disabled:text-muted [&:is(textarea)]:h-auto [&:is(textarea)]:min-h-[6rem] [&:is(textarea)]:py-2.5";

export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-ink">{label}</span>
      {children}
      <span className={`mt-1 block min-h-4 text-xs ${error ? "font-medium text-danger" : "text-muted"}`}>
        {error ?? hint ?? "\u00A0"}
      </span>
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Button                                                              */
/* ------------------------------------------------------------------ */

type ButtonVariant = "primary" | "secondary" | "tertiary" | "destructive";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-brand text-white hover:bg-brand-800 disabled:bg-brand/60",
  secondary: "border border-line bg-white text-ink hover:bg-page disabled:text-muted",
  tertiary: "bg-active text-brand hover:bg-brand-100 disabled:text-muted",
  destructive: "bg-danger text-white hover:bg-red-700 disabled:bg-danger/60",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  loading?: boolean;
  icon?: LucideIcon;
}

export function Button({
  variant = "primary",
  loading = false,
  icon: Icon,
  disabled,
  className = "",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || loading}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-btn px-4 text-sm font-semibold transition-colors focus-visible:outline-2 disabled:cursor-not-allowed ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  );
}

/** Kept for existing pages: a primary submit button. */
export function PrimaryButton({
  children,
  disabled,
  type = "submit",
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
}) {
  return (
    <Button type={type} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

export function IconButton({
  label,
  icon: Icon,
  className = "",
  size = "md",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  icon: LucideIcon;
  size?: "md" | "sm";
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-btn border border-line bg-white text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50 ${
        size === "sm" ? "h-9 w-9" : "h-11 w-11"
      } ${className}`}
      {...rest}
    >
      <Icon className="h-4 w-4" aria-hidden />
    </button>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-brand" : "bg-line"
      }`}
    >
      <span
        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
          checked ? "left-[22px]" : "left-0.5"
        }`}
      />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Input / Select (44px, labelled, error + helper text)                */
/* ------------------------------------------------------------------ */

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, helperText, id, className = "", ...rest },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <span className="block">
      {label ? (
        <label htmlFor={inputId} className="mb-1 block text-sm font-semibold text-ink">
          {label}
        </label>
      ) : null}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-hint` : undefined}
        className={`${inputCls} ${error ? "border-danger focus:border-danger" : ""} ${className}`}
        {...rest}
      />
      <span
        id={error ? `${inputId}-error` : helperText ? `${inputId}-hint` : undefined}
        className={`mt-1 block min-h-4 text-xs ${error ? "font-medium text-danger" : "text-muted"}`}
      >
        {error ?? helperText ?? "\u00A0"}
      </span>
    </span>
  );
});

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  value?: string | number | readonly string[];
  onChange?: (e: ChangeEvent<HTMLSelectElement> | { target: { value: string } }) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  id?: string;
  name?: string;
  "aria-label"?: string;
}

/** Custom SaaS-style select — brand green active state, no native blue highlight. */
export function Select({
  label,
  error,
  helperText,
  id,
  options = [],
  className = "",
  value,
  onChange,
  disabled = false,
  required = false,
  name,
  "aria-label": ariaLabel,
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [dropUp, setDropUp] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const autoId = useId();
  const inputId = id ?? autoId;
  const listId = `${inputId}-listbox`;
  const current = value === undefined || value === null ? "" : String(value);
  const selected = options.find((o) => o.value === current) ?? options[0];
  const triggerLabel = ariaLabel ?? label ?? "Select";

  useEffect(() => {
    if (!open) return;
    const root = rootRef.current;
    if (root) {
      const rect = root.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      setDropUp(spaceBelow < 240 && rect.top > spaceBelow);
    }
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = Array.from(
          rootRef.current?.querySelectorAll<HTMLElement>("[data-select-option]:not(:disabled)") ?? [],
        );
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement as HTMLElement);
        const next =
          e.key === "ArrowDown"
            ? (idx + 1 + items.length) % items.length
            : (idx - 1 + items.length) % items.length;
        items[next].focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pick(next: string) {
    onChange?.({ target: { value: next } });
    setOpen(false);
  }

  return (
    <div ref={rootRef} className={`relative block min-w-0 w-full ${className}`}>
      {label ? (
        <label htmlFor={inputId} className="mb-1 block text-sm font-semibold text-ink">
          {label}
          {required ? <span className="text-danger"> *</span> : null}
        </label>
      ) : null}

      {/* Keep a native select for form semantics / required validation */}
      <select
        id={inputId}
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        aria-hidden
        className="pointer-events-none absolute h-0 w-0 opacity-0"
        onChange={(e) => onChange?.(e)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>

      <button
        type="button"
        id={`${inputId}-trigger`}
        disabled={disabled}
        aria-label={triggerLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-invalid={error ? true : undefined}
        onClick={() => {
          if (!disabled) setOpen((v) => !v);
        }}
        className={`flex h-11 w-full items-center justify-between gap-2 rounded-card border bg-white px-3 text-left text-[15px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-muted ${
          error
            ? "border-danger text-ink"
            : open
              ? "border-brand/50 text-ink shadow-card"
              : "border-line text-ink hover:border-brand/40"
        }`}
      >
        <span className="min-w-0 truncate">{selected?.label ?? "Select…"}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-brand transition-transform duration-200 ${open ? "rotate-180" : ""} ${
            disabled ? "text-muted" : ""
          }`}
          aria-hidden
        />
      </button>

      <div
        className={`absolute left-0 right-0 z-[70] transition-all duration-150 ${
          dropUp ? "bottom-full mb-1.5 origin-bottom" : "top-full mt-1.5 origin-top"
        } ${
          open
            ? "pointer-events-auto translate-y-0 scale-100 opacity-100"
            : `pointer-events-none scale-[0.98] opacity-0 ${dropUp ? "translate-y-1" : "-translate-y-1"}`
        }`}
      >
        <ul
          id={listId}
          role="listbox"
          aria-label={triggerLabel}
          className="max-h-60 overflow-y-auto overflow-x-hidden rounded-card border border-line bg-white py-1.5 shadow-card"
        >
          {options.map((opt) => {
            const isSelected = opt.value === current;
            return (
              <li key={opt.value === "" ? "__empty" : opt.value} role="presentation">
                <button
                  type="button"
                  role="option"
                  data-select-option
                  aria-selected={isSelected}
                  disabled={opt.disabled}
                  onClick={() => pick(opt.value)}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-brand/20 ${
                    opt.disabled
                      ? "cursor-not-allowed text-muted/60"
                      : isSelected
                        ? "bg-active text-brand"
                        : "text-ink hover:bg-page"
                  }`}
                >
                  <span className="min-w-0 truncate">{opt.label}</span>
                  {isSelected ? <Check className="h-4 w-4 shrink-0 text-brand" aria-hidden /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <span className={`mt-1 block min-h-4 text-xs ${error ? "font-medium text-danger" : "text-muted"}`}>
        {error ?? helperText ?? "\u00A0"}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Modal — radius 16px, fixed header + optional footer, Escape /      */
/* backdrop close, autofocus first field, focus returned on close.     */
/* ------------------------------------------------------------------ */

export function Modal({
  title,
  onClose,
  children,
  footer,
  footerClassName = "",
  headerActions,
  size = "md",
  variant = "dialog",
  closeAffordance = "close",
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  footerClassName?: string;
  /** Optional trailing header slot (e.g. overflow menu). Shown opposite the close/back control. */
  headerActions?: ReactNode;
  size?: "md" | "lg";
  /** dialog = centered on sm+; sheet = bottom sheet on mobile; full = near full-screen on mobile */
  variant?: "dialog" | "sheet" | "full";
  /** back = chevron + Back label (detail screens); close = X */
  closeAffordance?: "close" | "back";
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const closeLabel = closeAffordance === "back" ? "Back" : "Close";

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>(
      "input, select, textarea, button:not([data-modal-dismiss])",
    );
    (first ?? panel)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fullMobile = variant === "full";
  const sheetMobile = variant === "sheet";
  const centered = variant === "dialog";

  return (
    <div
      className={`fixed inset-0 z-[55] flex justify-center bg-black/50 ${
        fullMobile
          ? "items-stretch p-0 sm:items-center sm:p-4"
          : sheetMobile
            ? "items-end p-0 sm:items-center sm:p-4"
            : "items-center p-4"
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`flex w-full flex-col overflow-hidden bg-white shadow-modal outline-none focus:outline-none focus-visible:outline-none ${
          fullMobile
            ? "h-[100dvh] max-h-[100dvh] rounded-none sm:h-auto sm:max-h-[90vh] sm:rounded-modal"
            : sheetMobile
              ? "max-h-[92dvh] rounded-t-2xl sm:max-h-[90vh] sm:rounded-modal"
              : "max-h-[min(90dvh,90vh)] rounded-modal"
        } ${size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"} ${centered ? "max-w-lg" : ""} pb-[env(safe-area-inset-bottom)] ${
          fullMobile ? "pt-[env(safe-area-inset-top)]" : ""
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-line px-3 py-2.5 sm:px-5 sm:py-3.5">
          {closeAffordance === "back" ? (
            <button
              type="button"
              data-modal-dismiss
              aria-label={closeLabel}
              onClick={onClose}
              className="inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-0.5 rounded-btn text-ink hover:bg-page sm:h-9 sm:min-w-9"
            >
              <ChevronLeft className="h-5 w-5" aria-hidden />
              <span className="sr-only sm:not-sr-only sm:pr-1 sm:text-sm sm:font-semibold">Back</span>
            </button>
          ) : null}
          <h3 className="min-w-0 flex-1 break-words text-center text-base font-semibold text-ink sm:text-start sm:text-lg">
            {title}
          </h3>
          {headerActions ? <div className="flex shrink-0 items-center gap-1">{headerActions}</div> : null}
          {closeAffordance === "close" ? (
            <IconButton
              label={closeLabel}
              icon={X}
              data-modal-dismiss
              onClick={onClose}
              aria-label={closeLabel}
              className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
            />
          ) : null}
          {closeAffordance === "back" && !headerActions ? <span className="inline-block w-11 shrink-0 sm:hidden" aria-hidden /> : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 sm:px-5">{children}</div>
        {footer ? (
          <div
            className={`shrink-0 border-t border-line px-3 py-3 sm:px-5 sm:py-4 ${
              footerClassName || "flex flex-wrap items-center justify-end gap-2"
            }`}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ConfirmDialog — destructive / sensitive actions                     */
/* ------------------------------------------------------------------ */

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  loading = false,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}) {
  if (!open) return null;
  return (
    <Modal
      title={title}
      onClose={onCancel}
      variant="dialog"
      footer={
        <>
          <Button variant="secondary" className="min-h-11 min-w-[5.5rem]" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant="destructive" className="min-h-11 min-w-[5.5rem]" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink">{message}</p>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* DropdownMenu — three-dot action menus, keyboard navigable           */
/* ------------------------------------------------------------------ */

export function DropdownMenuItem({
  onSelect,
  danger = false,
  disabled = false,
  icon: Icon,
  children,
}: {
  onSelect: () => void;
  danger?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-menu-item
      disabled={disabled}
      onClick={onSelect}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-page disabled:cursor-not-allowed disabled:opacity-50 ${
        danger ? "text-danger" : "text-ink"
      }`}
    >
      {Icon ? <Icon className="h-4 w-4" aria-hidden /> : null}
      {children}
    </button>
  );
}

export function DropdownMenu({
  trigger,
  label,
  children,
  align = "right",
}: {
  trigger: ReactNode;
  label: string;
  children: ReactNode;
  align?: "left" | "right";
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const items = Array.from(
          rootRef.current?.querySelectorAll<HTMLElement>("[data-menu-item]:not(:disabled)") ?? []
        );
        if (!items.length) return;
        const idx = items.indexOf(document.activeElement as HTMLElement);
        const next = e.key === "ArrowDown" ? (idx + 1) % items.length : (idx - 1 + items.length) % items.length;
        items[next].focus();
      }
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open ]);

  return (
    <div ref={rootRef} className="relative inline-block">
      <div onClick={() => setOpen((v) => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={label}>
        {trigger}
      </div>
      {open ? (
        <div
          role="menu"
          aria-label={label}
          className={`absolute z-50 mt-2 min-w-44 rounded-card border border-line bg-white p-1 shadow-modal ${
            align === "right" ? "right-0" : "left-0"
          }`}
          onClick={() => setOpen(false)}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pagination                                                          */
/* ------------------------------------------------------------------ */

export function Pagination({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total?: number;
  onPage: (page: number) => void;
}) {
  if (pages <= 1) return null;
  const start = Math.max(1, Math.min(page - 2, Math.max(1, pages - 4)));
  const numbers = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i).filter((n) => n <= pages);
  const btn =
    "inline-flex h-11 min-w-11 items-center justify-center rounded-btn border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-page disabled:cursor-not-allowed disabled:opacity-50 sm:h-10 sm:min-w-10";
  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center gap-2">
      <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page">
        <ChevronLeft className="h-4 w-4" aria-hidden />
      </button>
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          aria-current={n === page ? "page" : undefined}
          onClick={() => onPage(n)}
          className={`${btn} ${n === page ? "border-brand bg-active text-brand" : ""}`}
        >
          {n}
        </button>
      ))}
      <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page">
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
      {total !== undefined ? (
        <span className="ml-1 text-xs text-muted">
          Page {page} of {pages} · {total} total
        </span>
      ) : null}
    </nav>
  );
}

/* ------------------------------------------------------------------ */
/* EmptyState / Skeleton                                               */
/* ------------------------------------------------------------------ */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  compact = false,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex flex-col items-center rounded-card border border-line bg-white text-center ${
        compact ? "px-4 py-6" : "px-5 py-10"
      }`}
    >
      <span
        className={`flex items-center justify-center rounded-card bg-active text-brand ${
          compact ? "h-10 w-10" : "h-12 w-12"
        }`}
      >
        <Icon className={compact ? "h-5 w-5" : "h-6 w-6"} aria-hidden />
      </span>
      <h3 className={`font-semibold text-ink ${compact ? "mt-2.5 text-sm" : "mt-3 text-base"}`}>{title}</h3>
      {description ? (
        <p className={`mt-1 max-w-sm text-muted ${compact ? "text-xs" : "text-sm"}`}>{description}</p>
      ) : null}
      {action ? <div className={compact ? "mt-3" : "mt-4"}>{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className = "", lines = 1 }: { className?: string; lines?: number }) {
  return (
    <div aria-hidden className={className}>
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="mb-2 h-4 animate-pulse rounded bg-slate-200 last:mb-0" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toast — lightweight custom implementation, no new dependency.       */
/* Mount <ToastProvider> once in the root layout.                      */
/* ------------------------------------------------------------------ */

type ToastType = "success" | "error";
interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
}
interface ToastCtx {
  toast: (message: string, type?: ToastType) => void;
  success: (message: string) => void;
  error: (message: string) => void;
}

const ToastContext = createContext<ToastCtx>({
  toast: () => undefined,
  success: () => undefined,
  error: () => undefined,
});

export function useToast(): ToastCtx {
  return useContext(ToastContext);
}

let toastId = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toast = useCallback((message: string, type: ToastType = "success") => {
    const id = ++toastId;
    setToasts((prev) => [...prev, { id, message, type }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);
  const value: ToastCtx = {
    toast,
    success: (m: string) => toast(m, "success"),
    error: (m: string) => toast(m, "error"),
  };
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(3.5rem+var(--safe-bottom,0px)+0.75rem)] right-4 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 md:bottom-4 md:px-0"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.type === "error" ? "alert" : "status"}
            className="pointer-events-auto flex items-start gap-2 rounded-card border border-line bg-white p-3 text-sm font-medium text-ink shadow-modal"
          >
            {t.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
            )}
            <span className="flex-1">{t.message}</span>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* InfoTooltip — keyboard-accessible definition tooltip. Shows on      */
/* hover AND focus (not just the `title` attribute, which keyboard     */
/* users and touch users never see).                                   */
/* ------------------------------------------------------------------ */

export function InfoTooltip({ text, label = "More info" }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex shrink-0 align-middle">
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-6 w-6 items-center justify-center rounded-md text-muted hover:bg-page hover:text-ink"
      >
        <Info className="h-4 w-4" aria-hidden />
      </button>
      {open ? (
        <span
          role="tooltip"
          id={id}
          className="absolute right-0 top-7 z-50 w-56 rounded-lg border border-line bg-white p-2.5 text-left text-xs font-normal leading-relaxed text-ink shadow-modal rtl:left-0 rtl:right-auto"
        >
          {text}
        </span>
      ) : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* MetricCard — label + icon at the top, value below, optional sub.    */
/* `tone` colours the value (and icon tint) for financial status:      */
/* success = paid, warning = due, danger = overdue.                    */
/* `href` makes the card a stretched-link card: the whole card         */
/* navigates, with a subtle arrow, hover tint, and a visible focus     */
/* ring. The link is an empty absolute <a> that is a SIBLING of the    */
/* InfoTooltip button — never a parent — so no interactive element     */
/* is ever nested inside another, and the tooltip never triggers       */
/* navigation. `extra` renders extra content below the sub (e.g. a    */
/* progress bar).                                                       */
/* ------------------------------------------------------------------ */

export type MetricTone = "default" | "success" | "warning" | "danger";

const METRIC_TONE_VALUE: Record<MetricTone, string> = {
  default: "text-ink",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

const METRIC_TONE_ICON: Record<MetricTone, string> = {
  default: "bg-active text-brand",
  success: "bg-active text-success",
  warning: "bg-amber-50 text-warning",
  danger: "bg-red-50 text-danger",
};

/** Compact sparkline (SVG polyline). Hidden when fewer than 2 points. */
export function Sparkline({ values, label }: { values: number[]; label: string }) {
  if (values.length < 2) return null;
  const W = 76;
  const H = 28;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i * (W - 4)) / (values.length - 1) + 2;
    const y = H - 3 - ((v - min) / span) * (H - 6);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={label}
      className="shrink-0"
    >
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke="#28805A"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx={pts[pts.length - 1].split(",")[0]} cy={pts[pts.length - 1].split(",")[1]} r="3" fill="#28805A" />
    </svg>
  );
}

export function MetricCard({
  icon: Icon,
  label,
  value,
  sub,
  tooltip,
  tone = "default",
  href,
  hrefLabel,
  onClick,
  extra,
  sparkline,
  compact = false,
  /** `stack` = taller vertical KPI (dashboard). `inline` = icon beside value (rooms/apps). */
  compactLayout = "inline",
  hideArrow = false,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  sub?: string;
  tooltip?: string;
  tone?: MetricTone;
  href?: string;
  hrefLabel?: string;
  /** Optional tap action (used for in-page filtering). */
  onClick?: () => void;
  extra?: ReactNode;
  /** Real historical values for the top-right sparkline. Omit when
      no history exists — no trend is shown rather than a made-up one. */
  sparkline?: number[];
  /** Tighter padding and value size for dense KPI rows. */
  compact?: boolean;
  compactLayout?: "inline" | "stack";
  /** Hide the clickable arrow affordance (e.g. filter KPIs). */
  hideArrow?: boolean;
}) {
  const clickable = Boolean(href) || Boolean(onClick);
  const stackedCompact = compact && compactLayout === "stack";
  const inlineCompact = compact && compactLayout !== "stack";
  return (
    <Card
      className={`relative flex h-full flex-col ${
        stackedCompact ? "min-h-0 p-3 sm:p-3.5" : inlineCompact ? "min-h-0 p-3 sm:p-3.5" : "p-4"
      } group transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-[0_14px_30px_-14px_rgba(16,61,48,0.35)] motion-reduce:transform-none motion-reduce:transition-none ${
        clickable ? "hover:bg-active/50" : ""
      }`}
    >
      {href ? (
        <Link
          href={href}
          aria-label={hrefLabel ?? `View ${label}`}
          className="absolute inset-0 z-10 rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        />
      ) : null}
      {onClick && !href ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={`Show ${label}`}
          className="absolute inset-0 z-10 rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        />
      ) : null}
      {inlineCompact ? (
        <div className="relative z-0 flex items-center gap-3">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${METRIC_TONE_ICON[tone]}`}>
            <Icon className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={`break-words text-lg font-semibold leading-snug tracking-tight tabular-nums sm:text-[22px] sm:leading-none ${METRIC_TONE_VALUE[tone]}`}
            >
              {value}
            </p>
            <p className="mt-1 break-words text-[13px] font-semibold leading-snug text-ink">{label}</p>
            {sub ? <p className="mt-0.5 break-words text-xs text-muted">{sub}</p> : null}
          </div>
          {tooltip ? (
            <span className="relative z-20 shrink-0">
              <InfoTooltip text={tooltip} label={`About ${label}`} />
            </span>
          ) : null}
        </div>
      ) : (
        <div className="flex h-full flex-col">
          <div className="flex items-start justify-between gap-2">
            <span
              className={`flex shrink-0 items-center justify-center rounded-lg ${
                stackedCompact ? "h-8 w-8" : "h-9 w-9"
              } ${METRIC_TONE_ICON[tone]}`}
            >
              <Icon className={stackedCompact ? "h-4 w-4" : "h-[18px] w-[18px]"} aria-hidden />
            </span>
            <span className="flex shrink-0 items-center gap-1.5">
              {sparkline ? <Sparkline values={sparkline} label={`${label} trend`} /> : null}
              {tooltip ? (
                <span className="relative z-20">
                  <InfoTooltip text={tooltip} label={`About ${label}`} />
                </span>
              ) : null}
              {clickable && !hideArrow ? <ArrowUpRight className="h-4 w-4 text-muted" aria-hidden /> : null}
            </span>
          </div>
          <p
            className={`break-words font-semibold leading-snug tracking-tight ${
              stackedCompact ? "mt-2 text-xl sm:text-2xl sm:leading-none" : "mt-3 text-[28px] leading-none"
            } ${METRIC_TONE_VALUE[tone]}`}
          >
            {value}
          </p>
          <p className={`mt-1.5 break-words font-semibold text-ink ${stackedCompact ? "text-[13px]" : "text-sm"}`}>
            {label}
          </p>
          {sub ? <p className="mt-0.5 break-words text-xs text-muted">{sub}</p> : null}
          {extra ? <div className={stackedCompact ? "mt-2" : "mt-3"}>{extra}</div> : null}
        </div>
      )}
      {inlineCompact && extra ? <div className="mt-2">{extra}</div> : null}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* DataTable primitives — scroll container never causes page-level     */
/* horizontal overflow (page itself keeps overflow-x hidden).          */
/* ------------------------------------------------------------------ */

export function TableContainer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-x-auto rounded-card border border-line bg-white shadow-card md:overflow-x-visible ${className}`}>{children}</div>
  );
}

export function Table({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <table className={`w-full border-collapse text-left text-sm [&_td]:break-words [&_th]:break-words ${className}`}>{children}</table>;
}

export function TableHead({ children }: { children: ReactNode }) {
  return <thead className="sticky top-0 bg-white">{children}</thead>;
}

export function TableBody({ children }: { children: ReactNode }) {
  return <tbody>{children}</tbody>;
}

export function TableRow({
  children,
  className = "",
  onClick,
}: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <tr
      className={`border-t border-line first:border-t-0 hover:bg-page ${className}`}
      onClick={onClick}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {children}
    </tr>
  );
}

export function TableHeadCell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <th scope="col" className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-muted ${className}`}>
      {children}
    </th>
  );
}

export function TableCell({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-4 py-3 align-top text-ink ${className}`}>{children}</td>;
}

/** Convenience wrapper: scroll container + table in one. */
export function DataTable({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <TableContainer className={className}>
      <Table>{children}</Table>
    </TableContainer>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar — search input + filters row that wraps                     */
/* ------------------------------------------------------------------ */

export function Toolbar({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`flex flex-wrap items-center gap-2 ${className}`}>{children}</div>;
}

export function SearchInput({
  label = "Search",
  className = "",
  wrapperClassName = "w-full max-w-sm",
  ...rest
}: InputHTMLAttributes<HTMLInputElement> & { label?: string; wrapperClassName?: string }) {
  return (
    <span className={`relative block ${wrapperClassName}`}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <input type="search" aria-label={label} placeholder={label} className={`${inputCls} pl-9 ${className}`} {...rest} />
    </span>
  );
}
