"use client";

import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

const STATS = [
  { icon: "rooms", target: 120, label: "Total Rooms", format: "number" as const },
  { icon: "residents", target: 114, label: "Occupied", format: "number" as const },
  { icon: "layers", target: 6, label: "Vacant", format: "number" as const },
  { icon: "coins", target: 912_000, label: "Collected (This Month)", format: "currency" as const },
];

function formatValue(n: number, format: "number" | "currency") {
  if (format === "currency") {
    return `Rs ${Math.round(n).toLocaleString("en-IN")}`;
  }
  return String(Math.round(n));
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function useAnimatedValue(target: number, active: boolean, durationMs = 1400) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!active) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setDisplay(target);
      return;
    }

    setDisplay(0);
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      setDisplay(target * easeOutCubic(t));
      if (t < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, active, durationMs]);

  return display;
}

function StatCard({
  icon,
  target,
  label,
  format,
  active,
  delayMs,
}: (typeof STATS)[number] & { active: boolean; delayMs: number }) {
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (!active) return;
    const id = window.setTimeout(() => setStarted(true), delayMs);
    return () => window.clearTimeout(id);
  }, [active, delayMs]);

  const value = useAnimatedValue(target, started);

  return (
    <div className="min-w-0 rounded-xl border border-[#DCE7E2] bg-white px-2.5 py-3">
      <span className="mb-2 grid h-8 w-8 place-items-center rounded-lg bg-[#E8F5EE]">
        <Icon name={icon} size={16} />
      </span>
      <b className="block whitespace-nowrap font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[14px] font-extrabold tabular-nums tracking-[-0.03em] text-[#10231F] xl:text-[15px]">
        {formatValue(value, format)}
      </b>
      <span className="mt-0.5 block text-[10.5px] font-medium leading-4 text-[#5B6E68]">{label}</span>
    </div>
  );
}

export default function DashboardStatCards({ featured }: { featured?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35, rootMargin: "0px 0px -40px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`mb-3 grid gap-2 ${featured ? "grid-cols-2 xl:grid-cols-4" : "grid-cols-2"}`}
      aria-hidden="true"
    >
      {STATS.map((stat, index) => (
        <StatCard key={stat.label} {...stat} active={inView} delayMs={index * 90} />
      ))}
    </div>
  );
}