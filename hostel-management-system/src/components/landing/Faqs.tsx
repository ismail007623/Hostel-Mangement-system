"use client";

import { useId, useState } from "react";
import Icon from "./Icon";
import { FAQS } from "./content";

export default function Faqs() {
  const [open, setOpen] = useState(0);
  const baseId = useId();

  return (
    <section id="faqs" className="scroll-mt-24 bg-[#F4F8F6] py-20 sm:py-24">
      <div className="mx-auto grid max-w-[1280px] gap-12 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
        <div data-reveal>
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#087F5B]">FAQs</p>
          <h2 className="mt-3 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[40px]">
            Questions hostel owners usually ask first.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-[#526560]">
            Straight answers about login, seats, rent, and what residents can do after approval.
          </p>
        </div>

        <div data-reveal className="divide-y divide-[#D5E4DC] border-y border-[#D5E4DC]">
          {FAQS.map((item, index) => {
            const expanded = open === index;
            const buttonId = `${baseId}-button-${index}`;
            const panelId = `${baseId}-panel-${index}`;
            return (
              <div key={item.q}>
                <h3>
                  <button
                    type="button"
                    id={buttonId}
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => setOpen(expanded ? -1 : index)}
                    className="flex w-full items-center justify-between gap-4 py-5 text-left"
                  >
                    <span className="text-[16px] font-semibold text-[#10231F]">{item.q}</span>
                    <Icon
                      name="chevron-down"
                      size={16}
                      className={`transition-transform ${expanded ? "rotate-180" : ""}`}
                    />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  aria-hidden={!expanded}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${
                    expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="pb-5 pr-8 text-[15px] leading-7 text-[#526560]">{item.a}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}