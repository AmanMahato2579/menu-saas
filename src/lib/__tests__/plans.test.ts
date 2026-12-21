import { describe, expect, it, vi } from "vitest";

// plans.ts logs plan changes through activity.ts, which pulls in the NextAuth
// server runtime. Mock it so the pure access-control helpers can be unit-tested
// without booting a Next.js server.
vi.mock("@/lib/activity", () => ({ logActivity: vi.fn() }));

import {
  canBook,
  canOrder,
  effectiveTableLimit,
  hasFeature,
  isRestaurantOperational,
  parseFeatureKeys,
  parseLimitKeys,
  parseObjectOverrides,
  serializeOverrides,
  subscriptionOperational,
} from "../plans";
import type { EffectiveAccess } from "../plans";

const access = (overrides: Partial<EffectiveAccess> = {}): EffectiveAccess => ({
  plan: "menu_order",
  isStar: false,
  starNumber: null,
  features: { ordering: true, bookings: false },
  limits: { qrTables: 25 },
  ...overrides,
});

describe("override parsing", () => {
  it("returns safe defaults for invalid JSON", () => {
    expect(parseFeatureKeys("not-json")).toEqual([]);
    expect(parseLimitKeys("not-json")).toEqual({});
    expect(parseObjectOverrides("not-json")).toEqual({});
  });

  it("filters non-string feature keys and non-numeric limits", () => {
    expect(parseFeatureKeys('["ordering", 5, null, "bookings"]')).toEqual(["ordering", "bookings"]);
    expect(parseLimitKeys('{"qrTables": 10, "bad": "x", "nan": null}')).toEqual({ qrTables: 10 });
  });

  it("round-trips object overrides", () => {
    const value = { ordering: true, qrTables: 30 };
    expect(parseObjectOverrides(serializeOverrides(value))).toEqual(value);
  });
});

describe("access helpers", () => {
  it("reads only explicit true features", () => {
    expect(hasFeature(access(), "ordering")).toBe(true);
    expect(hasFeature(access(), "bookings")).toBe(false);
    expect(canOrder(access())).toBe(true);
    expect(canOrder(access(), "HANDICRAFT")).toBe(false);
    expect(canOrder(access(), "RESTAURANT")).toBe(true);
  });

  it("requires both the plan feature and the restaurant toggle for bookings", () => {
    const withBookings = access({ features: { bookings: true } });
    expect(canBook(withBookings, true)).toBe(true);
    expect(canBook(withBookings, false)).toBe(false);
    expect(canBook(access(), true)).toBe(false);
  });

  it("uses a positive integer table limit or zero", () => {
    expect(effectiveTableLimit(access())).toBe(25);
    expect(effectiveTableLimit(access({ limits: { qrTables: 12.8 } }))).toBe(12);
    expect(effectiveTableLimit(access({ limits: { qrTables: 0 } }))).toBe(0);
    expect(effectiveTableLimit(access({ limits: {} }))).toBe(0);
  });
});

describe("subscription operational state", () => {
  const base = {
    subscriptionStatus: "ACTIVE",
    neverExpires: false,
    subscriptionExpiresAt: new Date(Date.now() + 86_400_000) as Date | string | null,
    autoOff: true,
  };

  it("rejects non-active statuses", () => {
    expect(subscriptionOperational({ ...base, subscriptionStatus: "SUSPENDED" })).toBe(false);
  });

  it("allows never-expiring subscriptions", () => {
    expect(subscriptionOperational({ ...base, neverExpires: true })).toBe(true);
  });

  it("applies auto-off only after expiry", () => {
    const expired = { ...base, subscriptionExpiresAt: new Date(Date.now() - 86_400_000) };
    expect(subscriptionOperational(expired)).toBe(false);
    expect(subscriptionOperational({ ...expired, autoOff: false })).toBe(true);
  });

  it("combines the active flag with subscription state", () => {
    const restaurant = {
      id: "r1",
      name: "Demo",
      isActive: true,
      ...base,
    };
    expect(isRestaurantOperational(restaurant)).toBe(true);
    expect(isRestaurantOperational({ ...restaurant, isActive: false })).toBe(false);
  });
});
