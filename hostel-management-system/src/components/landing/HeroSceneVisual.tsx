"use client";

import { useEffect, useState } from "react";
import Icon from "./Icon";

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function useCountUp(target: number, durationMs = 1600, delayMs = 0) {
  const [value, setValue] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setValue(target);
      return;
    }

    let frame = 0;
    let start = 0;
    const timeout = window.setTimeout(() => {
      start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / durationMs);
        setValue(target * easeOutCubic(t));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, delayMs);

    return () => {
      window.clearTimeout(timeout);
      cancelAnimationFrame(frame);
    };
  }, [target, durationMs, delayMs]);

  return value;
}

function rupees(n: number) {
  return `Rs ${Math.round(n).toLocaleString("en-US")}`;
}

type SidebarItem = {
  icon: string;
  label: string;
  active?: boolean;
};

type SidebarSection = {
  group: string;
  items: SidebarItem[];
};

const SIDEBAR: SidebarSection[] = [
  { group: "OVERVIEW", items: [{ icon: "dashboard", label: "Dashboard", active: true }] },
  {
    group: "MANAGEMENT",
    items: [
      { icon: "rooms", label: "Rooms" },
      { icon: "residents", label: "Residents" },
      { icon: "admin", label: "Applications" },
    ],
  },
  {
    group: "FINANCE",
    items: [
      { icon: "rent", label: "Rent" },
      { icon: "payments", label: "Payments" },
    ],
  },
];

