import { describe, expect, it, vi } from "vitest";

// plans.ts logs through activity.ts, which imports the NextAuth server runtime.
// Stub it so the pure capability/nav helpers can be unit-tested without Next.js.
vi.mock("@/lib/activity", () => ({ logActivity: vi.fn() }));

import {
  canBookings,
  canManageMenu,
  canManageOrders,
  canSeeRevenue,
  canTakeOrders,
  canUseMenu,
  canUseQrTables,
  isAdminRouteAllowed,
  type AdminAccessContext,
} from "@/lib/admin-access";
import { buildAdminNav } from "@/lib/admin-nav";
import { assertFeature, forbiddenFeature, requiredAdminApiCapability } from "@/lib/admin-api-guard";
import { ALL_FEATURE_KEYS } from "@/lib/plan-catalog";
import type { EffectiveAccess } from "@/lib/plans";

function accessWith(features: string[]): EffectiveAccess {
  const enabled = new Set(features);
  const flags: Record<string, boolean> = {};
  for (const key of ALL_FEATURE_KEYS) flags[key] = enabled.has(key);
  return {
    plan: "TEST",
    isStar: false,
    starNumber: null,
    features: flags,
    limits: { qrTables: 5 },
  };
}

function ctxWith(features: string[], bookingsEnabled = true, accountType?: string): AdminAccessContext {
  return { access: accessWith(features), bookingsEnabled, accountType };
}

describe("admin capability helpers", () => {
  it("treats a bookings-only business as bookings-capable but not menu-capable", () => {
    const ctx = ctxWith(["restaurant_profile", "bookings"]);
    expect(canBookings(ctx)).toBe(true);
    expect(canUseMenu(ctx)).toBe(false);
    expect(canManageMenu(ctx)).toBe(false);
    expect(canTakeOrders(ctx)).toBe(false);
    expect(canUseQrTables(ctx)).toBe(false);
  });

  it("does not grant bookings when the business toggle is off", () => {
    expect(canBookings(ctxWith(["bookings"], false))).toBe(false);
  });

  it("separates catalogue viewing from catalogue management", () => {
    const viewer = ctxWith(["digital_menu"]);
    expect(canUseMenu(viewer)).toBe(true);
    expect(canManageMenu(viewer)).toBe(false);

    const manager = ctxWith(["digital_menu", "menu_management"]);
    expect(canManageMenu(manager)).toBe(true);
  });

  it("recognises ordering capabilities without requiring QR tables", () => {
    const ctx = ctxWith(["ordering", "order_management"]);
    expect(canTakeOrders(ctx)).toBe(true);
    expect(canManageOrders(ctx)).toBe(true);
    expect(canSeeRevenue(ctx)).toBe(true);
    expect(canUseQrTables(ctx)).toBe(false);
  });

  it("allows generic ordering in non-restaurant workspaces but keeps QR tables restaurant-oriented", () => {
    const catalogueBusiness = ctxWith(
      ["digital_menu", "menu_management", "qr_tables", "ordering", "order_management"],
      true,
      "HANDICRAFT"
    );
    expect(canUseMenu(catalogueBusiness)).toBe(true);
    expect(canTakeOrders(catalogueBusiness)).toBe(true);
    expect(canManageOrders(catalogueBusiness)).toBe(true);
    expect(canUseQrTables(catalogueBusiness)).toBe(false);
    expect(isAdminRouteAllowed("/admin/tables", catalogueBusiness)).toBe(false);
    expect(isAdminRouteAllowed("/admin/orders", catalogueBusiness)).toBe(true);
  });
});

