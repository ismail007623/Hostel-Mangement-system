// API routes are always dynamic (auth headers + live DB data).
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { handle, ApiError } from "@/server/envelope";
import { requireAdmin } from "@/server/auth";
import * as paymentService from "@/server/services/admin/paymentService";
import { buildReceiptPdf } from "@/server/services/admin/receiptService";

// Download the PDF receipt for one payment.
export const GET = handle(async (req, ctx) => {
  const user = await requireAdmin(req);
  const paymentId = Number(ctx.params.paymentId);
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
