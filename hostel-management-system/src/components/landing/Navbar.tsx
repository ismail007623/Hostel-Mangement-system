"use client";

import { useState } from "react";
import Link from "next/link";
import Icon from "./Icon";

const LINKS = [
  { label: "Features", href: "#features" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Pricing", href: "#pricing" },
  { label: "FAQs", href: "#faqs" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-[#DCE7E2] bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1440px] items-center gap-8 px-5 sm:px-8 lg:px-12">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Hostel Munshi home">
          <Icon name="hostel-logo" size={44} label="Hostel Munshi logo" />
          <span className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[22px] font-extrabold tracking-[-0.03em] text-[#10231F]">
            Hostel <span className="text-[#087F5B]">Munshi</span>
          </span>
        </Link>

        <span className="hidden h-9 w-px bg-[#DCE7E2] lg:block" aria-hidden="true" />

        <nav className="mx-auto hidden items-center gap-10 lg:flex" aria-label="Main">
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={l.href}
              className="text-[15.5px] font-medium text-[#2C3E35] transition-colors hover:text-[#087F5B]"
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-3 lg:ml-0">
          <Link
            href="/login"
            className="hidden rounded-xl border border-[#CFE3D6] bg-white px-6 py-3 text-[15px] font-semibold text-[#10231F] transition hover:border-[#087F5B] hover:bg-[#E8F5EE] sm:inline-flex"
          >
            Login
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-br from-[#0E9F6E] to-[#076B45] px-6 py-3 text-[15px] font-semibold text-white shadow-[0_10px_24px_-8px_rgba(8,127,91,0.55)] transition hover:-translate-y-px hover:shadow-[0_14px_30px_-8px_rgba(8,127,91,0.6)]"
          >
            Get Started
            <Icon name="arrow-right" size={17} invert />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            className="rounded-lg p-2 text-[#10231F] lg:hidden"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <nav className="border-t border-[#DCE7E2] bg-white px-5 pb-5 pt-2 lg:hidden" aria-label="Mobile">
          {LINKS.map((l) => (
            <a
              key={l.label}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block border-b border-[#EFF6F1] py-3.5 text-base font-medium text-[#10231F] last:border-none"
            >
              {l.label}
            </a>
          ))}
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="mt-3 block rounded-xl border border-[#CFE3D6] px-6 py-3 text-center text-[15px] font-semibold text-[#10231F]"
          >
            Login
          </Link>
        </nav>
      )}
    </header>
  );
}
