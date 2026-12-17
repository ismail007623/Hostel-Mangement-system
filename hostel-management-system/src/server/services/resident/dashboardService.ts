import type { User } from "@prisma/client";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { diffDays, toISODate, today } from "@/server/dates";
import { getMyRoom, residentForUser } from "@/server/services/resident/profileService";
import {
  ensureCyclesForResident,
  getResidentLedger,
} from "@/server/services/resident/rentService";
import { listPaymentsForResident } from "@/server/services/admin/paymentService";

// Resident dashboard: one call for the portal home page.
// Everything comes from the backend — the frontend never sums cycles
// or payments itself. The resident id is always taken from the JWT.
// Ported 1:1 from app/services/resident/dashboard_service.py.

/**
 * Return the resident's dashboard: room, rent totals, status,
 * pending payments, and the hostel contact for the WhatsApp action.
 */
export async function getDashboard(user: User): Promise<Record<string, unknown>> {
  const resident = await residentForUser(user);
  if (resident === null) {
    throw new ApiError(404, "Resident profile not found");
  }
  // Continuous billing: create any cycles that started while
  // the server was down before reading the totals.
  await ensureCyclesForResident(resident);
  const room = await getMyRoom(user);
  const ledger = (await getResidentLedger(user.hostelId, resident.id)) as Record<
    string,
    any
  >;
  const payments = (await listPaymentsForResident(resident.id)) as Array<
    Record<string, any>
  >;
  const pending = payments.filter((p) => p.status === "pending");
  const approved = payments.filter((p) => p.status === "approved");
  const openCycles = (ledger.cycles as Array<Record<string, any>>).filter(
    (c) => c.remaining > 0,
  );
  let nextDue: string | null = null;
  if (openCycles.length > 0) {
    nextDue = openCycles.reduce(
      (min, c) => (c.due_date < min ? c.due_date : min),
      openCycles[0].due_date as string,
    );
  }
  const hostel = await prisma.hostel.findUnique({ where: { id: user.hostelId } });
  let noticeRemainingDays: number | null = null;
  if (resident.status === "on_notice" && resident.expectedCheckoutDate) {
    noticeRemainingDays = diffDays(today(), resident.expectedCheckoutDate);
  }
  return {
    full_name: user.fullName,
    phone: user.phone,
    status: resident.status,
    notice_date: resident.noticeDate ? toISODate(resident.noticeDate) : null,
    expected_checkout_date: resident.expectedCheckoutDate
      ? toISODate(resident.expectedCheckoutDate)
      : null,
    notice_remaining_days: noticeRemainingDays,
    checkout_date: resident.checkoutDate ? toISODate(resident.checkoutDate) : null,
    room: {
      hostel_name: room.hostel_name ?? null,
      building_name: room.building_name ?? null,
      room_number: room.room_number ?? null,
      seat_label: room.seat_label ?? null,
      seat_count: room.seat_count ?? null,
    },
    monthly_total: room.monthly_total || resident.monthlyRent,
    monthly_rent: resident.monthlyRent,
    outstanding: ledger.total_outstanding,
    total_paid: ledger.total_paid,
    total_expected: ledger.total_expected,
    previous_unpaid: ledger.previous_unpaid,
    open_cycles_count: ledger.open_cycles_count,
    next_due_date: nextDue,
    security_paid: resident.securityPaid,
    pending_payments_count: pending.length,
    pending_payments_amount: pending.reduce((sum, p) => sum + p.amount, 0),
    latest_approved_payment:
      approved.length > 0
        ? { id: approved[0].id, reference: approved[0].reference ?? null }
        : null,
    hostel: {
      name: hostel ? hostel.name : null,
      contact_phone: hostel ? hostel.contactPhone : null,
      whatsapp_number: hostel ? hostel.whatsappNumber : null,
    },
  };
}
