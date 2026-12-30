import { z } from "zod";
import { prisma } from "@/server/db";
import { ApiError } from "@/server/envelope";
import { isAllowedImage, safeFilename, saveUpload, signedProofUrl } from "@/server/files";

// Hostel Munshi SaaS subscription — manual JazzCash/Easypaisa first
// (Braintree/Stripe are not available to Pakistan-based businesses).
// Owner sends money, uploads screenshot, super-admin approves and
// the plan extends 30 days. A gateway can plug in later behind the
// same Subscription/SubscriptionPayment tables.
//
// Existing hostels (Taqwa) have NO subscription row and are never
// locked. Only signup-created hostels get a trial + lock.

export const PLANS = {
  starter: { price: 1650, seatLimit: 40 as number | null },
  growth: { price: 2270, seatLimit: 120 as number | null },
  pro: { price: 2840, seatLimit: null as number | null },
} as const;

export type PlanKey = keyof typeof PLANS;

export const TRIAL_DAYS = 14;
const MAX_SCREENSHOT_BYTES = 1 * 1024 * 1024;

export function paymentInstructions() {
  return {
    jazzcash: process.env.PAYMENT_JAZZCASH_NUMBER ?? "03XX-XXXXXXX (set PAYMENT_JAZZCASH_NUMBER)",
    easypaisa: process.env.PAYMENT_EASYPAISA_NUMBER ?? "03XX-XXXXXXX (set PAYMENT_EASYPAISA_NUMBER)",
    accountTitle: process.env.PAYMENT_ACCOUNT_TITLE ?? "Hostel Munshi",
  };
}

export interface SubscriptionState {
  hasSubscription: boolean;
  plan: string | null;
  status: string | null; // trial|active|expired (computed)
  locked: boolean;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  daysLeft: number | null;
  seatLimit: number | null;
  plans: typeof PLANS;
  instructions: ReturnType<typeof paymentInstructions>;
}

export async function getSubscriptionState(hostelId: number): Promise<SubscriptionState> {
  const sub = await prisma.subscription.findUnique({ where: { hostelId } });
  const base = { plans: PLANS, instructions: paymentInstructions() };
  if (!sub) {
    // Founding/existing hostel — never locked.
    return {
      ...base, hasSubscription: false, plan: null, status: null, locked: false,
      trialEndsAt: null, currentPeriodEnd: null, daysLeft: null, seatLimit: null,
    };
  }
  const now = Date.now();
  const end = sub.status === "trial" ? sub.trialEndsAt : sub.currentPeriodEnd;
  const locked = !end || end.getTime() <= now;
  return {
    ...base,
    hasSubscription: true,
    plan: sub.plan,
    status: locked ? "expired" : sub.status,
    locked,
    trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
    currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
    daysLeft: end ? Math.max(0, Math.ceil((end.getTime() - now) / 86400000)) : null,
    seatLimit: sub.seatLimit,
  };
}

/** True when write endpoints must be blocked (expired trial/plan). */
export async function isHostelLocked(hostelId: number): Promise<boolean> {
  const state = await getSubscriptionState(hostelId);
  return state.locked;
}

export const submitPaymentSchema = z.object({
  plan: z.enum(["starter", "growth", "pro"]),
  method: z.enum(["jazzcash", "easypaisa", "bank"]),
  transaction_ref: z.string().trim().max(100).optional(),
});

export async function submitSubscriptionPayment(
  hostelId: number,
  form: FormData,
): Promise<{ id: number; status: string }> {
  const payload = submitPaymentSchema.parse({
    plan: form.get("plan"),
    method: form.get("method"),
    transaction_ref: form.get("transaction_ref") || undefined,
  });
  const file = form.get("screenshot");
  if (!(file instanceof File) || file.size === 0) {
    throw new ApiError(400, "Payment screenshot is required");
  }
  if (!isAllowedImage(file.name)) {
    throw new ApiError(400, "Screenshot must be a JPG, PNG or WebP image");
  }
  if (file.size > MAX_SCREENSHOT_BYTES) {
    throw new ApiError(400, "Screenshot must be smaller than 1MB");
  }
  const storedName = safeFilename(`sub-${hostelId}-${Date.now()}-${file.name}`);
  const bytes = Buffer.from(await file.arrayBuffer());
  const screenshotPath = await saveUpload("payments", storedName, bytes);

  // Switching plan takes effect on approval; store chosen plan now.
  await prisma.subscription.update({
    where: { hostelId },
    data: { plan: payload.plan, seatLimit: PLANS[payload.plan].seatLimit },
  }).catch(() => {
    throw new ApiError(400, "No subscription found for this hostel");
  });

  const payment = await prisma.subscriptionPayment.create({
    data: {
      hostelId,
      amount: PLANS[payload.plan].price,
      method: payload.method,
      transactionRef: payload.transaction_ref ?? null,
      screenshotPath,
      status: "pending",
    },
  });
  return { id: payment.id, status: payment.status };
}

export async function listOwnPayments(hostelId: number) {
  const rows = await prisma.subscriptionPayment.findMany({
    where: { hostelId },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return rows.map((r) => ({
    id: r.id, amount: r.amount, method: r.method,
    transaction_ref: r.transactionRef, status: r.status,
    remarks: r.remarks, created_at: r.createdAt.toISOString(),
    screenshot_url: signedProofUrl(r.screenshotPath),
  }));
}

// ---- Super-admin (Ismail) approval, guarded by SUPER_ADMIN_PHONE ----

export function requireSuperAdmin(phone: string): void {
  const allowed = process.env.SUPER_ADMIN_PHONE;
  if (!allowed || phone !== allowed) {
    throw new ApiError(403, "Not allowed");
  }
}

export async function listPendingPayments() {
  const rows = await prisma.subscriptionPayment.findMany({
    where: { status: "pending" },
    orderBy: { createdAt: "asc" },
    include: { hostel: { select: { name: true, slug: true } } },
  });
  return rows.map((r) => ({
    id: r.id, hostel_id: r.hostelId, hostel_name: r.hostel.name,
    amount: r.amount, method: r.method, transaction_ref: r.transactionRef,
    created_at: r.createdAt.toISOString(),
    screenshot_url: signedProofUrl(r.screenshotPath),
  }));
}

export async function reviewPayment(
  paymentId: number,
  decision: "approved" | "rejected",
  remarks?: string,
): Promise<{ id: number; status: string }> {
  const payment = await prisma.subscriptionPayment.findUnique({ where: { id: paymentId } });
  if (!payment) throw new ApiError(404, "Payment not found");
  if (payment.status !== "pending") throw new ApiError(400, "Payment already reviewed");

  await prisma.$transaction(async (tx) => {
    await tx.subscriptionPayment.update({
      where: { id: paymentId },
      data: { status: decision, remarks: remarks ?? null, reviewedAt: new Date() },
    });
    if (decision === "approved") {
      const sub = await tx.subscription.findUnique({ where: { hostelId: payment.hostelId } });
      const now = new Date();
      const base =
        sub?.currentPeriodEnd && sub.currentPeriodEnd > now ? sub.currentPeriodEnd : now;
      const end = new Date(base.getTime() + 30 * 86400000);
      await tx.subscription.update({
        where: { hostelId: payment.hostelId },
        data: { status: "active", currentPeriodEnd: end },
      });
    }
  });
  return { id: paymentId, status: decision };
}
