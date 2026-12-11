import { requireSuperAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { listActivity, actionLabel } from "@/lib/activity";
import Link from "next/link";
import { Building2, Activity as ActivityIcon, Star as StarIcon, AlertTriangle, BadgeCheck } from "lucide-react";
import { planStyleVariant } from "@/lib/plan-catalog";
import { expiredRestaurantsWhere } from "@/lib/super-admin-filters";

export const metadata = { title: "Overview – Super Admin" };
export const dynamic = "force-dynamic";

async function getOverview() {
  const now = new Date();

  const [restaurantCount, activeCount, starCount, expiredCount, expiringCount, planBreakdown, recentActivity, plans] =
    await Promise.all([
      prisma.restaurant.count(),
      prisma.restaurant.count({ where: { isActive: true } }),
      prisma.restaurant.count({ where: { starNumber: { not: null } } }),
      prisma.restaurant.count({ where: expiredRestaurantsWhere() }),
      prisma.restaurant.count({
        where: {
          neverExpires: false,
          isActive: true,
          subscriptionExpiresAt: { not: null },
        },
      }),
      prisma.restaurant.groupBy({ by: ["plan"], _count: true }),
      listActivity({ limit: 8 }),
      prisma.plan.findMany({ select: { id: true, name: true } }),
    ]);

  const expiringSoon = expiringCount > 0
    ? await prisma.restaurant.findMany({
        where: { neverExpires: false, isActive: true, subscriptionExpiresAt: { not: null } },
        select: { id: true, name: true, subscriptionExpiresAt: true },
        orderBy: { subscriptionExpiresAt: "asc" },
        take: expiringCount,
      })
    : [];

  const expired = expiredCount > 0
    ? await prisma.restaurant.findMany({
        where: expiredRestaurantsWhere(),
        select: { id: true, name: true, subscriptionStatus: true, isActive: true, subscriptionExpiresAt: true, neverExpires: true },
        orderBy: { createdAt: "asc" },
        take: 10,
      })
    : [];

  const starList = starCount > 0
    ? await prisma.restaurant.findMany({
        where: { starNumber: { not: null } },
        select: { id: true, name: true, starNumber: true },
        orderBy: { starNumber: "asc" },
      })
    : [];

  return { now, restaurantCount, activeCount, starCount, expiredCount, expiringSoon, expired, starList, planBreakdown, recentActivity, plans };
}

function daysUntil(date: Date, now: Date): number {
  return Math.ceil((date.getTime() - now.getTime()) / 86400000);
}

export default async function OverviewPage() {
  await requireSuperAdmin();
  const o = await getOverview();

  const statCards = [
    { label: "Total restaurants", value: o.restaurantCount, icon: Building2, color: "text-white", href: "/super-admin/restaurants?filter=all" },
    { label: "Active now", value: o.activeCount, icon: Building2, color: "text-green-400", href: "/super-admin/restaurants?filter=active" },
    { label: "Star founding", value: o.starCount, icon: StarIcon, color: "text-purple-300", href: "/super-admin/restaurants?filter=star" },
    { label: "Non-active/expired", value: o.expiredCount, icon: AlertTriangle, color: "text-red-400", href: "/super-admin/restaurants?filter=expired" },
  ];

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color, href }) => (
          <Link
            key={label}
            href={href}
            className="bg-white/5 border border-white/10 rounded-2xl p-5 hover:border-purple-500/40 hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-500"
          >
            <div className="flex items-center justify-between">
              <p className="text-gray-400 text-sm">{label}</p>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <p className={`text-3xl font-bold mt-2 ${color}`}>{value}</p>
            <p className="text-xs text-purple-300 mt-1">View restaurants →</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <StarIcon className="w-4 h-4 text-purple-300" />
            <h2 className="font-bold">Founding Star customers</h2>
          </div>
          {o.starList.length === 0 ? (
            <p className="text-sm text-gray-500">No star-restaurants yet.</p>
          ) : (
            <div className="space-y-2">
              {o.starList.map((star) => (
                <Link
                  key={star.id}
                  href={`/super-admin/restaurants/${star.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition-colors hover:border-purple-500/40 hover:bg-purple-500/10"
                >
                  <span className="font-medium text-gray-200 hover:text-white truncate">{star.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 shrink-0">
                    {star.starNumber != null ? `Star #${star.starNumber}` : "Star"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <h2 className="font-bold">Attention needed</h2>
          </div>
          {o.expired.length === 0 && o.expiringSoon.length === 0 ? (
            <p className="text-sm text-gray-500">All active subscriptions are healthy.</p>
          ) : (
            <div className="space-y-2">
              {o.expired.map((r) => (
                <div key={r.id} className="flex items-center justify-between text-sm">
                  <span className="text-gray-200">{r.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400">
                    {!r.isActive
                      ? "Inactive"
                      : r.subscriptionStatus && r.subscriptionStatus !== "ACTIVE"
                        ? r.subscriptionStatus
                        : "Expired"}
                  </span>
                </div>
              ))}
              {o.expiringSoon.map((r) => {
                const days = r.subscriptionExpiresAt ? daysUntil(r.subscriptionExpiresAt, o.now) : null;
                return (
                  <div key={r.id} className="flex items-center justify-between text-sm">
                    <span className="text-gray-200">{r.name}</span>
                    {days != null && (
                      <span className={`text-xs px-2 py-0.5 rounded-full ${days <= 14 ? "bg-amber-500/20 text-amber-300" : "bg-white/10 text-gray-300"}`}>
                        {days < 0 ? "expired" : `${days}d remaining`}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <BadgeCheck className="w-4 h-4 text-purple-300" />
          <h2 className="font-bold">Plan mix</h2>
        </div>
        {o.planBreakdown.length === 0 ? (
          <p className="text-sm text-gray-500">No plans assigned yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {o.planBreakdown.map((item) => {
              const style = planStyleVariant(item.plan, o.plans.find((p) => p.id === item.plan)?.name);
              return (
                <Link
                  key={item.plan}
                  href={`/super-admin/restaurants?plan=${encodeURIComponent(item.plan)}`}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition-colors hover:border-purple-500/40 hover:bg-purple-500/10"
                >
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${style.badge}`}>{style.label}</span>
                  <span className="text-lg font-bold">{item._count}</span>
                  <span className="text-xs text-gray-500">restaurants</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ActivityIcon className="w-4 h-4 text-gray-300" />
            <h2 className="font-bold">Recent activity</h2>
          </div>
          <Link href="/super-admin/activity" className="text-xs text-purple-300 hover:text-purple-200">View all</Link>
        </div>
        {o.recentActivity.length === 0 ? (
          <p className="text-sm text-gray-500">No activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {o.recentActivity.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center gap-3 text-sm">
                <span className="text-gray-200 font-medium">{actionLabel(a.action)}</span>
                {a.restaurantName && <span className="text-xs text-gray-400">{a.restaurantName}</span>}
                <span className="ml-auto text-xs text-gray-500">
                  {a.createdAt.toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}