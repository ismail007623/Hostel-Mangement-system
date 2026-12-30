// Auto-generated route table for public dispatcher. Handler code unchanged from original route.ts files.
import type { RouteEntry } from "@/server/dispatch";
import * as h0 from "./apply";
import * as h1 from "./hostel";
import * as h2 from "./seats_by_room";
import * as h3 from "./seats";
import * as demoH from "./demo_request";
export const publicRoutes: RouteEntry[] = [
  { pattern: ["apply"], handlers: h0 },
  { pattern: ["hostel"], handlers: h1 },
  { pattern: ["seats", "by-room"], handlers: h2 },
  { pattern: ["seats"], handlers: h3 },
  { pattern: ["demo-request"], handlers: demoH },
];
