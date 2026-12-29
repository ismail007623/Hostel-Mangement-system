import Image from "next/image";
import { AlertCircle, Check } from "lucide-react";
import type { HeroMetric } from "./heroMetrics";

export default function HeroMetricCard({ metric }: { metric: HeroMetric }) {
  const { icon: Icon, label, value, valueAccent, footer } = metric;

  return (
    <div className="flex w-full flex-col rounded-2xl border border-[#E6EBE8] bg-[#FFFEFE] p-3.5 shadow-[0_8px_24px_rgba(16,35,28,0.08)] sm:p-4">
      <div className="flex items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EEF6F1]">
          <Icon className="h-4 w-4 text-[#087D5D]" strokeWidth={2.25} aria-hidden />
        </div>
        <p className="text-[12px] font-medium leading-none text-[#6B7F76] sm:text-[13px]">{label}</p>
      </div>

      <p
        className={`mt-2.5 font-[family-name:'Plus_Jakarta_Sans',Inter,sans-serif] text-[20px] font-extrabold leading-none tracking-tight sm:text-[22px] ${
          valueAccent ? "text-[#087F5B]" : "text-[#142820]"
        }`}
      >
        {value}
      </p>

      <div className="mt-3">
        {footer.type === "progress" && (
          <>
            <div className="h-1.5 overflow-hidden rounded-full bg-[#E8EFEB]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#12A35F] to-[#087F5B]"
                style={{ width: `${footer.percent}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] font-medium leading-snug text-[#087F5B] sm:text-[12px]">
              {footer.caption}
            </p>
          </>
        )}

        {footer.type === "status" && (
          <div className="flex items-start gap-1.5 text-[11px] font-medium leading-snug text-[#68766F] sm:text-[12px]">
            {footer.tone === "warning" ? (
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" aria-hidden />
            ) : (
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" aria-hidden />
            )}
            <span>{footer.caption}</span>
          </div>
        )}

        {footer.type === "chart" && (
          <>
            <div className="relative h-6 w-full">
              <Image
                src="/images/hero/revenue-bars.png"
                alt=""
                width={120}
                height={40}
                className="h-6 w-auto max-w-full object-contain object-left opacity-90"
              />
            </div>
            <div className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium leading-snug text-[#68766F] sm:text-[12px]">
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087F5B]" aria-hidden />
              <span>{footer.caption}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
