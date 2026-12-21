// Pure plan catalog — the building blocks a Super Admin can put into a plan.
// Importable from both client and server code (no Prisma / I/O here).
//
// Plans themselves are NOT hardcoded here. The Super Admin creates, names and
// configures every plan in "Plans & Pricing". This file only lists the
// features/limits that are available to choose from.

export interface FeatureDef {
  key: string;
  label: string;
  group: "menu" | "ordering" | "operations";
}

export const FEATURE_CATALOG: FeatureDef[] = [
  { key: "restaurant_profile", label: "Restaurant profile", group: "menu" },
  { key: "digital_menu", label: "Digital menu", group: "menu" },
  { key: "menu_management", label: "Menu management", group: "menu" },
  { key: "qr_tables", label: "QR tables", group: "menu" },
  { key: "ordering", label: "QR ordering", group: "ordering" },
  { key: "table_ordering", label: "Table ordering", group: "ordering" },
  { key: "order_management", label: "Order management", group: "ordering" },
  { key: "kitchen_workflow", label: "Preparation / order workflow", group: "ordering" },
  { key: "order_history", label: "Order history", group: "ordering" },
  { key: "bookings", label: "Bookings", group: "operations" },
  { key: "membership_plans", label: "Membership / plan pricing", group: "operations" },
];

/** Special marker stored in Plan.featureKeys meaning "every current + future feature". */
export const ALL_FEATURES_MARKER = "ALL_CURRENT_FEATURES";

export const ALL_FEATURE_KEYS = FEATURE_CATALOG.map((f) => f.key);

export const FEATURE_GROUPS: { key: FeatureDef["group"]; label: string }[] = [
  { key: "menu", label: "Menu & Profile" },
  { key: "ordering", label: "Ordering" },
  { key: "operations", label: "Operations" },
];

export interface LimitDef {
  key: string;
  label: string;
}

export const LIMIT_CATALOG: LimitDef[] = [{ key: "qrTables", label: "Maximum QR tables" }];

/** A brand-new plan starts view-only: the owner can switch features on later. */
export const NEW_PLAN_FEATURE_KEYS = [
  "restaurant_profile",
  "digital_menu",
  "menu_management",
  "qr_tables",
];

/** Only letters, numbers and underscores — used to build plan IDs from names. */
export function planIdFromName(name: string): string {
  return (
    name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 48) || "CUSTOM_PLAN"
  );
}

export function isValidPlanId(value: string | null | undefined): value is string {
  return value != null && /^[A-Z0-9_]{1,64}$/.test(value);
}

export interface PlanStyleVariant {
  badge: string;
  label: string;
}

// A small palette so every custom plan gets a stable, distinct-looking badge.
const PLAN_BADGE_PALETTE = [
  "bg-[#F5F3FF]0/20 text-purple-300 border border-purple-500/40",
  "bg-teal-500/20 text-teal-300 border border-teal-500/40",
  "bg-sky-500/20 text-sky-300 border border-sky-500/40",
  "bg-[#FEF3C7]0/20 text-amber-300 border border-amber-500/40",
  "bg-rose-500/20 text-rose-300 border border-rose-500/40",
  "bg-lime-500/20 text-lime-300 border border-lime-500/40",
];

function hashText(value: string): number {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash);
}

/** Badge colour is derived from the plan, so custom names stay visually distinct. */
export function planStyleVariant(
  plan: string | null | undefined,
  planName?: string | null
): PlanStyleVariant {
  const id = plan ?? "";
  return {
    badge: PLAN_BADGE_PALETTE[hashText(id || planName || "plan") % PLAN_BADGE_PALETTE.length],
    label: (planName?.trim() || id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "No plan"),
  };
}

export function planBadgeText(plan: string | null | undefined, planName?: string | null): string {
  return planName?.trim() || plan?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "No plan";
}

/** Lightweight subscription state descriptor for dashboards/lists. Server-computed inputs stay in plans.ts. */
export type SubscriptionKind =
  | "never_expires"
  | "active"
  | "expiring_soon"
  | "expired"
  | "grace"
  | "suspended"
  | "cancelled"
  | "inactive";

export interface SubscriptionDescriptor {
  kind: SubscriptionKind;
  label: string;
  badge: string;
}

export function describeSubscriptionState(input: {
  kind: SubscriptionKind;
  daysRemaining?: number | null;
}): SubscriptionDescriptor {
  const base: Record<SubscriptionKind, { label: string; badge: string }> = {
    never_expires: { label: "Never expires", badge: "bg-[#DCFCE7]0/20 text-green-400 border border-green-500/40" },
    active: { label: "Active", badge: "bg-[#DCFCE7]0/20 text-green-400 border border-green-500/40" },
    expiring_soon: { label: "Expiring soon", badge: "bg-[#FEF3C7]0/20 text-amber-300 border border-amber-500/40" },
    expired: { label: "Expired", badge: "bg-red-500/20 text-red-400 border border-red-500/40" },
    grace: { label: "Expired · auto-off off", badge: "bg-[#FEF3C7]0/20 text-amber-300 border border-amber-500/40" },
    suspended: { label: "Suspended", badge: "bg-red-500/20 text-red-400 border border-red-500/40" },
    cancelled: { label: "Cancelled", badge: "bg-muted/400/20 text-muted-foreground border border-gray-500/40" },
    inactive: { label: "Inactive", badge: "bg-red-500/20 text-red-400 border border-red-500/40" },
  };
  const entry = base[input.kind] ?? base.active;
  return {
    kind: input.kind,
    label: input.daysRemaining != null && input.kind === "expiring_soon" ? `${entry.label} (${input.daysRemaining}d)` : entry.label,
    badge: entry.badge,
  };
}