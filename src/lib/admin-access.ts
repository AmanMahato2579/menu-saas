import { getEffectiveAccess, hasFeature, type EffectiveAccess } from "@/lib/plans";

export type AdminFeature =
  | "restaurant_profile"
  | "digital_menu"
  | "menu_management"
  | "qr_tables"
  | "ordering"
  | "table_ordering"
  | "order_management"
  | "kitchen_workflow"
  | "order_history"
  | "bookings"
  | "membership_plans";

export interface AdminAccessContext {
  access: EffectiveAccess;
  bookingsEnabled: boolean;
  accountType?: string;
}

export interface RestaurantForAccess {
  plan?: string | null;
  featureOverrides?: string | null;
  limitOverrides?: string | null;
  starNumber?: number | null;
  bookingsEnabled?: boolean | null;
  accountType?: string | null;
}

export async function getAdminAccessContext(restaurant: RestaurantForAccess): Promise<AdminAccessContext> {
  const access = await getEffectiveAccess(restaurant);
  return {
    access,
    bookingsEnabled: restaurant.bookingsEnabled ?? false,
    accountType: restaurant.accountType ?? undefined,
  };
}

export function can(access: EffectiveAccess, feature: AdminFeature): boolean {
  return hasFeature(access, feature);
}

export function canBookings(ctx: AdminAccessContext): boolean {
  return can(ctx.access, "bookings") && ctx.bookingsEnabled;
}

export function canUseMenu(ctx: AdminAccessContext): boolean {
  return can(ctx.access, "digital_menu") || can(ctx.access, "menu_management");
}

export function canManageMenu(ctx: AdminAccessContext): boolean {
  return can(ctx.access, "menu_management");
}

export function canUseQrTables(ctx: AdminAccessContext): boolean {
  return supportsRestaurantOperations(ctx) && can(ctx.access, "qr_tables");
}

export function canTakeOrders(ctx: AdminAccessContext): boolean {
  return supportsRestaurantOperations(ctx) &&
    (can(ctx.access, "ordering") || can(ctx.access, "table_ordering") || can(ctx.access, "order_management"));
}

export function canManageOrders(ctx: AdminAccessContext): boolean {
  return supportsRestaurantOperations(ctx) &&
    (can(ctx.access, "order_management") || can(ctx.access, "ordering") || can(ctx.access, "table_ordering"));
}

function supportsRestaurantOperations(ctx: AdminAccessContext): boolean {
  return ctx.accountType === undefined || ctx.accountType === "RESTAURANT";
}

export function canUseKitchen(ctx: AdminAccessContext): boolean {
  return supportsRestaurantOperations(ctx) && can(ctx.access, "kitchen_workflow");
}

export function canSeeOrderHistory(ctx: AdminAccessContext): boolean {
  return supportsRestaurantOperations(ctx) && (can(ctx.access, "order_history") || canManageOrders(ctx));
}

export function canSeeRevenue(ctx: AdminAccessContext): boolean {
  // Revenue is meaningful when there are recorded payable operations.
  return canManageOrders(ctx) || canBookings(ctx);
}

export function canSeeNotifications(ctx: AdminAccessContext): boolean {
  return canManageOrders(ctx) || canBookings(ctx) || canUseMenu(ctx);
}

/**
 * Central route -> required capability map for /admin workspace.
 * Keep in sync with sidebar/navigation and API checks.
 */
export function isAdminRouteAllowed(pathname: string, ctx: AdminAccessContext): boolean {
  const p = pathname.replace(/\/+$/, "") || "/admin";
  if (p === "/admin") return true;
  if (p === "/admin/settings" || p === "/admin/reviews" || p === "/admin/notifications") return true;
  if (p === "/admin/menu" || p.startsWith("/admin/menu/")) return canUseMenu(ctx);
  if (p === "/admin/tables" || p.startsWith("/admin/tables/")) return canUseQrTables(ctx);
  if (p === "/admin/orders" || p.startsWith("/admin/orders/")) return canManageOrders(ctx);
  if (p === "/admin/service" || p.startsWith("/admin/service/")) return canTakeOrders(ctx);
  if (p === "/admin/bookings" || p.startsWith("/admin/bookings/")) return canBookings(ctx);
  if (p === "/admin/revenue" || p.startsWith("/admin/revenue/")) return canSeeRevenue(ctx);
  // Unknown admin page: allow shell to render 404 rather than leaking feature data.
  return true;
}

export function adminFeatureUnavailableMessage(feature: string): { title: string; description: string } {
  return {
    title: "Feature not available",
    description: `${feature} is not included in your current subscription or has been disabled for this business. If you need access, contact your platform administrator.`,
  };
}
