"use client";

import type { ReactNode } from "react";
import DashboardStatCards from "./DashboardStatCards";
import Icon from "./Icon";

const SIDEBAR = [
  { icon: "dashboard", label: "Dashboard" },
  { icon: "rooms", label: "Rooms" },
  { icon: "residents", label: "Residents" },
  { icon: "rent", label: "Rent" },
  { icon: "payments", label: "Payments" },
  { icon: "settings", label: "Settings" },
] as const;

const BARS = [38, 58, 46, 72, 62, 88];
const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const AXIS = ["200", "150", "100", "50", "0"];

const PAYMENTS = [
  { initials: "AR", name: "Ali Raza", amount: "Rs 8,000" },
  { initials: "AH", name: "Ali Hassan", amount: "Rs 8,000" },
  { initials: "FA", name: "Faizan Ali", amount: "Rs 8,000" },
] as const;

const ROOMS = [
  { number: "101", seats: ["occupied", "occupied", "vacant"] },
  { number: "102", seats: ["occupied", "occupied", "occupied"] },
  { number: "103", seats: ["occupied", "vacant", "blocked"] },
  { number: "104", seats: ["vacant", "vacant", "vacant"] },
] as const;

type PreviewVariant = "dashboard" | "rooms" | "payments" | "rent";

function seatClass(status: string) {
  if (status === "occupied") return "bg-[#087F5B]";
  if (status === "blocked") return "bg-[#C5D0CB]";
  return "bg-[#D7EDE3] ring-1 ring-inset ring-[#B7D8C8]";
}

