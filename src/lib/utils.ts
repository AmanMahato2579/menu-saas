import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatCurrency(amount: number | string | null, currency = "Rs."): string {
  const num = typeof amount === "string" ? parseFloat(amount) : (amount ?? 0);
  return `${currency} ${num.toFixed(2).replace(/\.00$/, "")}`;
}

/**
 * Fixed locale/timezone so dates render identically on the server and in the
 * browser. Using `undefined` (browser locale) or the server's timezone causes
 * React hydration mismatches.
 */
export const DATE_LOCALE = "en-US";
export const DATE_TIME_ZONE = "Asia/Kathmandu";

export function formatDateShort(date: Date | string): string {
  return new Date(date).toLocaleDateString(DATE_LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: DATE_TIME_ZONE,
  });
}

export function formatDateTimeShort(date: Date | string): string {
  return new Date(date).toLocaleString(DATE_LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DATE_TIME_ZONE,
  });
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString(DATE_LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: DATE_TIME_ZONE,
  });
}

export function getOrderStatusColor(status: string): string {
  const colors: Record<string, string> = {
    PENDING: "bg-yellow-100 text-yellow-800 border-yellow-200",
    ACCEPTED: "bg-blue-100 text-blue-800 border-blue-200",
    PREPARING: "bg-orange-100 text-orange-800 border-orange-200",
    READY: "bg-green-100 text-green-800 border-green-200",
    COMPLETED: "bg-gray-100 text-gray-800 border-gray-200",
    REJECTED: "bg-red-100 text-red-800 border-red-200",
  };
  // Per-item operational statuses (primary lifecycle)
  colors.NEW = "bg-sky-100 text-sky-800 border-sky-200";
  colors.SERVED = "bg-green-100 text-green-800 border-green-200";
  colors.CANCELLED = "bg-red-100 text-red-700 border-red-200";
  return colors[status] ?? "bg-gray-100 text-gray-800 border-gray-200";
}

export function getOrderStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    PENDING: "Pending",
    ACCEPTED: "Accepted",
    PREPARING: "Preparing",
    READY: "Ready",
    COMPLETED: "Completed",
    REJECTED: "Rejected",
    NEW: "New",
    SERVED: "Served",
    CANCELLED: "Cancelled",
  };
  return labels[status] ?? status;
}

/** Serialize Decimal/number money values to plain JSON-safe numbers. */
export function toNumber(value: number | string | null | undefined): number {
  if (typeof value === "number") return value;
  if (typeof value === "string") return parseFloat(value) || 0;
  return 0;
}

export function generateCustomerToken(): string {
  return `ct_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
}
