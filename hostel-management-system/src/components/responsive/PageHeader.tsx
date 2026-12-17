"use client";

import type { ReactNode } from "react";

/**
 * Admin page header. On mobile the shell already shows the page title,
 * so the title block is hidden below md unless `showTitleOnMobile`.
 * Actions remain visible and wrap full-width on narrow screens.
 */
export function PageHeader({
  title,
  sub,
  actions,
  showTitleOnMobile = false,
  className = "",
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
  showTitleOnMobile?: boolean;
  className?: string;
}) {
  return (
    <div className={`mb-4 flex flex-wrap items-start justify-between gap-3 sm:mb-5 ${className}`}>
      <div className={`min-w-0 ${showTitleOnMobile ? "" : "hidden md:block"}`}>
        <h1 className="break-words text-2xl font-semibold leading-tight text-ink sm:text-[28px]">{title}</h1>
        {sub ? <p className="mt-1 max-w-2xl break-words text-sm text-muted">{sub}</p> : null}
      </div>
      {actions ? (
        <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end">{actions}</div>
      ) : null}
    </div>
  );
}
