// Date helpers for the rent cycle, ported from app/utils/date_utils.py.
// Rent rule (locked): due date = start date + rent duration (30 days).
// The next due date advances from the previous due date, not from the
// payment date, so a late payer does not gain extra days.
//
// All dates are plain calendar dates handled in UTC to avoid
// timezone drift; the API speaks YYYY-MM-DD strings, as before.

export function toISODate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function parseDate(value: string): Date {
  // Accept YYYY-MM-DD (what the frontend sends).
  const [y, m, d] = value.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function today(): Date {
  // The hostel's day boundary is Pakistan time, wherever the server
  // runs — rent due/overdue flips at midnight PKT, as it did when
  // the Python backend ran on a Pakistan-time machine.
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  return parseDate(parts);
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export function nextDueDate(startDate: Date, durationDays = 30): Date {
  return addDays(startDate, durationDays);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}
