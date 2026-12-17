"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingUp, type LucideIcon } from "lucide-react";
import { formatRs } from "@/lib/api";
import { Card, Skeleton } from "@/components/ui";
import type { MonthPoint } from "./types";

function ChartEmpty({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-active text-brand">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <p className="mt-3 text-sm font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-xs text-xs text-muted">{description}</p>
    </div>
  );
}

const BRAND = "#103D30";
const SUCCESS = "#28805A";
const MUTED_BAR = "#94A3B8";

function hasResidentData(months: MonthPoint[]): boolean {
  return months.some((m) => m.new_residents > 0 || m.departed_residents > 0);
}

function hasRentData(months: MonthPoint[]): boolean {
  return months.some((m) => m.rent_collected > 0);
}

function ChartTooltipBox({
  active,
  payload,
  label,
  currency = false,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  currency?: boolean;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-modal">
      <p className="mb-1 font-semibold text-ink">{label}</p>
      <ul className="grid gap-0.5">
        {payload.map((p) => (
          <li key={String(p.name)} className="flex items-center gap-2 text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
            <span>{p.name}:</span>
            <span className="font-semibold text-ink">
              {currency ? formatRs(Number(p.value ?? 0)) : Number(p.value ?? 0)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AnalyticsSection({
  months,
  loading,
  error,
}: {
  months: MonthPoint[] | null;
  loading: boolean;
  error: string | null;
}) {
  return (
    <section aria-label="Analytics" className="grid gap-4 lg:grid-cols-2">
      <Card className="flex min-h-[280px] flex-col p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-ink">Resident Trends</h2>
          <p className="mt-0.5 text-sm text-muted">New vs departed — last 6 months</p>
        </div>
        {loading ? (
          <Skeleton className="flex-1" lines={8} />
        ) : error ? (
          <p className="text-sm font-semibold text-danger">{error}</p>
        ) : !months || !hasResidentData(months) ? (
          <ChartEmpty
            icon={BarChart3}
            title="No resident movement yet"
            description="New and departed resident counts will appear here once residents join or check out."
          />
        ) : (
          <div className="min-h-[220px] flex-1">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={months} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} width={32} />
                <Tooltip content={<ChartTooltipBox />} cursor={{ fill: "rgba(16,61,48,0.04)" }} />
                <Legend
                  wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
                  formatter={(value) => <span className="break-words text-xs text-muted">{value}</span>}
                />
                <Bar dataKey="new_residents" name="New" fill={SUCCESS} radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="departed_residents" name="Departed" fill={MUTED_BAR} radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card className="flex min-h-[280px] flex-col p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-ink">Rent Collection Trends</h2>
          <p className="mt-0.5 text-sm text-muted">Approved payments — last 6 months</p>
        </div>
        {loading ? (
          <Skeleton className="flex-1" lines={8} />
        ) : error ? (
          <p className="text-sm font-semibold text-danger">{error}</p>
        ) : !months || !hasRentData(months) ? (
          <ChartEmpty
            icon={TrendingUp}
            title="No collection history yet"
            description="Monthly rent collection will appear here after approved payments are recorded."
          />
        ) : (
          <div className="min-h-[220px] flex-1">
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={months} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8E5" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#64748B", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: "#64748B", fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))}
                />
                <Tooltip content={<ChartTooltipBox currency />} />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Line
                  type="monotone"
                  dataKey="rent_collected"
                  name="Collected"
                  stroke={BRAND}
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: BRAND }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </section>
  );
}
