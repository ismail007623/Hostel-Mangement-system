import { requireAdmin } from "@/server/auth";
import { handle, ok } from "@/server/envelope";
import {
  getSubscriptionState,
  listOwnPayments,
  submitSubscriptionPayment,
} from "@/server/services/subscriptionService";

// GET /api/v1/admin/billing — plan, trial days left, payment history
export const GET = handle(async (req) => {
  const user = await requireAdmin(req);
  const [subscription, payments] = await Promise.all([
    getSubscriptionState(user.hostelId),
    listOwnPayments(user.hostelId),
  ]);
  return ok({ subscription, payments }, "Billing fetched successfully");
});

// POST /api/v1/admin/billing — submit JazzCash/Easypaisa screenshot
export const POST = handle(async (req) => {
  const user = await requireAdmin(req);
  const form = await req.formData();
  const data = await submitSubscriptionPayment(user.hostelId, form);
  return ok(data, "Payment submitted, it will be verified shortly", 201);
});
