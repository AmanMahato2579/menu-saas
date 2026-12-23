import { describe, expect, it } from "vitest";
import {
  ATTENTION_DAYS,
  attentionNeededWhere,
  daysUntilExpiry,
  expiringSoonWhere,
  expiredRestaurantsWhere,
} from "../super-admin-filters";

describe("super-admin subscription filters", () => {
  it("does not classify a future subscription with a null status as expired", () => {
    const where = expiredRestaurantsWhere(new Date("2026-01-01T00:00:00.000Z"));
    expect(where).not.toEqual(expect.objectContaining({
      OR: expect.arrayContaining([{ neverExpires: false, subscriptionStatus: null }]),
    }));
  });

  it("includes only subscriptions expiring less than the attention threshold", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const where = expiringSoonWhere(now) as unknown as {
      subscriptionExpiresAt: { gte: Date; lt: Date };
    };

    expect(where.subscriptionExpiresAt.gte).toEqual(now);
    expect(where.subscriptionExpiresAt.lt).toEqual(
      new Date(now.getTime() + ATTENTION_DAYS * 86400000),
    );
  });

  it("combines existing inactive/expired attention with the soon-expiring window", () => {
    const now = new Date("2026-01-01T00:00:00.000Z");
    const where = attentionNeededWhere(now) as unknown as { OR: unknown[] };
    expect(where.OR).toHaveLength(2);
  });

  it("calculates whole remaining days", () => {
    const now = new Date("2026-01-01T12:00:00.000Z");
    expect(daysUntilExpiry("2026-01-11T12:00:00.000Z", now)).toBe(10);
    expect(daysUntilExpiry("2026-01-11T11:59:00.000Z", now)).toBe(9);
  });
});
