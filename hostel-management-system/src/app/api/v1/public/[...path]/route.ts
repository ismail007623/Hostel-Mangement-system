export const dynamic = "force-dynamic";
import { dispatcherExports } from "@/server/dispatch";
import { publicRoutes } from "@/server/handlers/public";
export const { GET, POST, PUT, PATCH, DELETE } = dispatcherExports(publicRoutes);
