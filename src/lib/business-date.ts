/**
 * Calendar-date helpers for the restaurant business day.
 *
 * Revenue is bucketed by the day a payment happened in Asia/Kathmandu, not by
 * the server's timezone. Payment rows store that day explicitly in
 * `businessDate` (a DATE column), so date-range queries stay exact and cheap.
 */

export const RESTAURANT_TIME_ZONE = "Asia/Kathmandu";

export const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: RESTAURANT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** The Kathmandu calendar date for an instant, as a UTC-midnight Date. */
export function businessDateOf(date: Date): Date {
  const [year, month, day] = DAY_FORMATTER.format(date).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Today's business date as a UTC-midnight Date. */
export function todayBusinessDate(now = new Date()): Date {
  return businessDateOf(now);
}

/** `YYYY-MM-DD` for a business date. */
export function businessDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Add whole days to a UTC-midnight business date (DST-safe; Nepal has no DST). */
export function addBusinessDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY_MS);
}

/** Parse a strict `YYYY-MM-DD` value; returns null for anything else. */
export function parseBusinessDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  // Reject rolled-over dates such as 2026-02-31.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

/** First day of the month `monthsBack` months before the given instant. */
export function startOfBusinessMonth(monthsBack: number, now = new Date()): Date {
  const [year, month] = DAY_FORMATTER.format(now).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 - monthsBack, 1));
}
