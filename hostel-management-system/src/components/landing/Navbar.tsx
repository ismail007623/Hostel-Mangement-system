"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { NAV_LINKS } from "./content";

const SECTION_IDS = NAV_LINKS.map((link) => link.href.replace("#", ""));

function readHash(): string {
  if (typeof window === "undefined") return NAV_LINKS[0].href;
  const hash = window.location.hash;
  return NAV_LINKS.some((l) => l.href === hash) ? hash : NAV_LINKS[0].href;
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHref, setActiveHref] = useState<string>(NAV_LINKS[0].href);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setActiveHref(readHash());
    const onHash = () => setActiveHref(readHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        const top = visible[0];
        if (top?.target.id) {
          setActiveHref(`#${top.target.id}`);
        }
      },
      {
        rootMargin: "-40% 0px -45% 0px",
        threshold: [0, 0.15, 0.35, 0.55],
      },
    );

    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-[background-color,box-shadow] duration-200 ${
        scrolled
          ? "bg-white/90 shadow-[0_10px_30px_-20px_rgba(16,35,28,0.25)] backdrop-blur-md supports-[backdrop-filter]:bg-white/80"
          : "bg-[#FCFDFC]/95 supports-[backdrop-filter]:bg-[#FCFDFC]/80"
      }`}
    >
      <div className="relative mx-auto flex h-[72px] max-w-[1280px] items-center justify-between px-5 sm:h-[76px] sm:px-8">
        <Link
          href="/"
          className="relative z-10 flex min-w-0 items-center gap-2.5"
          aria-label="Hostel Munshi home"
        >
          <Icon name="hostel-logo" size={32} label="Hostel Munshi logo" />
          <span className="whitespace-nowrap font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[17px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[19px]">
            Hostel<span className="text-[#087F5B]">Munshi</span>
          </span>
        </Link>

        <nav
          className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 lg:block"
          aria-label="Main"
        >
          <div className="inline-flex items-center rounded-full border border-[#E3EAE6] bg-[#EEF2F0] p-1">
            {NAV_LINKS.map((link) => {
              const active = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  className={`rounded-full px-4 py-2 text-[13px] font-medium transition-colors sm:px-[18px] sm:text-[14px] ${
                    active
                      ? "bg-white text-[#087F5B] shadow-[0_1px_4px_rgba(16,35,28,0.08)]"
                      : "text-[#4A5C55] hover:text-[#087F5B]"
                  }`}
                  aria-current={active ? "location" : undefined}
                >
                  {link.label}
                </a>
              );
            })}
          </div>
        </nav>

        <div className="relative z-10 flex items-center gap-2 sm:gap-4">
          <Link
            href="/login"
            className="hidden text-[14px] font-medium text-[#10231F] transition-colors hover:text-[#087F5B] sm:inline-block sm:text-[15px]"
          >
            Log in
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#087F5B] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#076B45] sm:gap-2 sm:px-5 sm:py-2.5 sm:text-[15px]"
          >
            Get started
            <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2.25} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="rounded-lg p-2 text-[#10231F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] lg:hidden"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <nav id="mobile-nav" className="border-t border-[#E8EFEA] bg-white px-5 pb-5 pt-3 lg:hidden" aria-label="Mobile">
          <div className="mb-3 flex flex-col gap-1 rounded-2xl border border-[#E3EAE6] bg-[#EEF2F0] p-1">
            {NAV_LINKS.map((link) => {
              const active = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className={`rounded-xl px-4 py-3 text-[15px] font-medium ${
                    active ? "bg-white text-[#087F5B] shadow-sm" : "text-[#10231F]"
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </div>
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="block py-2 text-center text-[15px] font-medium text-[#10231F]"
          >
            Log in
          </Link>
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#087F5B] px-6 py-3 text-[15px] font-semibold text-white"
          >
            Get started
            <ArrowRight className="h-4 w-4" strokeWidth={2.25} aria-hidden />
          </Link>
        </nav>
      ) : null}
    </header>
  );
}