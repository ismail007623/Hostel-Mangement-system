"use client";

import Link from "next/link";
import HeroSceneVisual from "./HeroSceneVisual";
import Icon from "./Icon";

const BENEFITS = [
  { icon: "save-time", label: "Save Time" },
  { icon: "prevent-revenue-loss", label: "Prevent Revenue Loss" },
  { icon: "stay-organized", label: "Stay Organized" },
];

function Underline() {
  return (
    <svg
      className="absolute -bottom-1 left-0 h-[10px] w-full"
      viewBox="0 0 300 12"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M3 9 C 80 3, 220 3, 297 8"
        fill="none"
        stroke="#12A35F"
        strokeWidth="4"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

export default function Hero() {
  return (
    <section id="home" className="relative scroll-mt-24 overflow-x-clip overflow-y-visible bg-[#F8F9F6]">
      <div className="relative mx-auto grid max-w-[1280px] items-start gap-10 px-5 py-12 sm:px-8 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-10 lg:py-16 xl:gap-12">
        <div className="max-w-[560px]">
          <h1
            data-hero
            className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[36px] font-extrabold leading-[1.12] tracking-[-0.035em] text-[#10231F] sm:text-[48px] xl:text-[54px]"
          >
            Run Your Hostel
            <span className="mt-1 block text-[#087F5B]">Smartly &</span>
            <span className="relative mt-1 inline-block text-[#087F5B]">
              Effortlessly
              <Underline />
            </span>
          </h1>

          <p data-hero className="mt-6 max-w-[500px] text-[17px] leading-[1.7] text-[#526560] sm:text-[18px]">
            Track rooms, manage residents, collect rent, and monitor your hostel&apos;s finances all from one simple platform.
          </p>

          <div data-hero className="mt-8 flex flex-wrap items-center gap-3">
            <Link
              href="/login"
              className="inline-flex h-12 items-center gap-2 rounded-[12px] bg-[#087F5B] px-6 text-[15px] font-semibold leading-none text-white shadow-[0_8px_18px_-8px_rgba(8,127,91,0.55)] transition hover:bg-[#076B45]"
            >
              Get started
              <Icon name="arrow-right" size={16} invert />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex h-12 items-center gap-2.5 rounded-[12px] border border-[#C9D6CF] bg-transparent px-5 text-[15px] font-semibold leading-none text-[#10231F] transition hover:border-[#087F5B] hover:bg-[#F8F9F6]"
            >
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border border-[#C9D6CF]">
                <svg width="8" height="10" viewBox="0 0 8 10" fill="currentColor" aria-hidden className="ml-px text-[#087F5B]">
                  <path d="M1 1.2v7.6L7.2 5 1 1.2Z" />
                </svg>
              </span>
              Book a Demo
            </a>
          </div>

          <ul data-hero className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-nowrap sm:items-center">
            {BENEFITS.map((benefit, index) => (
              <li
                key={benefit.label}
                className={`flex items-center gap-2 whitespace-nowrap text-[13.5px] font-semibold text-[#10231F] ${
                  index < BENEFITS.length - 1 ? "sm:mr-4 sm:border-r sm:border-[#D8EADF] sm:pr-4" : ""
                }`}
              >
                <Icon name={benefit.icon} size={18} />
                {benefit.label}
              </li>
            ))}
          </ul>
        </div>

        <div
          data-hero-preview
          className="relative flex w-full items-start justify-center lg:justify-end"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[42%] h-[58%] w-[72%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(8,127,91,0.07),transparent_70%)] blur-2xl"
          />
          <HeroSceneVisual />
        </div>
      </div>
    </section>
  );
}