"""Rent receipt PDF generation (Phase 8).

One page, no images: hostel header, receipt number, resident and
accommodation, billing period, amount, method, transaction reference,
remaining balance at the time of payment, and who recorded it.
A reversed payment's receipt is stamped REVERSED.
"""

import io

from reportlab.lib import colors
from reportlab.lib.pagesizes import A5
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

BRAND = colors.HexColor("#103D30")
MUTED = colors.HexColor("#64748B")
LINE = colors.HexColor("#E2E8E5")


def _money(amount: int | None) -> str:
    if amount is None:
        return "—"
    return f"Rs {amount:,}"


def build_receipt_pdf(data: dict) -> bytes:
    """Render the receipt dict (from get_receipt_data) as a PDF."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A5,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"Receipt {data['reference']}",
    )
    title = ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=16, leading=20, textColor=BRAND)
    sub = ParagraphStyle("sub", fontName="Helvetica", fontSize=9, leading=12, textColor=MUTED)
    heading = ParagraphStyle("heading", fontName="Helvetica-Bold", fontSize=11, leading=14, textColor=BRAND)
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=10, leading=15)
    body_bold = ParagraphStyle("body_bold", fontName="Helvetica-Bold", fontSize=10, leading=15)
    small = ParagraphStyle("small", fontName="Helvetica", fontSize=8.5, leading=11, textColor=MUTED)

    story = []
    story.append(Paragraph(data["hostel_name"], title))
    contact = " · ".join(x for x in [data.get("hostel_address"), data.get("hostel_phone")] if x)
    if contact:
        story.append(Paragraph(contact, sub))
    story.append(Spacer(1, 4 * mm))
    story.append(Paragraph("RENT RECEIPT", heading))
    if data["status"] == "reversed":
        story.append(Paragraph("REVERSED — see the reversal record for details.", ParagraphStyle("rev", parent=body, textColor=colors.HexColor("#DC2626"), fontName="Helvetica-Bold")))
    story.append(Spacer(1, 3 * mm))

    rows = [
        [Paragraph("Receipt no.", body), Paragraph(data["reference"], body_bold)],
        [Paragraph("Date", body), Paragraph(data["payment_date"] or "—", body)],
        [Paragraph("Resident", body), Paragraph(data["resident_name"], body_bold)],
        [Paragraph("Phone", body), Paragraph(data["resident_phone"] or "—", body)],
        [
            Paragraph("Accommodation", body),
            Paragraph(
                " · ".join(
                    x
                    for x in [
                        data.get("building_name"),
                        f"Room {data['room_number']}" if data.get("room_number") else None,
                        data.get("seat_label"),
                    ]
                    if x
                )
                or "—",
                body,
            ),
        ],
        [
            Paragraph("Billing period", body),
            Paragraph(
                f"{data['cycle_start'] or '—'} to {data['cycle_due'] or '—'}",
                body,
            ),
        ],
        [Paragraph("Payment method", body), Paragraph(data["method"] + (f" ({data['method_detail']})" if data.get("method_detail") else ""), body)],
        [Paragraph("Transaction ref.", body), Paragraph(data.get("transaction_ref") or "—", body)],
        [Paragraph("Amount paid", body), Paragraph(_money(data["amount"]), body_bold)],
        [Paragraph("Remaining balance", body), Paragraph(_money(data.get("remaining_balance")), body)],
        [Paragraph("Recorded by", body), Paragraph(f"{data.get('recorded_by') or '—'} ({data.get('source') or '—'})", body)],
    ]
    table = Table(rows, colWidths=[38 * mm, 84 * mm])
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5 * mm),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5 * mm),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(table)
    story.append(Spacer(1, 6 * mm))
    story.append(
        Paragraph(
            "This receipt confirms the rent payment above. Please keep it for your records. "
            "For any question, contact the hostel office.",
            small,
        )
    )
    doc.build(story)
    return buf.getvalue()
