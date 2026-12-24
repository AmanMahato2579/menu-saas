import { requireSuperAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { listActivity } from "@/lib/activity";
import { actionLabel } from "@/lib/activity-labels";
import Link from "next/link";
import { Building2, Activity as ActivityIcon, Star as StarIcon, AlertTriangle, BadgeCheck } from "lucide-react";
import { planStyleVariant } from "@/lib/plan-catalog";
import { ATTENTION_DAYS, daysUntilExpiry, attentionNeededWhere, expiringSoonWhere, expiredRestaurantsWhere } from "@/lib/super-admin-filters";

export const metadata = { title: "Overview – Super Admin" };
export const dynamic = "force-dynamic";

async function getOverview() {
  const now = new Date();

  const [restaurantCount, activeCount, starCount, expiringCount, planBreakdown, recentActivity, plans] =
    await Promise.all([
      prisma.restaurant.count(),
      prisma.restaurant.count({ where: { isActive: true } }),
      prisma.restaurant.count({ where: { starNumber: { not: null } } }),
      prisma.restaurant.count({ where: attentionNeededWhere(now) }),
      prisma.restaurant.groupBy({ by: ["plan"], _count: true }),
      listActivity({ limit: 8 }),
      prisma.plan.findMany({ select: { id: true, name: true } }),
    ]);

  const ATTENTION_LIMIT = 10;
  // Total count of businesses expiring within 10 days (for the "more x more" badge)
  const totalExpiringCount = await prisma.restaurant.count({ where: expiringSoonWhere(now) });
  // Total count of expired/inactive businesses
  const totalExpiredCount = await prisma.restaurant.count({ where: expiredRestaurantsWhere() });
  // Fetch all attention-needed restaurants once, then split by status
  const allAttention = totalExpiredCount > 0 || totalExpiringCount > 0
    ? await prisma.restaurant.findMany({
        where: attentionNeededWhere(now),
        select: { id: true, name: true, subscriptionExpiresAt: true, subscriptionStatus: true, isActive: true, neverExpires: true },
        orderBy: {
          subscriptionExpiresAt: "asc",
        },
        take: ATTENTION_LIMIT * 2, // fetch enough to split into both groups
      })
    : [];

  // Split into expired (isActive=false or subscriptionStatus !== "ACTIVE" or neverExpires=false + expired) and expiring Soon
  const expired = allAttention.filter((r) => !r.isActive || r.subscriptionStatus !== "ACTIVE" || (r.neverExpires === false && r.subscriptionExpiresAt && new Date(r.subscriptionExpiresAt).getTime() < now.getTime())).slice(0, ATTENTION_LIMIT);
  const expiringSoon = allAttention
    .filter((r) => r.isActive && r.subscriptionStatus === "ACTIVE" && (!r.neverExpires || (!r.neverExpires && r.subscriptionExpiresAt && new Date(r.subscriptionExpiresAt).getTime() >= now.getTime())))
    .sort((a, b) => (a.subscriptionExpiresAt ? new Date(a.subscriptionExpiresAt).getTime() : Infinity) - (b.subscriptionExpiresAt ? new Date(b.subscriptionExpiresAt).getTime() : Infinity))
    .slice(0, ATTENTION_LIMIT);

  const starList = starCount > 0
    ? await prisma.restaurant.findMany({
        where: { starNumber: { not: null } },
        select: { id: true, name: true, starNumber: true },
        orderBy: { starNumber: "asc" },
      })
    : [];

  return {
    now,
    restaurantCount,
    activeCount,
    starCount,
    expiredCount: totalExpiredCount,
    expiringCount: totalExpiringCount,
    ATTENTION_LIMIT,
    expiringSoon,
    expired,
    starList,
    planBreakdown,
    recentActivity,
    plans,
  };
}

export default async function OverviewPage() {
  await requireSuperAdmin();
  const o = await getOverview();

  const statCards = [
    { label: "Total businesses", value: o.restaurantCount, icon: Building2, color: "text-white", href: "/super-admin/restaurants?filter=all" },
    { label: "Active now", value: o.activeCount, icon: Building2, color: "text-green-400", href: "/super-admin/restaurants?filter=active" },
    { label: "Star founding", value: o.starCount, icon: StarIcon, color: "text-[#C4B5FD]", href: "/super-admin/restaurants?filter=star" },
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
              <p className="text-white/60 text-sm">{label}</p>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <p className={`text-3xl font-bold mt-2 ${color}`}>{value}</p>
            <p className="text-xs text-[#C4B5FD] mt-1">View businesses →</p>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <StarIcon className="w-4 h-4 text-[#C4B5FD]" />
            <h2 className="font-bold">Founding Star customers</h2>
          </div>
          {o.starList.length === 0 ? (
            <p className="text-sm text-white/60">No star businesses yet.</p>
          ) : (
            <div className="space-y-2">
              {o.starList.map((star) => (
                <Link
                  key={star.id}
                  href={`/super-admin/restaurants/${star.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition-colors hover:border-purple-500/40 hover:bg-[#7C3AED]/10"
                >
                  <span className="font-medium text-white/85 hover:text-white truncate">{star.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#7C3AED]/20 text-[#C4B5FD] shrink-0">
                    {star.starNumber != null ? `Star #${star.starNumber}` : "Star"}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h2 className="font-bold">Attention needed</h2>
              </div>
              <p className="mt-1 text-xs text-white/55">
                Inactive, expired, or turning off in under {ATTENTION_DAYS} days.
              </p>
            </div>
            <Link href="/super-admin/restaurants" className="text-xs text-[#C4B5FD] hover:text-purple-200 shrink-0">
              All businesses →
            </Link>
          </div>
          {o.expired.length === 0 && o.expiringSoon.length === 0 ? (
            <p className="text-sm text-white/60">Nothing needs attention right now.</p>
          ) : (
            <div className="space-y-2">
              {o.expired.map((r) => (
                <Link
                  key={r.id}
                  href={`/super-admin/restaurants/${r.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition-colors hover:border-purple-500/40 hover:bg-[#7C3AED]/10"
                >
                  <span className="text-white/85 truncate hover:text-white">{r.name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 shrink-0">
                    {!r.isActive
                      ? "Inactive"
                      : r.subscriptionStatus && r.subscriptionStatus !== "ACTIVE"
                        ? r.subscriptionStatus
                        : "Expired"}
                  </span>
                </Link>
              ))}
              {o.expiringSoon.map((r) => {
                const days = daysUntilExpiry(r.subscriptionExpiresAt, o.now) ?? 0;
                return (
                  <Link
                    key={r.id}
                    href={`/super-admin/restaurants/${r.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm transition-colors hover:border-purple-500/40 hover:bg-[#7C3AED]/10"
                  >
                    <span className="text-white/85 truncate hover:text-white">{r.name}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 shrink-0">
                      {days <= 0 ? "Turning off today" : `${days}d left`}
                    </span>
                  </Link>
                );
              })}
              {o.expiringCount > o.ATTENTION_LIMIT && (
                <p className="text-xs text-white/55 pt-1">
                  +{o.expiringCount - o.ATTENTION_LIMIT} more expiring in under {ATTENTION_DAYS} days
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <div className="flex items-center gap-2 mb-4">
          <BadgeCheck className="w-4 h-4 text-[#C4B5FD]" />
          <h2 className="font-bold">Plan mix</h2>
        </div>
        {o.planBreakdown.length === 0 ? (
          <p className="text-sm text-white/60">No plans assigned yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {o.planBreakdown.map((item) => {
              const style = planStyleVariant(item.plan, o.plans.find((p) => p.id === item.plan)?.name);
              return (
                <Link
                  key={item.plan}
                  href={`/super-admin/restaurants?plan=${encodeURIComponent(item.plan)}`}
                  className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 transition-colors hover:border-purple-500/40 hover:bg-[#7C3AED]/10"
                >
                  <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${style.badge}`}>{style.label}</span>
                  <span className="text-lg font-bold">{item._count}</span>
                  <span className="text-xs text-white/60">businesses</span>
                </Link>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white/5 border border-white/10 rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ActivityIcon className="w-4 h-4 text-white/70" />
            <h2 className="font-bold">Recent activity</h2>
          </div>
          <Link href="/super-admin/activity" className="text-xs text-[#C4B5FD] hover:text-purple-200">View all</Link>
        </div>
        {o.recentActivity.length === 0 ? (
          <p className="text-sm text-white/60">No activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {o.recentActivity.map((a) => (
              <div key={a.id} className="py-2.5 flex items-center gap-3 text-sm">
                <span className="text-white/85 font-medium">{actionLabel(a.action)}</span>
                {a.restaurantName && <span className="text-xs text-white/60">{a.restaurantName}</span>}
                <span className="ml-auto text-xs text-white/60">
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