import Link from "next/link";
import { NAV_LINKS } from "./content";

export default function Footer() {
  return (
    <footer className="border-t border-[#DCE7E2] bg-[#F4F8F6]">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.3fr_0.7fr_0.7fr]">
        <div className="max-w-sm">
          <Link href="/" className="inline-flex items-center" aria-label="Hostel Munshi home">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/icons/hostel-munshi-logo.png"
              alt="Hostel Munshi"
              className="h-12 w-auto max-w-[240px] object-contain object-left"
            />
          </Link>
          <p className="mt-4 text-[14px] leading-7 text-[#526560]">
            Hostel management for rooms, residents, rent cycles, and payment review. Built for the daily work of running a hostel, not a generic office suite.
          </p>
        </div>

        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#087F5B]">Product</p>
          <ul className="mt-4 space-y-2.5">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="text-[14px] font-medium text-[#2C3E35] hover:text-[#087F5B]">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-[#087F5B]">Account</p>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link href="/login" className="text-[14px] font-medium text-[#2C3E35] hover:text-[#087F5B]">
                Log in
              </Link>
            </li>
            <li>
              <a href="#how-it-works" className="text-[14px] font-medium text-[#2C3E35] hover:text-[#087F5B]">
                How it works
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-[#DCE7E2]">
        <p className="mx-auto max-w-[1280px] px-5 py-5 text-[13px] text-[#5B6E68] sm:px-8">
          © {new Date().getFullYear()} Hostel Munshi. All rights reserved.
        </p>
      </div>
    </footer>
  );
}