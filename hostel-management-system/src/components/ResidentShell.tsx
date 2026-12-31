/* Resident area shell: only a logged-in resident may enter.
   Role is verified with the backend (/me), not trusted from storage.
   The resident portal has its OWN sidebar with ONLY resident items
   (Dashboard, My Room, My Rent, Payments & History, My Profile,
   Logout) — no public nav. The pay form lives at /resident/pay and
   is reached from quick actions, not the nav.
   A resident only ever sees their own data — every resident endpoint
   takes the resident id from the JWT. Urdu toggle lives in the
   header (see src/components/shell.tsx). */

"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BedDouble, History, LayoutDashboard, ReceiptText, UserRound, type LucideIcon } from "lucide-react";
import { api, loadSession } from "@/lib/api";
import { useLang } from "@/lib/i18n";
import { Loading } from "@/components/ui";
import { ShellLayout, type ShellNavGroup } from "@/components/shell";

export function ResidentShell({ children }: { children: ReactNode }) {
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
        if (me.role !== "resident") {
          router.replace(me.role === "admin" ? "/admin/dashboard" : "/login");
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
    "/resident/home": t.dashboard,
    "/resident/room": t.myRoom,
    "/resident/rent": t.myRent,
    "/resident/pay": t.payRent,
    "/resident/history": t.paymentsHistory,
    "/resident/profile": t.myProfile,
  };
  const title = titles[pathname] ?? t.resident;

  const iconFor: Record<string, LucideIcon> = {
    "/resident/home": LayoutDashboard,
    "/resident/room": BedDouble,
    "/resident/rent": ReceiptText,
    "/resident/pay": ReceiptText,
    "/resident/history": History,
    "/resident/profile": UserRound,
  };
  const item = (href: string): { href: string; label: string; icon: LucideIcon } => ({
    href,
    label: titles[href] ?? href,
    icon: iconFor[href] ?? LayoutDashboard,
  });

  const groups: ShellNavGroup[] = [
    {
      label: t.resident,
      items: [
        item("/resident/home"),
        item("/resident/room"),
        item("/resident/rent"),
        item("/resident/history"),
        item("/resident/profile"),
      ],
    },
  ];

  return (
    <ShellLayout title={title} groups={groups} hostelName={hostelName} name={name} roleLabel={t.resident}>
      {children}
    </ShellLayout>
  );
}
