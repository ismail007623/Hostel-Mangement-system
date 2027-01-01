// Auto-generated route table for uploads dispatcher. Handler code unchanged from original route.ts files.
import type { RouteEntry } from "@/server/dispatch";
import * as h0 from "./payments_filename";
import * as hostelPhotosH from "./hostel_photos_filename";
export const uploadsRoutes: RouteEntry[] = [
  { pattern: ["payments", "[filename]"], handlers: h0 },
  { pattern: ["hostel-photos", "[filename]"], handlers: hostelPhotosH },
];
