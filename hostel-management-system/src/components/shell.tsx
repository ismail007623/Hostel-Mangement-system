"use client";

/**
 * Shared portal shell layout (admin + resident).
 * Full-height app shell (100dvh, no document-level scrolling): the
 * sidebar is 240px (collapsible to ~72px on desktop) with branding
 * fixed at the top, an independently scrolling nav, and the profile
 * anchored at the bottom; the main content scrolls on its own under a
 * fixed 64px global header. Collapse preference is stored in
 * localStorage (`taqwa-sidebar-collapsed`).
 * Admin header: only "Hostel Admin" on the left and a Sign out
 * button on the right. Resident header keeps the breadcrumb and the
 * Urdu toggle. No search, bell, or font-size control in any header —
 * language is set in Admin Settings → Preferences, and the large-text
 * control was removed at Ismail's request (27 Nov 2026) and must not
 * come back. Mobile: drawer nav.
 * No session is read here during render; the calling shell verifies
 * the role via /me in useEffect before rendering this layout.
 */

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { DropdownMenu, DropdownMenuItem } from "@/components/ui";
import { AdminMobileNav } from "@/components/admin/AdminMobileNav";

const SIDEBAR_COLLAPSE_KEY = "taqwa-sidebar-collapsed";

export interface ShellNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Named in the nav with a Coming Soon badge; not a usable page yet. */
  comingSoon?: boolean;
}

export interface ShellNavGroup {
  label: string;
  items: ShellNavItem[];
}

