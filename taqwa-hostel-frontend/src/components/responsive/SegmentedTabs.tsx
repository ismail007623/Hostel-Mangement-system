"use client";

export function SegmentedTabs<T extends string>({
  tabs,
  value,
  onChange,
  "aria-label": ariaLabel,
  className = "",
}: {
  tabs: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex gap-1 rounded-card border border-line bg-page p-1 ${className}`}
    >
      {tabs.map((t) => {
        const selected = value === t.id;
        return (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(t.id)}
            className={`min-h-10 flex-1 rounded-[10px] px-3 text-sm font-semibold transition-colors ${
              selected ? "bg-brand text-white shadow-sm" : "bg-transparent text-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );
}