describe("central admin route policy", () => {
  it("hides disabled modules behind direct URLs", () => {
    const bookingOnly = ctxWith(["restaurant_profile", "bookings"]);
    expect(isAdminRouteAllowed("/admin/bookings", bookingOnly)).toBe(true);
    expect(isAdminRouteAllowed("/admin/menu/categories", bookingOnly)).toBe(false);
    expect(isAdminRouteAllowed("/admin/tables", bookingOnly)).toBe(false);
    expect(isAdminRouteAllowed("/admin/orders", bookingOnly)).toBe(false);
    expect(isAdminRouteAllowed("/admin/revenue", bookingOnly)).toBe(true);
    expect(isAdminRouteAllowed("/admin/revenue", ctxWith([]))).toBe(false);
  });

  it("allows settings, notifications and reviews for every authenticated owner", () => {
    const minimal = ctxWith([]);
    for (const route of ["/admin", "/admin/settings", "/admin/notifications", "/admin/reviews"]) {
      expect(isAdminRouteAllowed(route, minimal)).toBe(true);
    }
  });

  it("does not require QR tables for ordering pages", () => {
    const ordering = ctxWith(["ordering", "order_management"]);
    expect(isAdminRouteAllowed("/admin/service", ordering)).toBe(true);
    expect(isAdminRouteAllowed("/admin/orders", ordering)).toBe(true);
    expect(isAdminRouteAllowed("/admin/tables", ordering)).toBe(false);
  });
});

describe("feature-driven navigation", () => {
  const hrefs = (groups: ReturnType<typeof buildAdminNav>) => groups.flatMap((g) => g.items.map((i) => i.href));

  it("never shows a catalogue link to a bookings-only business", () => {
    const ctx = ctxWith(["restaurant_profile", "bookings"]);
    const links = hrefs(buildAdminNav({ language: "EN", ctx }));
    expect(links).toContain("/admin/bookings");
    expect(links).toContain("/admin/bookings/services");
    expect(links).not.toContain("/admin/menu");
    expect(links).not.toContain("/admin/tables");
    expect(links).not.toContain("/admin/orders");

    const bookingWorkspace = hrefs(buildAdminNav({ language: "EN", basePath: "/bookings-admin", bookingOnly: true, ctx }));
    expect(bookingWorkspace).toContain("/bookings-admin/bookings");
    expect(bookingWorkspace).not.toContain("/bookings-admin/menu");
  });

  it("shows a catalogue link when either catalogue feature is enabled", () => {
    for (const features of [["digital_menu"], ["menu_management"]]) {
      const links = hrefs(buildAdminNav({ language: "EN", ctx: ctxWith(features) }));
      expect(links).toContain("/admin/menu");
    }
  });

  it("does not show QR tables or ordering when those features are absent", () => {
    const links = hrefs(buildAdminNav({ language: "EN", ctx: ctxWith(["digital_menu"]) }));
    expect(links).not.toContain("/admin/tables");
    expect(links).not.toContain("/admin/service");
    expect(links).not.toContain("/admin/orders");
  });
});

describe("API feature guard", () => {
  it("maps every admin API family to one entitlement", () => {
    const expected: Array<[route: string, capability: string, method?: string]> = [
      ["/api/admin/menu/categories", "menu-read", "GET"],
      ["/api/admin/menu/categories", "menu"],
      ["/api/admin/menu/items", "menu"],
      ["/api/admin/menu/categories/abc/variants/x", "menu"],
      ["/api/admin/upload", "upload"],
      ["/api/admin/booking-services/abc/plans", "bookings"],
      ["/api/admin/bookings/abc/status", "bookings"],
      ["/api/admin/tables/abc/orders", "orders"],
      ["/api/admin/tables/occupancy", "orders"],
      ["/api/admin/sessions/abc/overview", "orders"],
      ["/api/admin/tables/abc/close-session", "tables"],
      ["/api/admin/tables/abc/session-charges", "tables"],
      ["/api/admin/tables", "tables"],
      ["/api/admin/orders/abc/status", "orders"],
      ["/api/admin/order-items/abc", "orders"],
      ["/api/admin/settings", "account"],
      ["/api/admin/notifications/abc", "account"],
      ["/api/admin/change-password", "account"],
      ["/api/admin/push", "account"],
    ];
    for (const [route, capability, method] of expected) {
      expect(requiredAdminApiCapability(route, method)).toBe(capability);
    }
  });

  it("returns a 403 response for a denied capability and null for an allowed capability", () => {
    const denied = forbiddenFeature("Menu management");
    expect(denied.status).toBe(403);
    expect(assertFeature(ctxWith([]), false, "Menu management")?.status).toBe(403);
    expect(assertFeature(ctxWith(["menu_management"]), true, "Menu management")).toBeNull();
  });
});
