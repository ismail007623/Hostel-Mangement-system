"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { NAV_LINKS } from "./content";

type NavHref = (typeof NAV_LINKS)[number]["href"];

const SECTION_IDS = NAV_LINKS.map((link) => link.href.replace("#", ""));
const SCROLL_GAP_PX = 8;

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeHref, setActiveHref] = useState<NavHref | null>(null);
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const headerRef = useRef<HTMLElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<Partial<Record<string, HTMLAnchorElement | null>>>({});
  const ratiosRef = useRef<Map<string, number>>(new Map());

  const syncIndicator = useCallback(() => {
    if (!activeHref) {
      setIndicator((prev) => ({ ...prev, ready: false }));
      return;
    }
    const pill = pillRef.current;
    const link = linkRefs.current[activeHref];
    if (!pill || !link) return;
    const pillRect = pill.getBoundingClientRect();
    const linkRect = link.getBoundingClientRect();
    setIndicator({
      left: linkRect.left - pillRect.left,
      width: linkRect.width,
      ready: true,
    });
  }, [activeHref]);

  const getNavHeight = useCallback(() => headerRef.current?.offsetHeight ?? 72, []);

  const navigateToSection = useCallback(
    (e: MouseEvent<HTMLAnchorElement>, href: NavHref) => {
      e.preventDefault();
      const id = href.replace("#", "");
      const el = document.getElementById(id);
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - getNavHeight() - SCROLL_GAP_PX;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      history.pushState(null, "", href);
      setActiveHref(href);
    },
    [getNavHeight],
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 6);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (sections.length === 0) return;

    let observer: IntersectionObserver | null = null;

    const pickFromRatios = () => {
      let bestId: string | null = null;
      let bestRatio = 0;
      for (const [id, ratio] of ratiosRef.current) {
        if (ratio > bestRatio) {
          bestRatio = ratio;
          bestId = id;
        }
      }
      if (bestId && bestRatio > 0.05) {
        setActiveHref(`#${bestId}` as NavHref);
      } else {
        setActiveHref(null);
      }
    };

    const setupObserver = () => {
      observer?.disconnect();
      const h = headerRef.current?.offsetHeight ?? 72;
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            ratiosRef.current.set(entry.target.id, entry.intersectionRatio);
          }
          pickFromRatios();
        },
        {
          rootMargin: `-${h + SCROLL_GAP_PX}px 0px -50% 0px`,
          threshold: [0, 0.05, 0.1, 0.2, 0.35, 0.5],
        },
      );
      sections.forEach((el) => observer?.observe(el));
    };

    setupObserver();

    const ro = new ResizeObserver(() => setupObserver());
    const header = headerRef.current;
    if (header) ro.observe(header);

    return () => {
      observer?.disconnect();
      ro.disconnect();
      ratiosRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const onHash = () => {
      const hash = window.location.hash;
      const match = NAV_LINKS.find((l) => l.href === hash);
      if (match) setActiveHref(match.href);
      else if (!hash) setActiveHref("#home");
    };
    onHash();
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useLayoutEffect(() => {
    syncIndicator();
  }, [activeHref, syncIndicator]);

  useEffect(() => {
    const pill = pillRef.current;
    if (!pill) return;
    const ro = new ResizeObserver(() => syncIndicator());
    ro.observe(pill);
    window.addEventListener("resize", syncIndicator);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncIndicator);
    };
  }, [syncIndicator]);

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
      ref={headerRef}
      className={`sticky top-0 z-50 w-full border-b transition-[background-color,box-shadow,border-color] duration-200 motion-reduce:transition-none ${
        scrolled
          ? "border-[#E5EBE8] bg-[#F8F9F6] shadow-[0_1px_3px_rgba(16,35,28,0.06)]"
          : "border-transparent bg-[#F8F9F6]"
      }`}
    >
      <div className="relative mx-auto flex h-[68px] max-w-[1280px] items-center justify-between px-5 sm:h-[72px] sm:px-8">
        <Link
          href="/"
          className="relative z-10 flex min-w-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2"
          aria-label="Hostel Munshi home"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/icons/hostel-munshi-logo.png"
            alt="Hostel Munshi"
            className="h-11 w-auto max-w-[220px] object-contain object-left sm:h-12 sm:max-w-[260px]"
          />
        </Link>

        <nav
          className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 lg:block"
          aria-label="Main"
        >
          <div
            ref={pillRef}
            className="relative inline-flex items-center rounded-full border border-[#E0E8E3] bg-[#EDF2EF] p-0.5"
          >
            <span
              aria-hidden
              className={`pointer-events-none absolute bottom-0.5 top-0.5 rounded-full bg-white shadow-[0_1px_2px_rgba(16,35,28,0.06)] transition-[left,width,opacity] duration-200 ease-out motion-reduce:transition-none ${
                indicator.ready ? "opacity-100" : "opacity-0"
              }`}
              style={{ left: indicator.left, width: indicator.width }}
            />
            {NAV_LINKS.map((link) => {
              const active = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  ref={(el) => {
                    linkRefs.current[link.href] = el;
                  }}
                  href={link.href}
                  onClick={(e) => navigateToSection(e, link.href)}
                  className={`relative z-[1] rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-1 ${
                    active ? "text-[#087F5B]" : "text-[#4A5C55] hover:text-[#087F5B]"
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
            className="hidden rounded-md text-[14px] font-medium text-[#10231F] transition-colors duration-200 hover:text-[#087F5B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2 sm:inline-block"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#087F5B] px-4 py-2 text-[13px] font-semibold text-white transition-colors duration-200 hover:bg-[#076B45] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2 sm:px-[18px] sm:text-[14px]"
          >
            Get started
            <ArrowRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden />
          </Link>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="rounded-lg p-2 text-[#10231F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] focus-visible:ring-offset-2 lg:hidden"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>

      {open ? (
        <nav id="mobile-nav" className="border-t border-[#E8EFEA] bg-[#F8F9F6] px-5 pb-5 pt-3 lg:hidden" aria-label="Mobile">
          <div className="mb-3 flex flex-col gap-0.5 rounded-xl border border-[#E0E8E3] bg-[#EDF2EF] p-0.5">
            {NAV_LINKS.map((link) => {
              const active = activeHref === link.href;
              return (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={(e) => {
                    navigateToSection(e, link.href);
                    setOpen(false);
                  }}
                  className={`rounded-[10px] px-3 py-2.5 text-[14px] font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B] ${
                    active ? "bg-white text-[#087F5B]" : "text-[#10231F]"
                  }`}
                  aria-current={active ? "location" : undefined}
                >
                  {link.label}
                </a>
              );
            })}
          </div>
          <Link
            href="/login"
            onClick={() => setOpen(false)}
            className="block rounded-md py-2 text-center text-[14px] font-medium text-[#10231F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F5B]"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            onClick={() => setOpen(false)}
            className="mt-2 flex items-center justify-center gap-2 rounded-full bg-[#087F5B] px-6 py-2.5 text-[14px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#087F5B]"
          >
            Get started
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.25} aria-hidden />
          </Link>
        </nav>
      ) : null}
    </header>
  );
}