import Link from "next/link";
import Icon from "./Icon";

export default function FinalCta() {
  return (
    <section className="bg-white py-8 sm:py-12">
      <div
        data-reveal
        className="mx-auto max-w-[1280px] overflow-hidden rounded-[28px] bg-[#0C3B2E] px-6 py-14 text-white sm:px-12 lg:px-16"
      >
        <div className="max-w-[640px]">
          <h2 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-extrabold tracking-[-0.03em] sm:text-[40px]">
            Put rooms, residents, and rent on the same page.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-[#D5E6DC]">
            If your hostel already has an account, log in and continue from the dashboard. Occupancy, pending payments, and resident records will be waiting there.
          </p>
          <Link
            href="/login"
            className="mt-8 inline-flex items-center gap-2.5 rounded-[14px] bg-white px-6 py-3.5 text-[15px] font-semibold text-[#0C3B2E] transition hover:bg-[#E8F5EE]"
          >
            Get Started
            <Icon name="arrow-right" size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}