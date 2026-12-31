/* Admin area shell: only a logged-in admin may enter.
   Role is verified with the backend (/me), not trusted from storage.
   The admin area has its OWN sidebar with ONLY admin items — no
   public website nav here. The admin header is "Hostel Admin" +
   Sign out (see src/components/shell.tsx); language is set in
   Admin Settings → Preferences. */

"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  Building2,
  CreditCard,
  FileEdit,
  FileText,
  LayoutDashboard,
  Receipt,
  Settings,
  Soup,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { api, loadSession } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { Loading } from "@/components/ui";
import { ShellLayout, type ShellNavGroup } from "@/components/shell";

export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const router = useRouter();
  const pathname = usePathname();
  const [ok, setOk] = useState(false);
  const [name, setName] = useState("");
  const [hostelName, setHostelName] = useState("");

  useEffect(() => {
    const session = loadSession();
    if (!session) {
      router.replace("/login");
      return;
    }
    api<{ role: string; full_name: string; hostel_name?: string }>("/api/v1/auth/me", { auth: true })
      .then((me) => {
        if (me.role !== "admin") {
          router.replace(me.role === "resident" ? "/resident/home" : "/login");
          return;
        }
        setName(me.full_name);
        setHostelName(me.hostel_name ?? "");
        setOk(true);
      })
      .catch(() => router.replace("/login"));
  }, [router]);

  if (!ok) return <Loading label={t.loading} />;

  const titles: Record<string, string> = {
    "/admin/dashboard": t.dashboard,
    "/admin/rooms": t.rooms,
    "/admin/residents": t.residents,
    "/admin/applications": t.applications,
    "/admin/rent": t.rent,
    "/admin/payments": t.payments,
    "/admin/edits": t.editRequests,
    "/admin/settings": t.settings,
    "/admin/billing": "Billing",
  };
  const title = titles[pathname] ?? t.admin;

  const iconFor: Record<string, LucideIcon> = {
    "/admin/dashboard": LayoutDashboard,
    "/admin/rooms": Building2,
    "/admin/residents": Users,
    "/admin/applications": FileText,
    "/admin/rent": Wallet,
    "/admin/payments": Receipt,
    "/admin/edits": FileEdit,
    "/admin/settings": Settings,
    "/admin/billing": CreditCard,
  };
  const item = (href: string): { href: string; label: string; icon: LucideIcon } => ({
    href,
    label: titles[href] ?? href,
    icon: iconFor[href] ?? LayoutDashboard,
  });

  // Billing/Mess/Staff/Inventory are named with a Coming Soon badge
  // only (Ismail, 31 Dec 2026) — not usable pages yet, even though a
  // billing page exists in code.
  const comingSoon = (label: string, icon: LucideIcon) => ({
    href: `#coming-soon-${label.toLowerCase()}`,
    label,
    icon,
    comingSoon: true,
  });
  const groups: ShellNavGroup[] = [
    { label: "Overview", items: [item("/admin/dashboard")] },
    {
      label: "Management",
      items: [
        item("/admin/rooms"),
        item("/admin/residents"),
        item("/admin/applications"),
        comingSoon("Mess", Soup),
        comingSoon("Staff", UserCog),
        comingSoon("Inventory", Boxes),
      ],
    },
    {
      label: "Finance",
      items: [item("/admin/rent"), item("/admin/payments"), comingSoon("Billing", CreditCard)],
    },
    { label: "Preferences", items: [item("/admin/edits"), item("/admin/settings")] },
  ];

  const subtitle = pathname === "/admin/payments" ? "Manage and track resident payments" : undefined;

  return (
    <ShellLayout
      title={title}
      subtitle={subtitle}
      groups={groups}
      hostelName={hostelName}
      name={name}
      roleLabel={t.admin}
      isAdmin
    >
      {children}
    </ShellLayout>
  );
}
