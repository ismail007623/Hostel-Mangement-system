// Auto-generated route table for resident dispatcher. Handler code unchanged from original route.ts files.
import type { RouteEntry } from "@/server/dispatch";
import * as h0 from "./dashboard";
import * as h1 from "./me";
import * as h2 from "./my_room";
import * as h3 from "./payments_paymentId_receipt";
import * as h4 from "./payments_payment_methods";
import * as h5 from "./payments";
import * as h6 from "./profile_edit_request";
import * as h7 from "./profile_edit_requests";
import * as h8 from "./profile";
import * as h9 from "./rent_current";
import * as h10 from "./rent_ledger";
import * as h11 from "./rent_history";
export const residentRoutes: RouteEntry[] = [
  { pattern: ["dashboard"], handlers: h0 },
  { pattern: ["me"], handlers: h1 },
  { pattern: ["my-room"], handlers: h2 },
  { pattern: ["payments", "[paymentId]", "receipt"], handlers: h3 },
  { pattern: ["payments", "payment-methods"], handlers: h4 },
  { pattern: ["payments"], handlers: h5 },
  { pattern: ["profile", "edit-request"], handlers: h6 },
  { pattern: ["profile", "edit-requests"], handlers: h7 },
  { pattern: ["profile"], handlers: h8 },
  { pattern: ["rent", "current"], handlers: h9 },
  { pattern: ["rent", "ledger"], handlers: h10 },
  { pattern: ["rent-history"], handlers: h11 },
];
