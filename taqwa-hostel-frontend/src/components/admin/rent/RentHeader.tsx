"use client";

import { DateRangeControl } from "@/components/responsive/DateRangeControl";
import { PageHeader } from "@/components/responsive/PageHeader";
import { monthBounds } from "./types";

function pillClass(active: boolean) {
  return `inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold transition-colors md:min-h-9 ${
    active
      ? "border-brand/30 bg-active text-brand"
      : "border-line bg-white text-ink hover:border-brand/30 hover:text-brand"
  }`;
}

export function RentHeader({
  title,
  from,
  to,
  onFrom,
  onTo,
  onThisMonth,
  onLastMonth,
}: {
  title: string;
  from: string;
  to: string;
  onFrom: (v: string) => void;
  onTo: (v: string) => void;
  onThisMonth: () => void;
  onLastMonth: () => void;
}) {
  const [thisFrom, thisTo] = monthBounds(new Date());
  const prev = new Date();
  prev.setMonth(prev.getMonth() - 1);
  const [lastFrom, lastTo] = monthBounds(prev);
  const thisActive = from === thisFrom && to === thisTo;
  const lastActive = from === lastFrom && to === lastTo;

  return (
    <PageHeader
      title={title}
      sub="Track, collect and manage resident rent for the selected billing period."
      actions={
        <div className="flex w-full flex-wrap items-center gap-2" aria-label="Reporting period">
          <DateRangeControl from={from} to={to} onFrom={onFrom} onTo={onTo} className="w-full min-w-[12rem] sm:w-auto" />
          <button type="button" onClick={onThisMonth} className={pillClass(thisActive)}>
            This Month
          </button>
          <button type="button" onClick={onLastMonth} className={pillClass(lastActive)}>
            Last Month
          </button>
        </div>
      }
    />
  );
}
