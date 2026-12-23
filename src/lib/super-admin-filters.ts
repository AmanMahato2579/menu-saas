import type { Prisma } from "@prisma/client";

/**
 * Filters used by the Super Admin overview stat cards. The overview counts and
 * the filtered restaurant list must share these definitions so the number on a
 * card always matches the restaurants shown after clicking it.
 */
export const RESTAURANT_FILTERS = ["all", "active", "star", "expired"] as const;

export type RestaurantFilter = (typeof RESTAURANT_FILTERS)[number];

/** Only subscriptions ending in fewer than this many days need advance attention. */
export const ATTENTION_DAYS = 10;

export function parseRestaurantFilter(value: string | string[] | undefined): RestaurantFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return (RESTAURANT_FILTERS as readonly string[]).includes(raw ?? "")
    ? (raw as RestaurantFilter)
    : "all";
}

/** Restaurants that are switched off or whose subscription has lapsed. */
export function expiredRestaurantsWhere(now = new Date()): Prisma.RestaurantWhereInput {
  return {
    OR: [
      { isActive: false },
      { neverExpires: false, subscriptionStatus: { not: "ACTIVE" } },
      { neverExpires: false, subscriptionStatus: null },
      { neverExpires: false, subscriptionExpiresAt: { lt: now } },
    ],
  };
}

export function restaurantFilterWhere(filter: RestaurantFilter): Prisma.RestaurantWhereInput {
  switch (filter) {
    case "active":
      return { isActive: true };
    case "star":
      return { starNumber: { not: null } };
    case "expired":
      return expiredRestaurantsWhere();
    default:
      return {};
  }
}

/** Active, non-expiring-soon subscriptions are filtered out of "Attention needed". */
export function expiringSoonWhere(now = new Date()): Prisma.RestaurantWhereInput {
  return {
    neverExpires: false,
    isActive: true,
    subscriptionStatus: "ACTIVE",
    subscriptionExpiresAt: {
      gte: now,
      lt: new Date(now.getTime() + ATTENTION_DAYS * 86400000),
    },
  };
}

/** Restaurants that are inactive, expired, or turning off in under 10 days. */
export function attentionNeededWhere(now = new Date()): Prisma.RestaurantWhereInput {
  return {
    OR: [
      // Expired or inactive restaurants
      expiredRestaurantsWhere(now),
      // Active businesses with subscription expiring in under 10 days
      {
        neverExpires: false,
        isActive: true,
        subscriptionStatus: "ACTIVE",
        subscriptionExpiresAt: {
          gte: now,
          lt: new Date(now.getTime() + ATTENTION_DAYS * 86400000),
        },
      },
    ],
  };
}

/** Whole days remaining until expiry (negative means already expired). */
export function daysUntilExpiry(expiresAt: Date | string | null, now = new Date()): number | null {
  if (!expiresAt) return null;
  return Math.floor((new Date(expiresAt).getTime() - now.getTime()) / 86400000);
}
