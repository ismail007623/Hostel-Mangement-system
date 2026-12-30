export const dynamic = "force-dynamic";
import { dispatcherExports } from "@/server/dispatch";
import { residentRoutes } from "@/server/handlers/resident";
export const { GET, POST, PUT, PATCH, DELETE } = dispatcherExports(residentRoutes);
