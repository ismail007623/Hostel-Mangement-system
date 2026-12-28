"use client";

import Link from "next/link";
import Icon from "./Icon";
import ProductPreview from "./ProductPreview";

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
    <section className="relative bg-[#FCFDFC]">
      <div className="relative mx-auto grid max-w-[1280px] items-center gap-12 px-5 py-14 sm:px-8 lg:grid-cols-[minmax(0,0.86fr)_minmax(0,1.14fr)] lg:gap-8 lg:py-[72px]">
        <div className="max-w-[560px]">
          <span
            data-hero
            className="inline-flex items-center gap-2 rounded-full bg-[#E8F5EE] px-3.5 py-1.5 text-[13px] font-semibold text-[#103C30]"
          >
            <Icon name="lightning" size={14} />
            Hostel Management Platform
          </span>

          <h1
            data-hero
            className="mt-6 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[38px] font-extrabold leading-[1.12] tracking-[-0.035em] text-[#10231F] sm:text-[50px] xl:text-[56px]"
          >
            Run Your Hostel
            <span className="mt-1 block text-[#087F5B]">
              <span className="relative inline-block">
                Smartly
                <Underline />
              </span>
              {" &"}
            </span>
            <span className="relative mt-1 inline-block text-[#087F5B]">
              Effortlessly
              <Underline />
            </span>
          </h1>

          <p data-hero className="mt-6 max-w-[500px] text-[17px] leading-[1.7] text-[#526560] sm:text-[18px]">
            Manage rooms, residents, rent, and payments from one powerful platform. Less paperwork, no more chaos.
          </p>

          <div data-hero className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex items-center gap-2.5 rounded-[14px] bg-[#087F5B] px-7 py-3.5 text-[15px] font-semibold text-white shadow-[0_12px_28px_-12px_rgba(8,127,91,0.7)] transition hover:bg-[#076B45]"
            >
              Get Started
              <Icon name="arrow-right" size={16} invert />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex items-center gap-2.5 rounded-[14px] border border-[#CFE3D6] bg-white px-7 py-3.5 text-[15px] font-semibold text-[#10231F] transition hover:border-[#087F5B] hover:bg-[#E8F5EE]"
            >
              <Icon name="book-demo" size={17} />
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

        <div data-hero-preview className="relative lg:pl-2">
          <ProductPreview variant="dashboard" featured />
        </div>
      </div>
    </section>
  );
}