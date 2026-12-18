// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handle, ApiError } from "@/server/envelope";
import { requireResident } from "@/server/auth";
import { prisma } from "@/server/db";
import * as paymentService from "@/server/services/admin/paymentService";
import { buildReceiptPdf } from "@/server/services/admin/receiptService";

// Download the PDF receipt for one of the resident's own payments.
// Receipts exist only for decided payments — a pending payment has
// not been approved yet, so there is nothing to receipt.
export const GET = handle(async (req, ctx) => {
  const user = await requireResident(req);
  const paymentId = Number(ctx.params.paymentId);
  const resident = await prisma.resident.findFirst({ where: { userId: user.id } });
  if (!resident) throw new ApiError(404, "Resident profile not found");
  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.residentId !== resident.id) {
    throw new ApiError(404, "Payment not found");
  }
  if (payment.status === "pending") {
    throw new ApiError(400, "Receipt is available after approval");
  }
  let data;
  try {
    data = await paymentService.getReceiptData(user.hostelId, paymentId);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      throw new ApiError(404, "Payment not found");
    }
    throw err;
  }
  const pdf = await buildReceiptPdf(data);
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="receipt-${data.reference}.pdf"`,
    },
  });
});
