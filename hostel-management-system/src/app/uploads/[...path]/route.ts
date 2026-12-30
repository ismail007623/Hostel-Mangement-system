export const dynamic = "force-dynamic";
import { dispatcherExports } from "@/server/dispatch";
import { uploadsRoutes } from "@/server/handlers/uploads";
export const { GET, POST, PUT, PATCH, DELETE } = dispatcherExports(uploadsRoutes);
