import { prisma } from "@/lib/prisma";

export type RevenueRange = "week" | "month" | "sixMonths" | "year";

export interface RevenueRangeOption {
  value: RevenueRange;
  label: string;
  labelNep: string;
}

export const REVENUE_RANGES: RevenueRangeOption[] = [
  { value: "week", label: "Past week", labelNep: "पछिल्लो हप्ता" },
  { value: "month", label: "Past month", labelNep: "पछिल्लो महिना" },
  { value: "sixMonths", label: "Past 6 months", labelNep: "पछिल्ला ६ महिना" },
  { value: "year", label: "Past year", labelNep: "पछिल्लो वर्ष" },
];

export function parseRevenueRange(value: string | undefined): RevenueRange {
  return REVENUE_RANGES.some((r) => r.value === value) ? (value as RevenueRange) : "week";
}

// Nepal has no DST, so a fixed +05:45 offset keeps day/month bucketing exact.
const TZ_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const DAY_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  weekday: "short",
  day: "numeric",
});

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  month: "short",
  year: "2-digit",
});

type KathmanduDate = { year: number; month: number; day: number };

function kathmanduDate(date: Date): KathmanduDate {
  const [year, month, day] = DAY_FORMATTER.format(date).split("-").map(Number);
  return { year, month, day };
}

function startOfKathmanduDay(date = new Date()): Date {
  const { year, month, day } = kathmanduDate(date);
  return new Date(Date.UTC(year, month - 1, day) - TZ_OFFSET_MS);
}

function dayKey(date: Date): string {
  return DAY_FORMATTER.format(date);
}

function monthKey(date: Date): string {
  const { year, month } = kathmanduDate(date);
  return `${year}-${String(month).padStart(2, "0")}`;
}

function startOfKathmanduMonth(monthsBack: number, now = new Date()): Date {
  const { year, month } = kathmanduDate(now);
  return new Date(Date.UTC(year, month - 1 - monthsBack, 1) - TZ_OFFSET_MS);
}

interface RangeWindow {
  start: Date;
  end: Date;
  bucket: "day" | "month";
}

function resolveWindow(range: RevenueRange, now = new Date()): RangeWindow {
  switch (range) {
    case "month":
      return { start: startOfKathmanduDay(new Date(now.getTime() - 29 * DAY_MS)), end: now, bucket: "day" };
    case "sixMonths":
      return { start: startOfKathmanduMonth(5, now), end: now, bucket: "month" };
    case "year":
      return { start: startOfKathmanduMonth(11, now), end: now, bucket: "month" };
    case "week":
    default:
      return { start: startOfKathmanduDay(new Date(now.getTime() - 6 * DAY_MS)), end: now, bucket: "day" };
  }
}

export interface RevenueBucket {
  key: string;
  label: string;
  amount: number;
}

export interface RevenuePayment {
  id: string;
  type: "ORDER" | "BOOKING";
  amount: number;
  paidAt: string;
  detail: string;
}

export interface RevenueSummary {
  total: number;
  orderRevenue: number;
  bookingRevenue: number;
  paymentCount: number;
  average: number;
  buckets: RevenueBucket[];
  recent: RevenuePayment[];
  rangeStart: string;
}

/**
 * Paid revenue for one restaurant over a selectable window.
 *
 * Reads the write-once Payment ledger: table checkout rows contribute under
 * `ORDER`, completed bookings under `BOOKING`.
 */
export async function getRevenueSummary(
  restaurantId: string,
  range: RevenueRange
): Promise<RevenueSummary> {
  const now = new Date();
  const window = resolveWindow(range, now);

  const payments = await prisma.payment.findMany({
    where: { restaurantId, paidAt: { gte: window.start, lte: window.end } },
    orderBy: { paidAt: "desc" },
    select: {
      id: true,
      type: true,
      amount: true,
      paidAt: true,
      booking: {
        select: {
          contactName: true,
          planName: true,
          bookingDate: true,
          service: { select: { name: true } },
        },
      },
      tableSession: {
        select: {
          table: { select: { tableNumber: true } },
          _count: { select: { orders: true } },
        },
      },
    },
    // The ledger is small for a single venue; the cap protects against a
    // runaway import while keeping the page server-rendered.
    take: 5000,
  });

  const buckets: RevenueBucket[] = [];
  const bucketIndex = new Map<string, number>();

  if (window.bucket === "day") {
    const days = range === "month" ? 30 : 7;
    for (let i = 0; i < days; i++) {
      const date = new Date(window.start.getTime() + i * DAY_MS);
      const key = dayKey(date);
      bucketIndex.set(key, buckets.length);
      buckets.push({ key, label: DAY_LABEL_FORMATTER.format(date), amount: 0 });
    }
  } else {
    const months = range === "year" ? 12 : 6;
    const start = kathmanduDate(window.start);
    for (let i = 0; i < months; i++) {
      // Build a mid-month instant so the formatter can never roll over.
      const date = new Date(Date.UTC(start.year, start.month - 1 + i, 15) - TZ_OFFSET_MS);
      const key = monthKey(date);
      bucketIndex.set(key, buckets.length);
      buckets.push({ key, label: MONTH_LABEL_FORMATTER.format(date), amount: 0 });
    }
  }

  let orderRevenue = 0;
  let bookingRevenue = 0;
  const recent: RevenuePayment[] = [];

  for (const payment of payments) {
    const amount = Number(payment.amount);
    if (payment.type === "BOOKING") bookingRevenue += amount;
    else orderRevenue += amount;

    const key = window.bucket === "day" ? dayKey(payment.paidAt) : monthKey(payment.paidAt);
    const index = bucketIndex.get(key);
    if (index != null) buckets[index].amount += amount;

    if (recent.length < 40) {
      let detail = "";
      if (payment.type === "BOOKING") {
        const b = payment.booking;
        detail = b
          ? `${b.service.name}${b.planName ? ` · ${b.planName}` : ""} · ${b.contactName}`
          : "Booking";
      } else {
        const s = payment.tableSession;
        detail = s
          ? `Table ${s.table.tableNumber} · ${s._count.orders} ${
              s._count.orders === 1 ? "order" : "orders"
            }`
          : "Table checkout";
      }
      recent.push({
        id: payment.id,
        type: payment.type,
        amount,
        paidAt: payment.paidAt.toISOString(),
        detail,
      });
    }
  }

  const total = orderRevenue + bookingRevenue;
  return {
    total: Math.round(total * 100) / 100,
    orderRevenue: Math.round(orderRevenue * 100) / 100,
    bookingRevenue: Math.round(bookingRevenue * 100) / 100,
    paymentCount: payments.length,
    average: payments.length ? Math.round((total / payments.length) * 100) / 100 : 0,
    buckets: buckets.map((b) => ({ ...b, amount: Math.round(b.amount * 100) / 100 })),
    recent,
    rangeStart: window.start.toISOString(),
  };
}