function PreviewChrome({
  active,
  featured,
  children,
}: {
  active: string;
  featured?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`overflow-hidden rounded-[24px] border border-[#D5E6DC] bg-white ${
        featured
          ? "shadow-[0_30px_70px_-24px_rgba(11,46,36,0.35),0_10px_28px_-10px_rgba(11,46,36,0.16)]"
          : "shadow-[0_24px_60px_-28px_rgba(11,46,36,0.38)]"
      }`}
    >
      <div className={`grid ${featured ? "lg:grid-cols-[158px_1fr]" : "sm:grid-cols-[148px_1fr]"}`}>
        <aside
          className={`flex-col border-r border-[#E0E8E3] bg-[#FAFCFB] px-3 py-5 ${featured ? "hidden lg:flex" : "hidden sm:flex"}`}
        >
          <div className="mb-5 flex items-center gap-2 px-2 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[12px] font-extrabold text-[#10231F]">
            <Icon name="hostel-logo" size={20} />
            <span className="whitespace-nowrap">Hostel Munshi</span>
          </div>
          {SIDEBAR.map((item) => (
            <span
              key={item.label}
              className={`mb-0.5 flex items-center gap-2.5 rounded-lg px-3 py-2 text-[12.5px] font-medium ${
                item.label === active ? "bg-[#E8F5EE] text-[#087F5B]" : "text-[#64746B]"
              }`}
            >
              <Icon name={item.icon} size={15} />
              {item.label}
            </span>
          ))}
        </aside>
        <div className="min-w-0 bg-[#F7FAF8] p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}

function DashboardBody({ featured }: { featured?: boolean }) {
  return (
    <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[18px] font-extrabold tracking-[-0.02em] text-[#10231F]">
            Dashboard
          </p>
          <p className="mt-0.5 text-[12px] text-[#5B6E68]">Here&apos;s your hostel at a glance.</p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <Icon name="notifications" size={18} />
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE7E2] bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#10231F]">
            <Icon name="admin" size={14} />
            Admin
            <Icon name="chevron-down" size={11} />
          </span>
        </div>
      </div>

      <DashboardStatCards featured={featured} />

      <div className={`grid gap-2 ${featured ? "xl:grid-cols-[1.15fr_1fr]" : "grid-cols-1"}`}>
        <div className="rounded-xl border border-[#DCE7E2] bg-white p-3.5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <b className="text-[13px] text-[#10231F]">Rent Collection</b>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B6E68]">
              This Month
              <Icon name="chevron-down" size={11} />
            </span>
          </div>
          <div className="flex gap-2">
            <div className="flex h-[104px] flex-col justify-between py-0.5 text-right text-[9px] font-semibold text-[#8A9A94]">
              {AXIS.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex h-[104px] items-end gap-2 border-b border-[#E7F0EB] px-1">
                {BARS.map((height, index) => (
                  <div
                    key={MONTHS[index]}
                    className="flex-1 rounded-t-md bg-[#1F9A68]"
                    style={{ height: `${height}%` }}
                  />
                ))}
              </div>
              <div className="mt-2 flex gap-2 px-1">
                {MONTHS.map((month) => (
                  <span key={month} className="flex-1 text-center text-[10px] font-semibold text-[#5B6E68]">
                    {month}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[#DCE7E2] bg-white p-3.5">
          <div className="mb-1 flex items-center justify-between">
            <b className="text-[13px] text-[#10231F]">Recent Payments</b>
            <Icon name="chevron-right" size={12} />
          </div>
          {PAYMENTS.map((payment, index) => (
            <div
              key={payment.name}
              className={`flex items-center gap-2 py-2.5 ${index > 0 ? "border-t border-[#EFF6F1]" : ""}`}
            >
              <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-[#E8F5EE] text-[10px] font-bold text-[#103C30]">
                {payment.initials}
              </span>
              <div className="min-w-0 flex-1">
                <b className="block truncate text-[12px] leading-tight text-[#10231F]">{payment.name}</b>
                <small className="text-[11px] text-[#5B6E68]">{payment.amount}</small>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#E8F5EE] px-2 py-1 text-[10px] font-bold text-[#087F5B]">
                <Icon name="approved" size={10} />
                Approved
              </span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function RoomsBody() {
  return (
    <>
      <div className="mb-4">
        <p className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[18px] font-extrabold tracking-[-0.02em] text-[#10231F]">
          Rooms
        </p>
        <p className="mt-0.5 text-[12px] text-[#5B6E68]">Seat status for each room, without opening a register.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {ROOMS.map((room) => (
          <div key={room.number} className="rounded-xl border border-[#DCE7E2] bg-white p-3.5">
            <div className="flex items-center justify-between gap-2">
              <b className="text-[14px] text-[#10231F]">Room {room.number}</b>
              <span className="text-[11px] font-semibold text-[#5B6E68]">
                {room.seats.filter((seat) => seat === "occupied").length}/{room.seats.length} occupied
              </span>
            </div>
            <div className="mt-3 flex gap-1.5">
              {room.seats.map((seat, index) => (
                <span key={`${room.number}-${index}`} className={`h-2.5 flex-1 rounded-full ${seatClass(seat)}`} />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-medium text-[#5B6E68]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#087F5B]" /> Occupied
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#D7EDE3] ring-1 ring-[#B7D8C8]" /> Vacant
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#C5D0CB]" /> Blocked
        </span>
      </div>
    </>
  );
}

function PaymentsBody() {
  const rows = [
    { name: "Ali Raza", method: "JazzCash", amount: "Rs 8,000", status: "Pending" },
    { name: "Hamza Khan", method: "Bank transfer", amount: "Rs 9,500", status: "Pending" },
    { name: "Usman Shah", method: "Cash", amount: "Rs 8,000", status: "Approved" },
  ];

  return (
    <>
      <div className="mb-4">
        <p className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[18px] font-extrabold tracking-[-0.02em] text-[#10231F]">
          Payments
        </p>
        <p className="mt-0.5 text-[12px] text-[#5B6E68]">Review screenshots before rent is marked collected.</p>
      </div>
      <div className="overflow-hidden rounded-xl border border-[#DCE7E2] bg-white">
        {rows.map((row, index) => (
          <div
            key={row.name}
            className={`flex items-center gap-3 px-3.5 py-3 ${index > 0 ? "border-t border-[#EFF6F1]" : ""}`}
          >
            <div className="min-w-0 flex-1">
              <b className="block text-[13px] text-[#10231F]">{row.name}</b>
              <span className="text-[11px] text-[#5B6E68]">{row.method}</span>
            </div>
            <span className="shrink-0 text-[12px] font-semibold text-[#10231F]">{row.amount}</span>
            <span
              className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold ${
                row.status === "Approved" ? "bg-[#E8F5EE] text-[#087F5B]" : "bg-[#F8F1DE] text-[#8A6412]"
              }`}
            >
              {row.status}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

function RentBody() {
  const rows = [
    { name: "Ali Raza", room: "101 · A", due: "Rs 8,000", state: "Due" },
    { name: "Hamza Khan", room: "102 · B", due: "Rs 0", state: "Paid" },
    { name: "Usman Shah", room: "103 · A", due: "Rs 8,000", state: "Overdue" },
  ];

  return (
    <>
      <div className="mb-4">
        <p className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[18px] font-extrabold tracking-[-0.02em] text-[#10231F]">
          Rent
        </p>
        <p className="mt-0.5 text-[12px] text-[#5B6E68]">Due, paid, and overdue balances for the current cycles.</p>
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2">
        {[
          ["Expected", "Rs 9,12,000"],
          ["Collected", "Rs 7,84,000"],
          ["Pending", "Rs 1,28,000"],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded-xl border border-[#DCE7E2] bg-white p-3">
            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[#5B6E68]">{label}</span>
            <b className="mt-1 block truncate text-[13px] text-[#10231F] sm:text-[14px]">{value}</b>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-[#DCE7E2] bg-white">
        {rows.map((row, index) => (
          <div
            key={row.name}
            className={`flex items-center gap-3 px-3.5 py-3 ${index > 0 ? "border-t border-[#EFF6F1]" : ""}`}
          >
            <div className="min-w-0 flex-1">
              <b className="block text-[13px] text-[#10231F]">{row.name}</b>
              <span className="text-[11px] text-[#5B6E68]">{row.room}</span>
            </div>
            <span className="text-[12px] font-semibold text-[#10231F]">{row.due}</span>
            <span className="text-[11px] font-bold text-[#087F5B]">{row.state}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export default function ProductPreview({
  variant = "dashboard",
  className = "",
  featured = false,
}: {
  variant?: PreviewVariant;
  className?: string;
  featured?: boolean;
}) {
  const active =
    variant === "rooms" ? "Rooms" : variant === "payments" ? "Payments" : variant === "rent" ? "Rent" : "Dashboard";

  return (
    <div className={className} aria-hidden="true">
      <PreviewChrome active={active} featured={featured}>
        {variant === "rooms" ? <RoomsBody /> : null}
        {variant === "payments" ? <PaymentsBody /> : null}
        {variant === "rent" ? <RentBody /> : null}
        {variant === "dashboard" ? <DashboardBody featured={featured} /> : null}
      </PreviewChrome>
    </div>
  );
}