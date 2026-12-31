"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Boxes,
  Building2,
  CreditCard,
  FileEdit,
  FileText,
  Home,
  LogOut,
  MoreHorizontal,
  Receipt,
  Settings,
  Soup,
  UserCog,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/lib/api";
import { useLang } from "@/lib/i18n";

const PRIMARY: { href: string; labelKey: "dashboard" | "rooms" | "residents" | "rent"; icon: LucideIcon; match?: string }[] = [
  { href: "/admin/dashboard", labelKey: "dashboard", icon: Home, match: "/admin/dashboard" },
  { href: "/admin/rooms", labelKey: "rooms", icon: Building2 },
  { href: "/admin/residents", labelKey: "residents", icon: Users },
  { href: "/admin/rent", labelKey: "rent", icon: Wallet },
];

const MORE_LINKS: { href: string; labelKey: "applications" | "payments" | "editRequests" | "settings"; icon: LucideIcon }[] = [
  { href: "/admin/applications", labelKey: "applications", icon: FileText },
  { href: "/admin/payments", labelKey: "payments", icon: Receipt },
  { href: "/admin/edits", labelKey: "editRequests", icon: FileEdit },
  { href: "/admin/settings", labelKey: "settings", icon: Settings },
];

/** Named only, with a Coming Soon badge — not usable pages yet. */
const COMING_SOON: { label: string; icon: LucideIcon }[] = [
  { label: "Billing", icon: CreditCard },
  { label: "Mess", icon: Soup },
  { label: "Staff", icon: UserCog },
  { label: "Inventory", icon: Boxes },
];

export function AdminMobileNav({ name, roleLabel }: { name: string; roleLabel: string }) {
  const { t } = useLang();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);

  const moreActive = MORE_LINKS.some((l) => pathname === l.href || pathname.startsWith(l.href + "/"));

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!moreOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_8px_rgba(16,61,48,0.06)] md:hidden"
      >
        <ul className="grid h-14 grid-cols-5">
          {PRIMARY.map((item) => {
            const active = pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;
            const label =
              item.labelKey === "dashboard"
                ? "Home"
                : t[item.labelKey];
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                    active ? "text-brand" : "text-muted"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  <span className="truncate px-0.5">{label}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-current={moreActive ? "page" : undefined}
              onClick={() => setMoreOpen(true)}
              className={`flex h-full w-full flex-col items-center justify-center gap-0.5 text-[10px] font-semibold ${
                moreActive || moreOpen ? "text-brand" : "text-muted"
              }`}
            >
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-lg ${
                  moreActive || moreOpen ? "bg-active" : ""
                }`}
              >
                <MoreHorizontal className="h-5 w-5" aria-hidden />
              </span>
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {moreOpen ? (
        <div className="fixed inset-0 z-[60] md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMoreOpen(false)}
          />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl bg-white pb-[env(safe-area-inset-bottom)] shadow-modal">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h2 className="text-base font-semibold text-ink">More</h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setMoreOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-btn text-ink hover:bg-page"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="border-b border-line px-4 py-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-active text-sm font-semibold text-brand">
                  {initials || "?"}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{name}</span>
                  <span className="block text-xs text-muted">{roleLabel}</span>
                </span>
              </div>
            </div>
            <ul className="grid gap-0.5 p-2">
              {MORE_LINKS.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                        active ? "bg-active text-brand" : "text-ink hover:bg-page"
                      }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden />
                      {t[item.labelKey]}
                    </Link>
                  </li>
                );
              })}
              {COMING_SOON.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.label}>
                    <span
                      aria-disabled="true"
                      className="flex min-h-11 cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-muted"
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <span className="shrink-0 rounded-full bg-active px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                        Coming Soon
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="border-t border-line p-2">
              <button
                type="button"
                onClick={logout}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-danger hover:bg-page"
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden />
                {t.logout}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
