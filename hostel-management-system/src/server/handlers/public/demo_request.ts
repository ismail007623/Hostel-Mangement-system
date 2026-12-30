import { z } from "zod";
import { prisma } from "@/server/db";
import { handle, ok, parseBody } from "@/server/envelope";
import { clientIp, rateLimit } from "@/server/rateLimit";

const schema = z.object({
  name: z.string().trim().min(2).max(200),
  phone: z.string().trim().regex(/^03\d{9}$/),
  hostel_name: z.string().trim().max(200).optional(),
  city: z.string().trim().max(100).optional(),
  seats: z.number().int().min(1).max(100000).optional(),
});

// POST /api/v1/public/demo-request — Book a Demo form
export const POST = handle(async (req) => {
  rateLimit(`demo:${clientIp(req)}`, 5, 60 * 60 * 1000);
  const payload = await parseBody(req, schema);
  await prisma.demoRequest.create({
    data: {
      name: payload.name, phone: payload.phone,
      hostelName: payload.hostel_name ?? null,
      city: payload.city ?? null, seats: payload.seats ?? null,
    },
  });
  return ok({ whatsapp: process.env.SUPPORT_WHATSAPP_NUMBER ?? null },
    "Demo request received, we will contact you on WhatsApp", 201);
});