function SidebarContent({
  groups,
  hostelName,
  name,
  roleLabel,
  onNavigate,
  collapsed = false,
  onToggleCollapse,
}: {
  groups: ShellNavGroup[];
  hostelName: string;
  name: string;
  roleLabel: string;
  onNavigate: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}) {
  const { t } = useLang();
  const pathname = usePathname();
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex h-full flex-col">
      <div className={`shrink-0 pt-5 ${collapsed ? "px-2" : "px-4"}`}>
        <div className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5"}`}>
          {/* Same Hostel Munshi logo as landing/auth; hostel name beside it. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/icons/hostel-munshi-logo.png"
            alt="Hostel Munshi"
            className={`shrink-0 object-contain object-left ${collapsed ? "h-9 w-9" : "h-10 w-auto max-w-[150px]"}`}
          />
          {!collapsed ? (
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[15px] font-semibold text-ink">{hostelName}</span>
            </span>
          ) : null}
          {onToggleCollapse ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-btn text-muted hover:bg-page hover:text-ink md:inline-flex"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      </div>

      <nav
        className={`sidebar-nav mt-6 min-h-0 flex-1 overflow-y-auto pb-4 ${collapsed ? "px-2" : "px-3"}`}
        aria-label={roleLabel}
      >
        {groups.map((group) => (
          <div key={group.label} className="mb-5">
            {!collapsed ? (
              <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">{group.label}</p>
            ) : (
              <div className="mb-2 border-t border-line" aria-hidden />
            )}
            <ul className="grid gap-0.5">
              {group.items.map((item) => {
                const active = !item.comingSoon && pathname === item.href;
                const Icon = item.icon;
                if (item.comingSoon) {
                  return (
                    <li key={item.href}>
                      <span
                        aria-disabled="true"
                        title={collapsed ? `${item.label} — Coming Soon` : undefined}
                        className={`flex cursor-not-allowed items-center rounded-lg text-sm font-semibold text-muted ${
                          collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2.5"
                        }`}
                      >
                        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                        {!collapsed ? (
                          <>
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            <span className="shrink-0 rounded-full bg-active px-1.5 py-0.5 text-[10px] font-semibold text-brand">
                              Coming Soon
                            </span>
                          </>
                        ) : null}
                      </span>
                    </li>
                  );
                }
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      onClick={onNavigate}
                      className={`flex items-center rounded-lg text-sm font-semibold ${
                        collapsed ? "justify-center px-2 py-2.5" : "gap-2.5 px-3 py-2.5"
                      } ${active ? "bg-active text-brand" : "text-ink hover:bg-page"}`}
                    >
                      <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                      {!collapsed ? item.label : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={`mt-auto shrink-0 border-t border-line ${collapsed ? "p-2" : "p-3"}`}>
        <DropdownMenu
          label={t.logout}
          trigger={
            <button
              type="button"
              className={`flex w-full items-center rounded-lg text-left hover:bg-page ${
                collapsed ? "justify-center px-1 py-2" : "gap-2.5 px-2 py-2"
              }`}
              title={collapsed ? name : undefined}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-active text-sm font-semibold text-brand">
                {initials || "?"}
              </span>
              {!collapsed ? (
                <>
                  <span className="min-w-0 flex-1 leading-tight">
                    <span className="block truncate text-sm font-semibold text-ink">{name}</span>
                    <span className="block truncate text-xs text-muted">{roleLabel}</span>
                  </span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                </>
              ) : null}
            </button>
          }
        >
          <DropdownMenuItem onSelect={logout} danger icon={LogOut}>
            {t.logout}
          </DropdownMenuItem>
        </DropdownMenu>
      </div>
    </div>
  );
}


export function ShellLayout({
  title,
  subtitle,
  groups,
  hostelName = "Hostel Munshi",
  name,
  roleLabel,
  children,
  isAdmin = false,
}: {
  title: string;
  /** Optional mobile subtitle under the page title (admin). */
  subtitle?: string;
  groups: ShellNavGroup[];
  /** Logged-in user's own hostel name (from /auth/me). */
  hostelName?: string;
  name: string;
  roleLabel: string;
  children: ReactNode;
  /** Admin shell: header is "Hostel Admin" + Sign out, no breadcrumb,
      search, bell, or language switch (language lives in Settings).
      Resident shell: breadcrumb + Urdu toggle, as before. */
  isAdmin?: boolean;
}) {
  const { t, lang, setLang } = useLang();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-page">
      {/* Desktop sidebar — 240px expanded / ~72px collapsed */}
      <aside
        className={`hidden h-dvh shrink-0 border-e border-line bg-white transition-[width] duration-200 md:block ${
          collapsed ? "w-[72px]" : "w-[240px]"
        }`}
      >
        <SidebarContent
          groups={groups}
          hostelName={hostelName}
          name={name}
          roleLabel={roleLabel}
          onNavigate={() => undefined}
          collapsed={collapsed}
          onToggleCollapse={toggleCollapse}
        />
      </aside>

      {/* Mobile drawer — resident shell only (admin uses bottom nav + More) */}
      {!isAdmin && drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex h-dvh w-[240px] flex-col bg-white pt-[env(safe-area-inset-top)] shadow-modal rtl:left-auto rtl:right-0">
            <div className="flex shrink-0 justify-end p-2">
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-btn text-ink hover:bg-page"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <SidebarContent groups={groups} hostelName={hostelName} name={name} roleLabel={roleLabel} onNavigate={() => setDrawerOpen(false)} />
            </div>
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header
          className={`flex shrink-0 items-center gap-3 border-b border-line bg-white px-3 sm:px-6 ${
            isAdmin
              ? "min-h-12 pt-[env(safe-area-inset-top)] md:min-h-16 md:pt-0"
              : "min-h-14 pt-[env(safe-area-inset-top)] md:min-h-16 md:pt-0"
          }`}
        >
          {!isAdmin ? (
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-btn text-ink hover:bg-page md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden />
            </button>
          ) : null}
          {isAdmin ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/icons/hostel-munshi-logo.png"
                alt="Hostel Munshi"
                className="h-8 w-auto max-w-[110px] shrink-0 object-contain object-left md:hidden"
              />
              <span className="min-w-0 flex-1 md:text-base">
                <span className="block truncate text-[15px] font-bold leading-tight text-ink md:hidden">{title}</span>
                {subtitle ? (
                  <span className="mt-0.5 block truncate text-[11px] font-normal leading-snug text-muted md:hidden">
                    {subtitle}
                  </span>
                ) : null}
                <span className="hidden md:inline font-semibold text-ink">Hostel Admin</span>
              </span>
              <div id="admin-header-actions" className="flex shrink-0 items-center md:hidden" />
              <Link
                href="/admin/edits"
                aria-label="Notifications"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-btn text-ink hover:bg-page md:hidden"
              >
                <Bell className="h-5 w-5" aria-hidden />
              </Link>
              <button
                type="button"
                onClick={logout}
                className="hidden h-10 shrink-0 items-center gap-2 rounded-btn border border-line bg-white px-3 text-sm font-semibold text-ink hover:bg-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand md:inline-flex"
              >
                <LogOut className="h-4 w-4" aria-hidden />
                {t.logout}
              </button>
            </>
          ) : (
            <>
              <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
                <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                  <li className="shrink-0 text-muted">{roleLabel}</li>
                  <li aria-hidden="true" className="shrink-0 text-muted">
                    /
                  </li>
                  <li className="truncate font-semibold text-ink">{title}</li>
                </ol>
              </nav>
              <button
                type="button"
                onClick={() => setLang(lang === "en" ? "ur" : "en")}
                className="inline-flex h-11 shrink-0 items-center rounded-btn bg-brand px-3 text-sm font-semibold text-white hover:bg-brand-800"
              >
                {lang === "en" ? "اردو" : "English"}
              </button>
            </>
          )}
        </header>
        <div className="main-scroll min-h-0 flex-1 overflow-y-auto">
          <main
            className={`mx-auto w-full px-3 py-4 sm:px-4 md:px-6 md:py-6 lg:px-8 ${
              isAdmin ? "main-mobile-pad" : ""
            }`}
          >
            {children}
          </main>
        </div>
        {isAdmin ? <AdminMobileNav name={name} roleLabel={roleLabel} /> : null}
      </div>
    </div>
  );
}