const BARS = [34, 42, 50, 62, 74, 88];
const MONTHS = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function HeroSceneVisual() {
  const residents = useCountUp(113, 1500, 80);
  const rooms = useCountUp(40, 1400, 160);
  const vacant = useCountUp(7, 1200, 240);
  const occupancy = useCountUp(94.2, 1700, 200);
  const expected = useCountUp(960000, 1700, 220);
  const collected = useCountUp(904000, 1700, 300);
  const pending = useCountUp(56000, 1500, 380);
  const collectionRate = useCountUp(94.2, 1700, 420);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good Morning" : hour < 17 ? "Good Afternoon" : "Good Evening";

  return (
    <div className="w-full max-w-[640px] [perspective:1400px] lg:ml-auto lg:max-w-none">
      <div
        className="hero-dashboard-3d relative overflow-hidden rounded-[22px] border border-[#D7E6DE] bg-[#F4FBF7] shadow-[0_24px_44px_-20px_rgba(16,35,28,0.22)]"
        aria-hidden
      >
        <div className="grid grid-cols-[118px_1fr] sm:grid-cols-[138px_1fr]">
          <aside className="border-r border-[#E4EEE9] bg-white px-2.5 py-3.5 sm:px-3">
            <div className="mb-4 flex items-center gap-2 px-1">
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#087F5B] text-[11px] font-extrabold text-white">
                T
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-bold leading-tight text-[#10231F]">Taqwa Boys ...</p>
                <p className="text-[9px] font-medium text-[#6B7F76]">Hostel Admin</p>
              </div>
            </div>
            {SIDEBAR.map((section) => (
              <div key={section.group} className="mb-3">
                <p className="px-1.5 text-[8px] font-bold tracking-[0.12em] text-[#8A9A94]">{section.group}</p>
                {section.items.map((item) => (
                  <span
                    key={item.label}
                    className={`mt-0.5 flex items-center gap-2 rounded-lg px-1.5 py-1.5 text-[10.5px] font-semibold ${
                      item.active ? "bg-[#E8F5EE] text-[#087F5B]" : "text-[#5B6E68]"
                    }`}
                  >
                    <Icon name={item.icon} size={14} />
                    {item.label}
                  </span>
                ))}
              </div>
            ))}
          </aside>

          <div className="min-w-0 bg-[#F6FAF8] p-3 sm:p-4">
            <p className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[15px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[17px]">
              {greeting}, Admin
            </p>
            <p className="mt-0.5 text-[10px] text-[#6B7F76] sm:text-[11px]">Here is your hostel overview for December 2026.</p>

            <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {[
                { icon: "residents", value: String(Math.round(residents)), label: "Total Residents" },
                { icon: "rooms", value: String(Math.round(rooms)), label: "Total Rooms" },
                { icon: "layers", value: String(Math.round(vacant)), label: "Vacant Seats" },
                { icon: "dashboard", value: `${occupancy.toFixed(1)}%`, label: "Occupancy Rate" },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-[#E4EEE9] bg-white px-2 py-2 sm:px-2.5">
                  <Icon name={kpi.icon} size={14} />
                  <p className="mt-1.5 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[15px] font-extrabold tabular-nums leading-none tracking-tight text-[#10231F] sm:text-[17px]">
                    {kpi.value}
                  </p>
                  <p className="mt-1 text-[8.5px] font-medium leading-tight text-[#6B7F76] sm:text-[9.5px]">{kpi.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-2 rounded-xl border border-[#E4EEE9] bg-white p-2.5 sm:p-3">
              <p className="text-[11px] font-bold text-[#10231F]">Financial Overview</p>
              <div className="mt-2 grid grid-cols-3 gap-2">
                <div>
                  <p className="flex items-center gap-1 text-[8.5px] font-medium text-[#6B7F76]">
                    <Icon name="coins" size={12} /> Expected Rent
                  </p>
                  <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-[#10231F] sm:text-[13px]">{rupees(expected)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[8.5px] font-medium text-[#6B7F76]">
                    <Icon name="rent" size={12} /> Collected Rent
                  </p>
                  <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-[#087F5B] sm:text-[13px]">{rupees(collected)}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[8.5px] font-medium text-[#6B7F76]">
                    <Icon name="notifications" size={12} /> Pending Rent
                  </p>
                  <p className="mt-0.5 text-[12px] font-extrabold tabular-nums text-[#D97706] sm:text-[13px]">{rupees(pending)}</p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <p className="text-[8.5px] font-medium text-[#6B7F76]">Collection rate</p>
                <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#E8EFEB]">
                  <div
                    className="hero-dashboard-progress h-full rounded-full bg-[#087F5B]"
                    style={{ width: `${collectionRate}%` }}
                  />
                </div>
                <p className="text-[9px] font-bold tabular-nums text-[#087F5B]">{collectionRate.toFixed(1)}%</p>
              </div>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="rounded-xl border border-[#E4EEE9] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#10231F]">Resident Trends</p>
                <svg viewBox="0 0 220 78" className="mt-2 h-[62px] w-full overflow-visible">
                  <defs>
                    <linearGradient id="heroTrendFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#12A35F" stopOpacity="0.28" />
                      <stop offset="100%" stopColor="#12A35F" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d="M8 62 C 40 58, 70 48, 100 40 S 160 28, 212 12 L 212 70 L 8 70 Z" fill="url(#heroTrendFill)" />
                  <path
                    className="hero-dashboard-line"
                    d="M8 62 C 40 58, 70 48, 100 40 S 160 28, 212 12"
                    fill="none"
                    stroke="#087F5B"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
                <div className="mt-1 flex justify-between text-[8px] font-medium text-[#8A9A94]">
                  {MONTHS.map((m) => (
                    <span key={m}>{m}</span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-[#E4EEE9] bg-white p-2.5">
                <p className="text-[11px] font-bold text-[#10231F]">Rent Collection Trends</p>
                <div className="mt-3 flex h-[62px] items-end gap-1.5 px-1">
                  {BARS.map((height, index) => (
                    <div
                      key={MONTHS[index]}
                      className="hero-dashboard-bar flex-1 rounded-t-sm bg-[#087F5B]"
                      style={{ height: `${height}%`, animationDelay: `${index * 90}ms` }}
                    />
                  ))}
                </div>
                <div className="mt-1.5 flex justify-between text-[8px] font-medium text-[#8A9A94]">
                  {MONTHS.map((m) => (
                    <span key={m}>{m}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
