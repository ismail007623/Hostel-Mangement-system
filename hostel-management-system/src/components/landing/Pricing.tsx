import Link from "next/link";
import Icon from "./Icon";
import { PLANS } from "./content";

function formatPrice(value: number) {
  return `Rs ${value.toLocaleString("en-PK")}`;
}

export default function Pricing() {
  return (
    <section id="pricing" className="scroll-mt-24 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div data-reveal className="mx-auto max-w-[620px] text-center">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#087F5B]">Pricing</p>
          <h2 className="mt-3 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[40px]">
            Monthly plans, listed in rupees.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-[#526560]">
            Compare what each plan covers. Online checkout is not available yet. If you already have an account, log in to continue.
          </p>
        </div>

        <div data-reveal className="mt-12 grid gap-5 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <article
              key={plan.id}
              className={`flex flex-col rounded-2xl border p-6 sm:p-7 ${
                plan.recommended
                  ? "border-[#087F5B] bg-[#F4FBF7] shadow-[0_18px_40px_-28px_rgba(8,127,91,0.55)]"
                  : "border-[#DCE7E2] bg-white"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[22px] font-extrabold text-[#10231F]">
                  {plan.name}
                </h3>
                {plan.recommended ? (
                  <span className="text-[12px] font-semibold uppercase tracking-[0.12em] text-[#087F5B]">Recommended</span>
                ) : null}
              </div>
              <p className="mt-3 text-[14px] leading-6 text-[#526560]">{plan.description}</p>
              <p className="mt-6 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[36px] font-extrabold tracking-[-0.03em] text-[#10231F]">
                {formatPrice(plan.price)}
                <span className="ml-1 text-[14px] font-semibold text-[#5B6E68]">/ month</span>
              </p>
              <ul className="mt-6 flex-1 space-y-3">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5 text-[14px] text-[#10231F]">
                    <Icon name="check" size={16} className="mt-0.5" />
                    {feature}
                  </li>
                ))}
              </ul>
              <Link
                href="/signup"
                className={`mt-8 inline-flex h-11 items-center justify-center rounded-xl text-[14px] font-semibold transition ${
                  plan.recommended
                    ? "bg-[#087F5B] text-white hover:bg-[#076B45]"
                    : "border border-[#CFE3D6] text-[#10231F] hover:border-[#087F5B] hover:bg-[#E8F5EE]"
                }`}
              >
                {plan.cta}
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}