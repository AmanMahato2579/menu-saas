import type { PaymentMethod } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  DAY_MS,
  addBusinessDays,
  businessDateKey,
  parseBusinessDate,
  startOfBusinessMonth,
  todayBusinessDate,
} from "@/lib/business-date";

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

export interface RevenueSearchParams {
  range?: string;
  from?: string;
  to?: string;
  page?: string;
}

export type RevenueBucketUnit = "day" | "month" | "year";

export interface RevenueWindow {
  /** Inclusive first business day of the window. */
  from: Date;
  /** Inclusive last business day of the window. */
  to: Date;
  /** Chart granularity. */
  bucket: RevenueBucketUnit;
  custom: boolean;
  /** Set only when a preset range (not a custom date range) is active. */
  preset: RevenueRange | null;
}

const DAY_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  month: "short",
  day: "numeric",
});

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  month: "short",
  year: "2-digit",
});

const YEAR_LABEL_FORMATTER = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
});

/**
 * Resolve preset and custom date filters into one inclusive business-day
 * window. A valid `from` always wins over `range`, so links such as
 * `/admin/revenue?from=2026-01-01&to=2026-03-31` are bank-statement style.
 */
export function resolveRevenueWindow(
  params: RevenueSearchParams,
  now = new Date()
): RevenueWindow {
  const today = todayBusinessDate(now);
  const customFrom = parseBusinessDate(params.from);

  if (customFrom) {
    const from = customFrom;
    const requestedTo = parseBusinessDate(params.to);
    // Default "to" to today when only a start date is supplied. If the caller
    // picked a future start, clamp the end to the same day instead of creating
    // an inverted range.
    let to = requestedTo ?? today;
    if (to.getTime() < from.getTime()) to = from;

    const spanDays = Math.floor((to.getTime() - from.getTime()) / DAY_MS) + 1;
    const bucket: RevenueBucketUnit = spanDays <= 45 ? "day" : spanDays <= 731 ? "month" : "year";
    return { from, to, bucket, custom: true, preset: null };
  }

  const range = parseRevenueRange(params.range);
  switch (range) {
    case "month":
      return {
        from: addBusinessDays(today, -29),
        to: today,
        bucket: "day",
        custom: false,
        preset: range,
      };
    case "sixMonths":
      return {
        from: startOfBusinessMonth(5, now),
        to: today,
        bucket: "month",
        custom: false,
        preset: range,
      };
    case "year":
      return {
        from: startOfBusinessMonth(11, now),
        to: today,
        bucket: "month",
        custom: false,
        preset: range,
      };
    case "week":
    default:
      return {
        from: addBusinessDays(today, -6),
        to: today,
        bucket: "day",
        custom: false,
        preset: "week",
      };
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
  method: PaymentMethod;
  paidAt: string;
  /** Asia/Kathmandu business day (`YYYY-MM-DD`). */
  dateKey: string;
  detail: string;
}

export interface DailyTotal {
  amount: number;
  count: number;
}

export interface RevenueSummary {
  total: number;
  orderRevenue: number;
  bookingRevenue: number;
  paymentCount: number;
  average: number;
  buckets: RevenueBucket[];
  payments: RevenuePayment[];
  /** Full-range totals per business day, used by the statement day headers. */
  dailyTotals: Record<string, DailyTotal>;
  page: number;
  pageSize: number;
  pageCount: number;
  from: string;
  to: string;
  bucket: RevenueBucketUnit;
  custom: boolean;
  preset: RevenueRange | null;
}

export const REVENUE_PAGE_SIZE = 50;

function bucketKey(date: Date, bucket: RevenueBucketUnit): string {
  if (bucket === "day") return businessDateKey(date);
  if (bucket === "year") return String(date.getUTCFullYear());
  return businessDateKey(date).slice(0, 7);
}

function buildBuckets(window: RevenueWindow): {
  buckets: RevenueBucket[];
  index: Map<string, number>;
} {
  const buckets: RevenueBucket[] = [];
  const index = new Map<string, number>();

  const push = (key: string, label: string) => {
    index.set(key, buckets.length);
    buckets.push({ key, label, amount: 0 });
  };

  if (window.bucket === "day") {
    for (let date = window.from; date.getTime() <= window.to.getTime(); date = addBusinessDays(date, 1)) {
      push(businessDateKey(date), DAY_LABEL_FORMATTER.format(date));
    }
    return { buckets, index };
  }

  if (window.bucket === "month") {
    let cursor = new Date(Date.UTC(window.from.getUTCFullYear(), window.from.getUTCMonth(), 1));
    while (cursor.getTime() <= window.to.getTime()) {
      push(bucketKey(cursor, "month"), MONTH_LABEL_FORMATTER.format(cursor));
      cursor = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 1));
    }
    return { buckets, index };
  }

  for (let year = window.from.getUTCFullYear(); year <= window.to.getUTCFullYear(); year++) {
    const date = new Date(Date.UTC(year, 0, 1));
    push(String(year), YEAR_LABEL_FORMATTER.format(date));
  }
  return { buckets, index };
}

