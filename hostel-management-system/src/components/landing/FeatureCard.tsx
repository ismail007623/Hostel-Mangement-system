import type { LucideIcon } from "lucide-react";

export type FeatureCardProps = {
  icon: LucideIcon;
  title: string;
  description: string;
};

export default function FeatureCard({ icon: Icon, title, description }: FeatureCardProps) {
  return (
    <article className="flex h-full flex-col rounded-2xl border border-[#E3EAE5] bg-white p-5 transition-colors duration-200 ease-out hover:border-[#087D5D] motion-reduce:transition-none sm:p-7">
      <div
        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EAF4EE]"
        aria-hidden
      >
        <Icon className="h-6 w-6 text-[#087D5D]" strokeWidth={2} />
      </div>
      <h3 className="mt-5 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[20px] font-semibold leading-snug text-[#142820]">
        {title}
      </h3>
      <p className="mt-2.5 text-[15px] font-normal leading-[1.65] text-[#68766F] sm:text-base">{description}</p>
    </article>
  );
}