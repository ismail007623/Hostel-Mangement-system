export const dynamic = "force-dynamic";
import { dispatcherExports } from "@/server/dispatch";
import { authRoutes } from "@/server/handlers/auth";
export const { GET, POST, PUT, PATCH, DELETE } = dispatcherExports(authRoutes);
