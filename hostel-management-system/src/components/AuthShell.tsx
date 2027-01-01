"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";

/** Shared shell for login / signup / book-demo — matches landing design. */
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F7]">
      <header className="border-b border-[#DCE7E2] bg-white">
        <div className="mx-auto flex h-[72px] max-w-[1200px] items-center justify-between gap-3 px-5">
          <Link
            href="/"
            className="flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
            aria-label="Hostel Munshi home"
          >
            {/* Same logo asset as the landing navbar/footer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/icons/hostel-munshi-logo.png"
              alt="Hostel Munshi"
              className="h-11 w-auto max-w-[220px] object-contain object-left sm:h-12"
            />
          </Link>
          <Link
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-btn px-3 py-2 text-sm font-semibold text-[#526560] transition hover:bg-[#E8F5EE] hover:text-[#0B5C3F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
        <div className="w-full rounded-[20px] border border-[#DCE7E2] bg-white p-8 shadow-[0_20px_50px_-24px_rgba(11,46,36,0.3)]">
          <h1 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[26px] font-extrabold tracking-[-0.02em] text-[#10231F]">
            {title}
          </h1>
          <p className="mt-1.5 text-[14.5px] leading-relaxed text-[#526560]">{subtitle}</p>
          {children}
          <div className="mt-6 border-t border-[#EFF6F1] pt-5 text-center text-[14px] text-[#526560]">
            {footer}
          </div>
        </div>
      </main>
    </div>
  );
}

export const authInputCls =
  "w-full rounded-xl border border-[#CFE3D6] bg-white px-4 py-3 text-[15px] text-[#10231F] outline-none transition placeholder:text-[#93A69B] focus:border-[#087F5B] focus:ring-2 focus:ring-[#087F5B]/20";

export const authInputErrorCls =
  "w-full rounded-xl border border-red-400 bg-red-50/40 px-4 py-3 text-[15px] text-[#10231F] outline-none transition placeholder:text-[#93A69B] focus:border-red-500 focus:ring-2 focus:ring-red-500/20";

export function AuthFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="mt-1.5 text-[13px] font-medium text-red-600">{message}</p>;
}

export const authLabelCls = "mb-1.5 block text-[13.5px] font-semibold text-[#10231F]";

export function AuthError({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">
      {message}
    </div>
  );
}

export function AuthSuccess({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="mt-4 rounded-xl border border-[#BFE6D2] bg-[#E8F5EE] px-4 py-3 text-[14px] font-medium text-[#0B5C3F]">
      {message}
    </div>
  );
}

export function AuthButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-[#0E9F6E] to-[#076B45] px-6 py-3.5 text-[15.5px] font-semibold text-white shadow-[0_12px_28px_-8px_rgba(8,127,91,0.55)] transition hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy ? "Please wait…" : children}
    </button>
  );
}
