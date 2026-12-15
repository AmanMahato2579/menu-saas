import { requireSuperAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { planStyleVariant } from "@/lib/plan-catalog";
import SuperAdminClient from "../SuperAdminClient";
import BackButton from "@/components/super-admin/BackButton";
import {
  parseRestaurantFilter,
  restaurantFilterWhere,
  type RestaurantFilter,
} from "@/lib/super-admin-filters";

export const metadata = { title: "Restaurants – Super Admin" };
export const dynamic = "force-dynamic";

const FILTER_META: Record<RestaurantFilter, { label: string; emptyTitle: string; emptyMessage: string }> = {
  all: {
    label: "All restaurants",
    emptyTitle: "No restaurants yet",
    emptyMessage: "Create your first restaurant to get started.",
  },
  active: {
    label: "Active now",
    emptyTitle: "No active restaurants",
    emptyMessage: "Every restaurant is currently switched off. Activate one to see it here.",
  },
  star: {
    label: "Star founding",
    emptyTitle: "No restaurants have been starred yet",
    emptyMessage: "Give a restaurant a star from its action buttons and it will show up here.",
  },
  expired: {
    label: "Non-active/expired",
    emptyTitle: "No expired or inactive restaurants",
    emptyMessage: "Every restaurant is active and its subscription is up to date.",
  },
};

interface Props {
  searchParams: Promise<{ filter?: string | string[]; plan?: string | string[] }>;
}

export default async function RestaurantsPage({ searchParams }: Props) {
  await requireSuperAdmin();
  const query = await searchParams;
  const filter = parseRestaurantFilter(query.filter);
  const planParam = Array.isArray(query.plan) ? query.plan[0] : query.plan;
  const planFilter = planParam?.trim() || null;

  const [restaurants, plans] = await Promise.all([
    prisma.restaurant.findMany({
      where: planFilter
        ? { AND: [restaurantFilterWhere(filter), { plan: planFilter }] }
        : restaurantFilterWhere(filter),
      orderBy: { createdAt: "asc" },
      include: {
        users: { select: { name: true, email: true, role: true }, orderBy: { createdAt: "asc" } },
        _count: { select: { tables: true, users: true, orders: true, bookings: true } },
      },
    }),
    prisma.plan.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true, isVisible: true, isActive: true },
    }),
  ]);

  const planNames = new Map(plans.map((plan) => [plan.id, plan.name]));

  const rows = restaurants.map((r) => {
    const owner = r.users.find((u) => u.role === "RESTAURANT_ADMIN") ?? r.users[0] ?? null;
    return {
      ...r,
      planName: planNames.get(r.plan) ?? null,
      ownerName: owner?.name ?? null,
      ownerEmail: owner?.email ?? null,
    };
  });

  const filterMeta = FILTER_META[filter];
  const planName = planFilter
    ? planStyleVariant(planFilter, planNames.get(planFilter)).label
    : null;

  const bannerText = planName ? (
    <>
      Showing restaurants on the <span className="font-semibold text-white">{planName}</span> plan
    </>
  ) : (
    <>
      Showing <span className="font-semibold text-white">{filterMeta.label}</span> restaurants
    </>
  );

  const emptyState = planName
    ? {
        title: "No restaurants on this plan yet",
        message: `Assign the ${planName} plan to a restaurant and it will show up here.`,
      }
    : { title: filterMeta.emptyTitle, message: filterMeta.emptyMessage };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Restaurants</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Onboard restaurants, manage subscriptions and packages, review usage and star assignments.
          </p>
        </div>
        <BackButton fallbackHref="/super-admin" />
      </div>

      {(filter !== "all" || planFilter) && (
        <div className="rounded-xl border border-purple-500/30 bg-[#7C3AED]/10 px-4 py-3">
          <p className="text-sm text-purple-100">
            {bannerText}
            <span className="text-purple-200/80"> · {rows.length} found</span>
          </p>
        </div>
      )}

      <SuperAdminClient
        restaurants={JSON.parse(JSON.stringify(rows))}
        plans={JSON.parse(JSON.stringify(plans))}
        filtered={filter !== "all" || Boolean(planFilter)}
        emptyState={emptyState}
      />
    </div>
  );
}
