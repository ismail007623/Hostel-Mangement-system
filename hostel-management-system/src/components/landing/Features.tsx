"use client";

import { useState } from "react";
import Icon from "./Icon";
import ProductPreview from "./ProductPreview";
import { FEATURE_TABS } from "./content";

const TAB_PREVIEW = {
  rooms: "rooms",
  residents: "dashboard",
  rent: "rent",
  dashboard: "dashboard",
} as const;

export default function Features() {
  const [active, setActive] = useState<(typeof FEATURE_TABS)[number]["id"]>("rooms");
  const current = FEATURE_TABS.find((tab) => tab.id === active) ?? FEATURE_TABS[0];

  return (
    <section id="features" className="scroll-mt-24 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div data-reveal className="max-w-[640px]">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#087F5B]">Features</p>
          <h2 className="mt-3 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[40px]">
            Built around the work a hostel actually repeats.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-[#526560]">
            Hostel Munshi keeps occupancy, resident records, and rent in the same system, so the office is not split across a diary, a spreadsheet, and a phone gallery.
          </p>
        </div>

        <div data-reveal className="mt-12 grid items-start gap-10 lg:grid-cols-[280px_1fr]">
          <div role="tablist" aria-label="Product features" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
            {FEATURE_TABS.map((tab) => {
              const selected = tab.id === active;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  id={`feature-tab-${tab.id}`}
                  aria-controls={`feature-panel-${tab.id}`}
                  onClick={() => setActive(tab.id)}
                  className={`min-w-max rounded-lg px-4 py-3 text-left text-[15px] font-semibold transition lg:min-w-0 ${
                    selected ? "bg-[#E8F5EE] text-[#087F5B]" : "text-[#2C3E35] hover:bg-[#F4F8F6]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            id={`feature-panel-${current.id}`}
            aria-labelledby={`feature-tab-${current.id}`}
            className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr]"
          >
            <div>
              <h3 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[26px] font-extrabold tracking-[-0.03em] text-[#10231F]">
                {current.title}
              </h3>
              <p className="mt-3 text-[15px] leading-7 text-[#526560]">{current.body}</p>
              <ul className="mt-6 space-y-3">
                {current.points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5 text-[14px] font-medium text-[#10231F]">
                    <Icon name="check" size={16} className="mt-0.5" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <ProductPreview variant={TAB_PREVIEW[current.id]} />
          </div>
        </div>

        <div data-reveal className="mt-24 grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
          <div>
            <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#087F5B]">Payments</p>
            <h3 className="mt-3 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[28px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[34px]">
              A screenshot is not a receipt until you approve it.
            </h3>
            <p className="mt-4 text-[16px] leading-7 text-[#526560]">
              Residents can upload proof from their portal. The payment stays pending until the admin reviews it. Rejected or reversed amounts never inflate collected rent, and approved payments can be downloaded as PDF receipts.
            </p>
          </div>
          <ProductPreview variant="payments" />
        </div>

        <div data-reveal className="mt-24 grid gap-10 border-t border-[#E4EEE8] pt-16 lg:grid-cols-2 lg:gap-16">
          <div>
            <h3 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[24px] font-extrabold tracking-[-0.03em] text-[#10231F]">
              Residents get their own portal
            </h3>
            <p className="mt-3 text-[15px] leading-7 text-[#526560]">
              After approval, a resident can see the assigned room, current rent, extra charges, and payment history, then submit the next payment for review.
            </p>
          </div>
          <div>
            <h3 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[24px] font-extrabold tracking-[-0.03em] text-[#10231F]">
              Settings stay with the hostel
            </h3>
            <p className="mt-3 text-[15px] leading-7 text-[#526560]">
              Rent rules, grace days, payment accounts, house policies, and an audit log of setting changes live in admin settings, so the operating rules are not stored in chat threads.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}