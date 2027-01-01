// Auto-generated route table for admin dispatcher. Handler code unchanged from original route.ts files.
import type { RouteEntry } from "@/server/dispatch";
import * as h0 from "./applications_applicationId_approve";
import * as h1 from "./applications_applicationId_reject";
import * as h2 from "./applications_applicationId";
import * as h3 from "./applications_invite";
import * as h4 from "./applications_invites_inviteId_regenerate";
import * as h5 from "./applications_invites_inviteId";
import * as h6 from "./applications_invites";
import * as h7 from "./applications";
import * as h8 from "./buildings_buildingId_portions";
import * as h9 from "./buildings_buildingId_rooms";
import * as h10 from "./buildings_buildingId";
import * as h11 from "./buildings";
import * as h12 from "./dashboard_monthly_series";
import * as h13 from "./dashboard_recent_activity";
import * as h14 from "./dashboard";
import * as h15 from "./payments_paymentId_approve";
import * as h16 from "./payments_paymentId_receipt";
import * as h17 from "./payments_paymentId_reject";
import * as h18 from "./payments_paymentId_reverse";
import * as h19 from "./payments_paymentId";
import * as h20 from "./payments";
import * as h21 from "./payments_summary";
import * as h22 from "./profile_edit_requests_requestId_approve";
import * as h23 from "./profile_edit_requests_requestId_reject";
import * as h24 from "./profile_edit_requests_requestId";
import * as h25 from "./profile_edit_requests";
import * as h26 from "./rent_cycles_cycleId_adjustments";
import * as h27 from "./rent_due_list";
import * as h28 from "./rent_generate_cycles";
import * as h29 from "./rent_overview";
import * as h30 from "./rent_paid_list";
import * as h31 from "./rent_residents_residentId_ledger";
import * as h32 from "./rent_summary";
import * as h33 from "./residents_residentId_extras_chargeId";
import * as h34 from "./residents_residentId_extras_chargeId_toggle";
import * as h35 from "./residents_residentId_extras";
import * as h36 from "./residents_residentId";
import * as h37 from "./residents_residentId_transfer";
import * as h38 from "./residents_export";
import * as h39 from "./residents";
import * as h40 from "./rooms_roomId_residents";
import * as h41 from "./rooms_roomId";
import * as h42 from "./rooms_roomId_seats_seatId_block";
import * as h43 from "./rooms_roomId_seats_seatId_unblock";
import * as h44 from "./rooms_roomId_seats";
import * as h45 from "./rooms";
import * as h46 from "./settings_account";
import * as h47 from "./settings_audit";
import * as h48 from "./settings_general";
import * as settingsPhotoH from "./settings_photo";
import * as h49 from "./settings_payment_accounts";
import * as h50 from "./settings_policies";
import * as h51 from "./settings_rent";
import * as h52 from "./settings";
import * as h53 from "./settings_security";
import * as billingH from "./billing";
import * as billingPendingH from "./billing_pending";
import * as billingReviewH from "./billing_paymentId_review";
export const adminRoutes: RouteEntry[] = [
  { pattern: ["applications", "[applicationId]", "approve"], handlers: h0 },
  { pattern: ["applications", "[applicationId]", "reject"], handlers: h1 },
  { pattern: ["applications", "[applicationId]"], handlers: h2 },
  { pattern: ["applications", "invite"], handlers: h3 },
  { pattern: ["applications", "invites", "[inviteId]", "regenerate"], handlers: h4 },
  { pattern: ["applications", "invites", "[inviteId]"], handlers: h5 },
  { pattern: ["applications", "invites"], handlers: h6 },
  { pattern: ["applications"], handlers: h7 },
  { pattern: ["buildings", "[buildingId]", "portions"], handlers: h8 },
  { pattern: ["buildings", "[buildingId]", "rooms"], handlers: h9 },
  { pattern: ["buildings", "[buildingId]"], handlers: h10 },
  { pattern: ["buildings"], handlers: h11 },
  { pattern: ["dashboard", "monthly-series"], handlers: h12 },
  { pattern: ["dashboard", "recent-activity"], handlers: h13 },
  { pattern: ["dashboard"], handlers: h14 },
  { pattern: ["payments", "[paymentId]", "approve"], handlers: h15 },
  { pattern: ["payments", "[paymentId]", "receipt"], handlers: h16 },
  { pattern: ["payments", "[paymentId]", "reject"], handlers: h17 },
  { pattern: ["payments", "[paymentId]", "reverse"], handlers: h18 },
  { pattern: ["payments", "[paymentId]"], handlers: h19 },
  { pattern: ["payments"], handlers: h20 },
  { pattern: ["payments", "summary"], handlers: h21 },
  { pattern: ["profile-edit-requests", "[requestId]", "approve"], handlers: h22 },
  { pattern: ["profile-edit-requests", "[requestId]", "reject"], handlers: h23 },
  { pattern: ["profile-edit-requests", "[requestId]"], handlers: h24 },
  { pattern: ["profile-edit-requests"], handlers: h25 },
  { pattern: ["rent", "cycles", "[cycleId]", "adjustments"], handlers: h26 },
  { pattern: ["rent", "due-list"], handlers: h27 },
  { pattern: ["rent", "generate-cycles"], handlers: h28 },
  { pattern: ["rent", "overview"], handlers: h29 },
  { pattern: ["rent", "paid-list"], handlers: h30 },
  { pattern: ["rent", "residents", "[residentId]", "ledger"], handlers: h31 },
  { pattern: ["rent", "summary"], handlers: h32 },
  { pattern: ["residents", "[residentId]", "extras", "[chargeId]"], handlers: h33 },
  { pattern: ["residents", "[residentId]", "extras", "[chargeId]", "toggle"], handlers: h34 },
  { pattern: ["residents", "[residentId]", "extras"], handlers: h35 },
  { pattern: ["residents", "[residentId]"], handlers: h36 },
  { pattern: ["residents", "[residentId]", "transfer"], handlers: h37 },
  { pattern: ["residents", "export"], handlers: h38 },
  { pattern: ["residents"], handlers: h39 },
  { pattern: ["rooms", "[roomId]", "residents"], handlers: h40 },
  { pattern: ["rooms", "[roomId]"], handlers: h41 },
  { pattern: ["rooms", "[roomId]", "seats", "[seatId]", "block"], handlers: h42 },
  { pattern: ["rooms", "[roomId]", "seats", "[seatId]", "unblock"], handlers: h43 },
  { pattern: ["rooms", "[roomId]", "seats"], handlers: h44 },
  { pattern: ["rooms"], handlers: h45 },
  { pattern: ["settings", "account"], handlers: h46 },
  { pattern: ["settings", "audit"], handlers: h47 },
  { pattern: ["settings", "general"], handlers: h48 },
  { pattern: ["settings", "photo"], handlers: settingsPhotoH },
  { pattern: ["settings", "payment-accounts"], handlers: h49 },
  { pattern: ["settings", "policies"], handlers: h50 },
  { pattern: ["settings", "rent"], handlers: h51 },
  { pattern: ["settings"], handlers: h52 },
  { pattern: ["settings", "security"], handlers: h53 },
  { pattern: ["billing"], handlers: billingH },
  { pattern: ["billing", "pending"], handlers: billingPendingH },
  { pattern: ["billing", "[paymentId]", "review"], handlers: billingReviewH },
];
