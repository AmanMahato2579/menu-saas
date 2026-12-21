import { redirect } from "next/navigation";
import type { AdminAccessContext } from "@/lib/admin-access";
import { isAdminRouteAllowed } from "@/lib/admin-access";

export function enforceAdminRoute(pathname: string, ctx: AdminAccessContext) {
  if (!isAdminRouteAllowed(pathname, ctx)) {
    const reason = encodeURIComponent(pathname);
    redirect(`/admin/feature-unavailable?from=${reason}`);
  }
}