/**
 * Paid revenue for one restaurant over a preset or custom date range.
 *
 * Reads the write-once Payment ledger: table checkout rows contribute under
 * `ORDER`, completed bookings under `BOOKING`. Aggregation happens in Postgres
 * against the indexed `businessDate` column; only the current statement page
 * loads payment detail rows.
 */
export async function getRevenueSummary(
  restaurantId: string,
  params: RevenueSearchParams = {},
  now = new Date()
): Promise<RevenueSummary> {
  const window = resolveRevenueWindow(params, now);
  const where = {
    restaurantId,
    businessDate: { gte: window.from, lte: window.to },
  };

  const paymentCount = await prisma.payment.count({ where });
  const pageCount = Math.max(1, Math.ceil(paymentCount / REVENUE_PAGE_SIZE));
  const requestedPage = Number.parseInt(params.page ?? "1", 10);
  const page = Math.min(
    pageCount,
    Number.isFinite(requestedPage) && requestedPage > 0 ? requestedPage : 1
  );

  const [byType, byDay, payments] = await Promise.all([
    prisma.payment.groupBy({
      by: ["type"],
      where,
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.payment.groupBy({
      by: ["businessDate"],
      where,
      _sum: { amount: true },
      _count: { _all: true },
      orderBy: { businessDate: "asc" },
    }),
    prisma.payment.findMany({
      where,
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * REVENUE_PAGE_SIZE,
      take: REVENUE_PAGE_SIZE,
      select: {
        id: true,
        type: true,
        amount: true,
        method: true,
        paidAt: true,
        businessDate: true,
        booking: {
          select: {
            contactName: true,
            planName: true,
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
    }),
  ]);

  let orderRevenue = 0;
  let bookingRevenue = 0;
  for (const row of byType) {
    const amount = Number(row._sum.amount ?? 0);
    if (row.type === "BOOKING") bookingRevenue += amount;
    else orderRevenue += amount;
  }

  const { buckets, index } = buildBuckets(window);
  const dailyTotals: Record<string, DailyTotal> = {};

  for (const row of byDay) {
    const amount = Number(row._sum.amount ?? 0);
    const key = businessDateKey(row.businessDate);
    dailyTotals[key] = { amount, count: row._count._all };

    const bucketIndex = index.get(bucketKey(row.businessDate, window.bucket));
    if (bucketIndex != null) buckets[bucketIndex].amount += amount;
  }

  const total = orderRevenue + bookingRevenue;

  return {
    total: Math.round(total * 100) / 100,
    orderRevenue: Math.round(orderRevenue * 100) / 100,
    bookingRevenue: Math.round(bookingRevenue * 100) / 100,
    paymentCount,
    average: paymentCount ? Math.round((total / paymentCount) * 100) / 100 : 0,
    buckets: buckets.map((b) => ({ ...b, amount: Math.round(b.amount * 100) / 100 })),
    payments: payments.map((payment) => {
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
      return {
        id: payment.id,
        type: payment.type,
        amount: Number(payment.amount),
        method: payment.method,
        paidAt: payment.paidAt.toISOString(),
        dateKey: businessDateKey(payment.businessDate),
        detail,
      };
    }),
    dailyTotals: Object.fromEntries(
      Object.entries(dailyTotals).map(([key, value]) => [
        key,
        { amount: Math.round(value.amount * 100) / 100, count: value.count },
      ])
    ),
    page,
    pageSize: REVENUE_PAGE_SIZE,
    pageCount,
    from: businessDateKey(window.from),
    to: businessDateKey(window.to),
    bucket: window.bucket,
    custom: window.custom,
    preset: window.preset,
  };
}
