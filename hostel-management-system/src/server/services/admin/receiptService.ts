// Rent receipt PDF generation (Phase 8).
// Ported from app/services/admin/receipt_service.py (reportlab -> pdf-lib).
//
// One page, no images: hostel header, receipt number, resident and
// accommodation, billing period, amount, method, transaction reference,
// remaining balance at the time of payment, and who recorded it.
// A reversed payment's receipt is stamped REVERSED.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { ReceiptData } from "@/server/services/admin/paymentService";

const BRAND = rgb(0x10 / 255, 0x3d / 255, 0x30 / 255);
const MUTED = rgb(0x64 / 255, 0x74 / 255, 0x8b / 255);
const LINE = rgb(0xe2 / 255, 0xe8 / 255, 0xe5 / 255);
const RED = rgb(0xdc / 255, 0x26 / 255, 0x26 / 255);
const BLACK = rgb(0, 0, 0);

const MM = 72 / 25.4;
// A5
const PAGE_WIDTH = 420.94;
const PAGE_HEIGHT = 595.28;
const LEFT = 16 * MM;
const RIGHT = PAGE_WIDTH - 16 * MM;
const TOP = PAGE_HEIGHT - 14 * MM;

function money(amount: number | null): string {
  if (amount === null || amount === undefined) return "—";
  return `Rs ${amount.toLocaleString("en-US")}`;
}

/** Standard Helvetica is WinAnsi; replace anything it cannot encode. */
function safeText(text: string): string {
  return text.replace(/[^\x20-\x7E -ÿ—–•·‘’“”]/g, "?");
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = safeText(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let line = words[0];
  for (const word of words.slice(1)) {
    const candidate = `${line} ${word}`;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  lines.push(line);
  return lines;
}

interface Cursor {
  page: PDFPage;
  y: number;
}

function drawWrapped(
  cursor: Cursor,
  text: string,
  font: PDFFont,
  size: number,
  leading: number,
  color = BLACK,
  maxWidth = RIGHT - LEFT,
): void {
  for (const line of wrapText(text, font, size, maxWidth)) {
    cursor.page.drawText(line, { x: LEFT, y: cursor.y - size, size, font, color });
    cursor.y -= leading;
  }
}

/** Render the receipt dict (from getReceiptData) as a PDF. */
export async function buildReceiptPdf(data: ReceiptData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Receipt ${data.reference}`);
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const cursor: Cursor = { page, y: TOP };

  drawWrapped(cursor, data.hostel_name, helveticaBold, 16, 20, BRAND);
  const contact = [data.hostel_address, data.hostel_phone].filter(Boolean).join(" · ");
  if (contact) drawWrapped(cursor, contact, helvetica, 9, 12, MUTED);
  cursor.y -= 4 * MM;
  drawWrapped(cursor, "RENT RECEIPT", helveticaBold, 11, 14, BRAND);
  if (data.status === "reversed") {
    drawWrapped(
      cursor,
      "REVERSED — see the reversal record for details.",
      helveticaBold,
      10,
      15,
      RED,
    );
  }
  cursor.y -= 3 * MM;

  const accommodation =
    [
      data.building_name,
      data.room_number ? `Room ${data.room_number}` : null,
      data.seat_label,
    ]
      .filter(Boolean)
      .join(" · ") || "—";
  const rows: [string, string, boolean][] = [
    ["Receipt no.", data.reference, true],
    ["Date", data.payment_date || "—", false],
    ["Resident", data.resident_name, true],
    ["Phone", data.resident_phone || "—", false],
    ["Accommodation", accommodation, false],
    ["Billing period", `${data.cycle_start || "—"} to ${data.cycle_due || "—"}`, false],
    [
      "Payment method",
      data.method + (data.method_detail ? ` (${data.method_detail})` : ""),
      false,
    ],
    ["Transaction ref.", data.transaction_ref || "—", false],
    ["Amount paid", money(data.amount), true],
    ["Remaining balance", money(data.remaining_balance), false],
    ["Recorded by", `${data.recorded_by || "—"} (${data.source || "—"})`, false],
  ];

  const labelWidth = 38 * MM;
  const valueWidth = 84 * MM;
  const padY = 2.5 * MM;
  for (const [label, value, bold] of rows) {
    const valueFont = bold ? helveticaBold : helvetica;
    const labelLines = wrapText(label, helvetica, 10, labelWidth);
    const valueLines = wrapText(value, valueFont, 10, valueWidth);
    const lineCount = Math.max(labelLines.length, valueLines.length);
    cursor.y -= padY;
    labelLines.forEach((line, i) => {
      page.drawText(line, {
        x: LEFT,
        y: cursor.y - 10 - i * 15,
        size: 10,
        font: helvetica,
        color: BLACK,
      });
    });
    valueLines.forEach((line, i) => {
      page.drawText(line, {
        x: LEFT + labelWidth,
        y: cursor.y - 10 - i * 15,
        size: 10,
        font: valueFont,
        color: BLACK,
      });
    });
    cursor.y -= lineCount * 15 + padY - 15 + 10;
    page.drawLine({
      start: { x: LEFT, y: cursor.y },
      end: { x: LEFT + labelWidth + valueWidth, y: cursor.y },
      thickness: 0.5,
      color: LINE,
    });
  }

  cursor.y -= 6 * MM;
  drawWrapped(
    cursor,
    "This receipt confirms the rent payment above. Please keep it for your records. " +
      "For any question, contact the hostel office.",
    helvetica,
    8.5,
    11,
    MUTED,
  );

  return doc.save();
}
