import FeatureCard from "./FeatureCard";
import { FEATURE_CARDS } from "./featureCards";

export default function Features() {
  return (
    <section id="features" className="scroll-mt-24 bg-[#F8F9F6] py-12 sm:py-14 lg:py-24">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <header className="mx-auto max-w-[720px] text-center">
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-[#087D5D] sm:text-[13px]">
            Powerful features. Simple management.
          </p>
          <h2 className="mt-4 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-bold leading-[1.15] tracking-[-0.02em] text-[#142820] sm:text-[44px] lg:text-[48px]">
            Everything you need to run your hostel.
          </h2>
          <p className="mt-4 text-base font-normal leading-relaxed text-[#68766F] sm:text-lg">
            Simplify everyday operations, stay organized, and focus on growing your hostel business.
          </p>
        </header>

        <ul
          className="mt-12 grid list-none grid-cols-1 gap-6 sm:mt-14 sm:grid-cols-2 lg:grid-cols-3"
          role="list"
        >
          {FEATURE_CARDS.map((feature) => (
            <li key={feature.title} className="min-w-0">
              <FeatureCard icon={feature.icon} title={feature.title} description={feature.description} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}