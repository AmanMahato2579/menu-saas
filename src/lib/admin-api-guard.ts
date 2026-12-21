import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getAdminAccessContext,
  canBookings,
  canManageMenu,
  canTakeOrders,
  canUseKitchen,
  canUseMenu,
  canUseQrTables,
  type AdminAccessContext,
} from "@/lib/admin-access";

export async function requireAdminApiAccess(restaurantId: string) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { plan: true, featureOverrides: true, limitOverrides: true, starNumber: true, bookingsEnabled: true, accountType: true },
  });
  if (!restaurant) return null;
  return getAdminAccessContext(restaurant);
}

export function forbiddenFeature(feature: string) {
  return NextResponse.json(
    { error: `${feature} is not included in your current subscription or is disabled for this business.` },
    { status: 403 }
  );
}

export function assertFeature(ctx: AdminAccessContext, allowed: boolean, feature: string) {
  if (!allowed) return forbiddenFeature(feature);
  return null;
}

/**
 * Capabilities are deliberately finer-grained than route families:
 * - catalogue reads are available to view-only catalogue plans
 * - catalogue writes require management
 * - waiter/order operations do not require QR tables
 * - QR-table page operations do
 * - kitchen item transitions can require the kitchen workflow
 */
export type AdminApiCapability =
  | "menu-read"
  | "menu"
  | "upload"
  | "bookings"
  | "tables"
  | "orders"
  | "kitchen"
  | "account";

export interface AdminApiGuardOptions {
  /** HTTP method, when read/write capability differs on the same path. */
  method?: string;
  /** Explicit override for action-dependent handlers (e.g. order items). */
  capability?: AdminApiCapability;
}

/**
 * Single source of truth for admin API entitlement checks.
 *
 * It keys off the route family so a new endpoint inside a feature family cannot
 * accidentally skip enforcement. Handlers with method- or action-dependent
 * access pass the extra context described by `AdminApiGuardOptions`.
 */
export function requiredAdminApiCapability(pathname: string, method?: string): AdminApiCapability {
  const p = pathname.replace(/\/+$/, "") || "/api/admin";
  const m = method?.toUpperCase();

  if (p.startsWith("/api/admin/menu/") || p === "/api/admin/menu") {
    // Only an explicit GET is view-only. Every mutation needs management access.
    return m === "GET" ? "menu-read" : "menu";
  }
  if (p.startsWith("/api/admin/upload")) return "upload";
  if (p.startsWith("/api/admin/booking-services") || p.startsWith("/api/admin/bookings")) return "bookings";

  // These routes serve the Take Order / Orders workspaces. They operate on
  // table-shaped rows but must not require the QR tables entitlement.
  if (p === "/api/admin/tables/occupancy") return "orders";
  if (/^\/api\/admin\/tables\/[^/]+\/orders$/.test(p)) return "orders";
  if (p.startsWith("/api/admin/sessions")) return "orders";

  // QR-table configuration and the billing controls on the Tables page.
  if (p.startsWith("/api/admin/tables")) return "tables";

  if (p.startsWith("/api/admin/orders") || p.startsWith("/api/admin/order-items")) return "orders";

  // Settings, notifications, password, push subscriptions and reviews are
  // account-level operations available to every authenticated business owner.
  return "account";
}

/**
 * Call immediately after authenticating and resolving restaurantId, before any
 * tenant data is read or mutated. Returns a ready-to-return 403/404 response,
 * or null when access is allowed.
 */
export async function enforceAdminApiFeature(
  restaurantId: string,
  pathname: string,
  options?: string | AdminApiGuardOptions
) {
  const ctx = await requireAdminApiAccess(restaurantId);
  if (!ctx) return NextResponse.json({ error: "Business not found." }, { status: 404 });

  const opts: AdminApiGuardOptions = typeof options === "string" ? { method: options } : options ?? {};
  const capability = opts.capability ?? requiredAdminApiCapability(pathname, opts.method);

  if (capability === "account") return null;
  if (capability === "menu-read") return assertFeature(ctx, canUseMenu(ctx), "Catalogue access");
  if (capability === "menu") return assertFeature(ctx, canManageMenu(ctx), "Catalogue management");
  if (capability === "upload") return assertFeature(ctx, canManageMenu(ctx) || canBookings(ctx), "Media upload");
  if (capability === "bookings") return assertFeature(ctx, canBookings(ctx), "Bookings");
  if (capability === "tables") return assertFeature(ctx, canUseQrTables(ctx), "QR tables");
  if (capability === "kitchen") return assertFeature(ctx, canUseKitchen(ctx), "Preparation workflow");
  return assertFeature(ctx, canTakeOrders(ctx), "Ordering / order management");
}
