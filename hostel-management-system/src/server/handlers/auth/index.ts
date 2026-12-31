// Auto-generated route table for auth dispatcher. Handler code unchanged from original route.ts files.
import type { RouteEntry } from "@/server/dispatch";
import * as h0 from "./change_password";
import * as h1 from "./login";
import * as h2 from "./me";
import * as h3 from "./refresh";
import * as signupH from "./signup";
import * as forgotH from "./forgot_password";
import * as forgotWaH from "./forgot_password_whatsapp";
import * as resetH from "./reset_password";
export const authRoutes: RouteEntry[] = [
  { pattern: ["change-password"], handlers: h0 },
  { pattern: ["login"], handlers: h1 },
  { pattern: ["me"], handlers: h2 },
  { pattern: ["refresh"], handlers: h3 },
  { pattern: ["signup"], handlers: signupH },
  { pattern: ["forgot-password"], handlers: forgotH },
  { pattern: ["forgot-password", "whatsapp"], handlers: forgotWaH },
  { pattern: ["reset-password"], handlers: resetH },
];
