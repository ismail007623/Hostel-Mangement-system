"use client";

import type { ReactNode } from "react";
import { Pagination, Skeleton } from "@/components/ui";

export function ResponsiveDataView({
  loading,
  empty,
  table,
  cards,
  page,
  pages,
  total,
  onPage,
}: {
  loading?: boolean;
  empty?: ReactNode;
  table: ReactNode;
  cards: ReactNode;
  page?: number;
  pages?: number;
  total?: number;
  onPage?: (p: number) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-3 rounded-card border border-line bg-white p-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} lines={1} className="h-14" />
        ))}
      </div>
    );
  }

  if (empty) return <>{empty}</>;

  return (
    <>
      <div className="hidden lg:block">{table}</div>
      <div className="grid gap-2.5 lg:hidden">{cards}</div>
      {pages !== undefined && onPage && page !== undefined ? (
        <div className="mt-3">
          <Pagination page={page} pages={pages} total={total} onPage={onPage} />
        </div>
      ) : null}
    </>
  );
}
