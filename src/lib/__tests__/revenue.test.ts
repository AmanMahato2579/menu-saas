import { describe, expect, it } from "vitest";
import {
  addBusinessDays,
  businessDateKey,
  businessDateOf,
  parseBusinessDate,
  startOfBusinessMonth,
} from "../business-date";
import { parseRevenueRange, REVENUE_RANGES, resolveRevenueWindow } from "../revenue";

const key = (date: Date) => businessDateKey(date);

// 2026-12-14 18:30 UTC is already 2026-12-15 00:15 in Kathmandu.
const NOW = new Date("2026-12-14T18:30:00.000Z");

describe("business date helpers", () => {
  it("maps instants to the Kathmandu calendar day", () => {
    expect(key(businessDateOf(NOW))).toBe("2026-12-15");
    expect(key(businessDateOf(new Date("2026-12-14T18:14:59.999Z")))).toBe("2026-12-14");
  });

  it("parses strict YYYY-MM-DD values and rejects rolled-over dates", () => {
    expect(key(parseBusinessDate("2026-12-15")!)).toBe("2026-12-15");
    expect(parseBusinessDate("2026-02-31")).toBeNull();
    expect(parseBusinessDate("15/12/2026")).toBeNull();
    expect(parseBusinessDate("")).toBeNull();
    expect(parseBusinessDate(undefined)).toBeNull();
  });

  it("adds days without timezone drift and finds month starts", () => {
    const date = parseBusinessDate("2026-12-31")!;
    expect(key(addBusinessDays(date, 1))).toBe("2027-01-01");
    expect(key(startOfBusinessMonth(5, NOW))).toBe("2026-07-01");
    expect(key(startOfBusinessMonth(11, NOW))).toBe("2026-01-01");
  });
});

describe("revenue range parsing", () => {
  it("keeps known presets and falls back to week", () => {
    expect(parseRevenueRange("month")).toBe("month");
    expect(parseRevenueRange("sixMonths")).toBe("sixMonths");
    expect(parseRevenueRange("year")).toBe("year");
    expect(parseRevenueRange("nonsense")).toBe("week");
    expect(parseRevenueRange(undefined)).toBe("week");
    expect(REVENUE_RANGES).toHaveLength(4);
  });
});

describe("resolveRevenueWindow", () => {
  it("resolves the last seven business days", () => {
    const window = resolveRevenueWindow({ range: "week" }, NOW);
    expect(key(window.from)).toBe("2026-12-09");
    expect(key(window.to)).toBe("2026-12-15");
    expect(window.bucket).toBe("day");
    expect(window.custom).toBe(false);
    expect(window.preset).toBe("week");
  });

  it("resolves the last 30 business days", () => {
    const window = resolveRevenueWindow({ range: "month" }, NOW);
    expect(key(window.from)).toBe("2026-11-16");
    expect(key(window.to)).toBe("2026-12-15");
    expect(window.bucket).toBe("day");
  });

  it("resolves six-month and yearly presets by calendar month", () => {
    const six = resolveRevenueWindow({ range: "sixMonths" }, NOW);
    expect(key(six.from)).toBe("2026-07-01");
    expect(key(six.to)).toBe("2026-12-15");
    expect(six.bucket).toBe("month");

    const year = resolveRevenueWindow({ range: "year" }, NOW);
    expect(key(year.from)).toBe("2026-01-01");
    expect(year.bucket).toBe("month");
  });

  it("uses a custom from/to range and picks day buckets for short spans", () => {
    const window = resolveRevenueWindow({ from: "2026-01-01", to: "2026-01-31" }, NOW);
    expect(key(window.from)).toBe("2026-01-01");
    expect(key(window.to)).toBe("2026-01-31");
    expect(window.bucket).toBe("day");
    expect(window.custom).toBe(true);
    expect(window.preset).toBeNull();
  });

  it("defaults an omitted end date to today", () => {
    const window = resolveRevenueWindow({ from: "2026-12-01" }, NOW);
    expect(key(window.from)).toBe("2026-12-01");
    expect(key(window.to)).toBe("2026-12-15");
    expect(window.custom).toBe(true);
  });

  it("prefers a valid custom start date over the preset range", () => {
    const window = resolveRevenueWindow({ range: "year", from: "2026-11-01", to: "2026-11-30" }, NOW);
    expect(key(window.from)).toBe("2026-11-01");
    expect(window.custom).toBe(true);
    expect(window.preset).toBeNull();
  });

  it("falls back to the preset when the custom start is invalid", () => {
    const window = resolveRevenueWindow({ range: "month", from: "2026-02-31" }, NOW);
    expect(key(window.from)).toBe("2026-11-16");
    expect(window.custom).toBe(false);
    expect(window.preset).toBe("month");
  });

  it("clamps inverted ranges instead of querying backwards", () => {
    const window = resolveRevenueWindow({ from: "2026-12-10", to: "2026-12-01" }, NOW);
    expect(key(window.from)).toBe("2026-12-10");
    expect(key(window.to)).toBe("2026-12-10");
    expect(window.bucket).toBe("day");
  });

  it("switches to month and year buckets for long custom ranges", () => {
    const months = resolveRevenueWindow({ from: "2026-01-01", to: "2026-03-31" }, NOW);
    expect(months.bucket).toBe("month");

    const years = resolveRevenueWindow({ from: "2020-01-01", to: "2026-12-15" }, NOW);
    expect(years.bucket).toBe("year");
  });
});
