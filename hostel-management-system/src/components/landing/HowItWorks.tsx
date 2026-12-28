import { HOW_IT_WORKS } from "./content";

export default function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-24 bg-[#F4F8F6] py-20 sm:py-24">
      <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
        <div data-reveal className="max-w-[620px]">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#087F5B]">How it works</p>
          <h2 className="mt-3 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[32px] font-extrabold tracking-[-0.03em] text-[#10231F] sm:text-[40px]">
            Four steps from an empty setup to a working month.
          </h2>
          <p className="mt-4 text-[16px] leading-7 text-[#526560]">
            The sequence follows the real admin workflow: configure the hostel, place residents, collect rent, then read the dashboard.
          </p>
        </div>

        <ol data-reveal className="relative mt-14 grid gap-10 lg:grid-cols-4 lg:gap-8">
          <span
            aria-hidden="true"
            className="absolute left-[18px] top-3 hidden h-[calc(100%-1.5rem)] w-px bg-[#C9DDD2] max-lg:block lg:left-0 lg:right-0 lg:top-[18px] lg:block lg:h-px lg:w-auto"
          />
          {HOW_IT_WORKS.map((item) => (
            <li key={item.step} className="relative pl-12 lg:pl-0 lg:pt-12">
              <span className="absolute left-0 top-0 grid h-9 w-9 place-items-center rounded-full bg-[#087F5B] font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[12px] font-extrabold text-white lg:left-0">
                {item.step}
              </span>
              <h3 className="font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[20px] font-extrabold tracking-[-0.02em] text-[#10231F]">
                {item.title}
              </h3>
              <p className="mt-2 text-[14.5px] leading-7 text-[#526560]">{item.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}