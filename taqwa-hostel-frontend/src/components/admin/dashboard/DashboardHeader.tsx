"use client";

function greetingFor(hour: number): string {
  if (hour < 12) return "Good Morning";
  if (hour < 17) return "Good Afternoon";
  return "Good Evening";
}

function formatLongDate(d: Date): string {
  return d.toLocaleDateString("en-PK", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function DashboardHeader({ adminName }: { adminName: string }) {
  const now = new Date();
  const greeting = greetingFor(now.getHours());

  return (
    <header className="mb-1 flex flex-wrap items-start justify-between gap-2 sm:gap-4">
      <div className="min-w-0">
        <h1 className="break-words text-lg font-semibold tracking-tight text-ink sm:text-2xl">
          {greeting}
          {adminName ? `, ${adminName}` : ""}
        </h1>
        <p className="mt-0.5 hidden max-w-xl text-sm text-muted sm:block">
          Here is your hostel overview — occupancy, rent, and items that need attention.
        </p>
      </div>
      <p className="shrink-0 text-xs font-medium tabular-nums text-muted sm:text-sm">{formatLongDate(now)}</p>
    </header>
  );
}
