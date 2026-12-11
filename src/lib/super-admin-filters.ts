import type { Prisma } from "@prisma/client";

/**
 * Filters used by the Super Admin overview stat cards. The overview counts and
 * the filtered restaurant list must share these definitions so the number on a
 * card always matches the restaurants shown after clicking it.
 */
export const RESTAURANT_FILTERS = ["all", "active", "star", "expired"] as const;

export type RestaurantFilter = (typeof RESTAURANT_FILTERS)[number];

export function parseRestaurantFilter(value: string | string[] | undefined): RestaurantFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  return (RESTAURANT_FILTERS as readonly string[]).includes(raw ?? "")
    ? (raw as RestaurantFilter)
    : "all";
}

/** Restaurants that are switched off or whose subscription has lapsed. */
export function expiredRestaurantsWhere(): Prisma.RestaurantWhereInput {
  const now = new Date();
  return {
    OR: [
      { isActive: false },
      { neverExpires: false, subscriptionStatus: { not: "ACTIVE" } },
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
