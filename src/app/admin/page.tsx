import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { getDashboardStats, getRestaurantById } from "@/lib/db";
import { getDashboardOverview } from "@/lib/dashboard";
import { prisma } from "@/lib/prisma";
import { cn, formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import ReviewPanel from "@/components/reviews/ReviewPanel";
import ShareAppCard from "@/components/reviews/ShareAppCard";
import {
  ArrowRight,
  Armchair,
  CalendarDays,
  Check,
  CheckCircle2,
  ChefHat,
  CircleAlert,
  ClipboardList,
  Clock,
  ExternalLink,
  Plus,
  QrCode,
  Receipt,
  Sparkles,
  Star,
  TrendingUp,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { getAdminAccessContext, canBookings, canManageOrders, canTakeOrders, canUseKitchen, canUseMenu, canUseQrTables, canSeeRevenue } from "@/lib/admin-access";

export const metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const PRIORITY: Record<string, { en: string; nep: string; state: "current" | "done" | "todo" }> = {
  violet: { en: "Needs action", nep: "कार्य आवश्यक", state: "current" },
  amber: { en: "Waiting", nep: "पर्खिरहेको", state: "todo" },
  green: { en: "On track", nep: "ठीक चलिरहेको", state: "done" },
  muted: { en: "In progress", nep: "चलिरहेको", state: "todo" },
};

const TONE_SURFACE: Record<string, string> = {
  violet: "bg-primary/10 text-primary-text",
  amber: "bg-warning/10 text-warning",
  green: "bg-success/10 text-success",
  muted: "bg-muted text-muted-foreground",
};

const TONE_DOT: Record<string, string> = {
  violet: "bg-primary",
  amber: "bg-warning",
  green: "bg-success",
  muted: "bg-muted-foreground",
};

export default async function AdminDashboard() {
  const user = await requireRestaurantAdmin();
  const [stats, restaurant] = await Promise.all([
    getDashboardStats(user.restaurantId!),
    getRestaurantById(user.restaurantId!),
  ]);

  const lang = restaurant?.language ?? "EN";
  const currency = restaurant?.currency ?? "Rs.";
  const bookingsEnabled = Boolean(restaurant?.bookingsEnabled);
  const firstName = (user.name ?? "Admin").trim().split(/\s+/)[0];
  const accessCtx = restaurant ? await getAdminAccessContext(restaurant) : null;
  const showOrders = accessCtx ? canManageOrders(accessCtx) : true;
  const showTakeOrder = accessCtx ? canTakeOrders(accessCtx) : true;
  const showTables = accessCtx ? canUseQrTables(accessCtx) : true;
  const showMenu = accessCtx ? canUseMenu(accessCtx) : true;
  const showBookings = accessCtx ? canBookings(accessCtx) : bookingsEnabled;
  const showKitchen = accessCtx ? canUseKitchen(accessCtx) : true;
  const showRevenue = accessCtx ? canSeeRevenue(accessCtx) : true;

  const [planRow, overview] = await Promise.all([
    restaurant?.plan
      ? prisma.plan.findUnique({ where: { id: restaurant.plan }, select: { name: true } })
      : Promise.resolve(null),
    getDashboardOverview(user.restaurantId!, {
      currency,
      bookingsEnabled: showBookings,
      restaurantName: restaurant?.name ?? "",
    }),
  ]);

  const plan = planRow?.name ?? (restaurant?.plan ? restaurant.plan.replace(/_/g, " ") : "No plan");
  const dineInShare = stats.todaySales > 0 ? Math.round((stats.itemSalesToday / stats.todaySales) * 100) : 0;

  const quickActions: { labelEn: string; labelNep: string; href: string; icon: LucideIcon; primary?: boolean; external?: boolean }[] = [
    ...(showTakeOrder ? [{ labelEn: "Take order", labelNep: "अर्डर लिनुहोस्", href: "/admin/service", icon: Plus, primary: true }] : []),
    ...(showMenu ? [{ labelEn: "Manage catalogue", labelNep: "क्याटलग व्यवस्थापन", href: "/admin/menu", icon: Sparkles }] : []),
    ...(showBookings
      ? [
          { labelEn: "Add service", labelNep: "सेवा थप्नुहोस्", href: "/admin/bookings/services", icon: CalendarDays },
          { labelEn: "Today's bookings", labelNep: "आजका बुकिङ", href: "/admin/bookings", icon: CalendarDays },
          { labelEn: "Create booking", labelNep: "बुकिङ गर्नुहोस्", href: `/r/${restaurant?.slug}/book`, icon: ExternalLink, external: true },
        ]
      : []),
    ...(showTables ? [{ labelEn: "Open QR codes", labelNep: "QR कोड खोल्नुहोस्", href: "/admin/tables", icon: QrCode }] : []),
    ...(showOrders ? [{ labelEn: "Mark ready", labelNep: "तयार चिन्ह लगाउनुहोस्", href: "/admin/orders", icon: ChefHat }] : []),
    ...(showOrders || showTables ? [{ labelEn: "Generate bill", labelNep: "बिल बनाउनुहोस्", href: showTables ? "/admin/tables" : "/admin/orders", icon: Receipt }] : []),
  ];

  const smallStats: { labelEn: string; labelNep: string; value: string | number; noteEn: string; noteNep: string; icon: LucideIcon; href: string }[] = [
    ...(showOrders ? [{
      labelEn: "Orders today",
      labelNep: "आजका अर्डर",
      value: stats.todayOrders,
      noteEn: stats.pendingCount > 0 ? `${stats.pendingCount} waiting for a reply` : "All replies sent",
      noteNep: stats.pendingCount > 0 ? `${stats.pendingCount} वटा जवाफ पर्खिरहेका` : "सबै जवाफ पठाइयो",
      icon: ClipboardList,
      href: "/admin/orders",
    }] : []),
    ...(showTables ? [{
      labelEn: "Active tables",
      labelNep: "चालू टेबल",
      value: stats.activeTables,
      noteEn: `${stats.totalTables} tables configured`,
      noteNep: `${stats.totalTables} टेबल कन्फिगर गरिएको`,
      icon: Armchair,
      href: "/admin/tables",
    }] : []),
    ...(showOrders && showTables ? [{
      labelEn: "Sessions today",
      labelNep: "आजका सेसन",
      value: stats.todaySessions,
      noteEn: `${stats.activeTables} active right now`,
      noteNep: `अहिले ${stats.activeTables} चालू`,
      icon: Clock,
      href: "/admin/tables",
    }] : []),
    ...(showBookings
      ? [{
          labelEn: "Bookings today",
          labelNep: "आजका बुकिङ",
          value: overview.bookingsToday,
          noteEn: `${overview.attention.find((item) => item.id === "bookings")?.count ?? 0} awaiting confirmation`,
          noteNep: `${overview.attention.find((item) => item.id === "bookings")?.count ?? 0} पुष्टि पर्खिरहेको`,
          icon: CalendarDays,
          href: "/admin/bookings",
        }]
      : (showKitchen ? [{
          labelEn: "Items served",
          labelNep: "सेवा गरिएका वस्तु",
          value: stats.servedToday,
          noteEn: `${stats.preparingItems} being prepared right now`,
          noteNep: `अहिले तयारीमा ${stats.preparingItems}`,
          icon: ChefHat,
          href: "/admin/orders",
        }] : [])),
  ];

  const setupRemaining = overview.setup.filter((step) => !step.done);
  const visibleAttention = overview.attention.filter((item) => {
    if (item.id === "bookings") return showBookings;
    if (item.id === "orders" || item.id === "kitchen" || item.id === "tables" || item.id === "unpaid") return showOrders || showTables;
    return true;
  });
  const visibleTimeline = overview.timeline.filter((item) => {
    if (item.href.includes("/bookings")) return showBookings;
    if (item.href.includes("/orders") || item.href.includes("/tables") || item.href.includes("/service")) return showOrders || showTables;
    return true;
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-text">
            {t(lang, "Today at your business", "आज तपाईंको व्यवसायमा")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground font-heading">
            {t(lang, `Here's what's happening, ${firstName}`, `${firstName}जी, आज यो भइरहेको छ`)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(lang, "A clear view of the work that needs you right now.", "अहिले तपाईंको ध्यान चाहिने कामको स्पष्ट अवलोकन।")}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground">
          {plan}
          <span className="text-xs font-normal text-muted-foreground">{t(lang, "plan", "योजना")}</span>
        </span>
      </section>

      {quickActions.length > 0 && (
      <section aria-label={t(lang, "Quick actions", "द्रुत कार्य")}>
        <div className="flex flex-wrap gap-2">
          {quickActions.map(({ labelEn, labelNep, href, icon: Icon, primary, external }) => (
            <Link
              key={labelEn}
              href={href}
              {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
              className={cn(
                buttonVariants({ size: "sm" }),
                primary ? "shadow-none" : "border border-border bg-card text-foreground hover:bg-muted"
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t(lang, labelEn, labelNep)}
              {external && <ExternalLink className="h-3 w-3 opacity-60" aria-hidden="true" />}
            </Link>
          ))}
        </div>
      </section>
      )}

      <section aria-label={t(lang, "Today's numbers", "आजका तथ्याङ्क")} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {showRevenue && (
        <Card className="sm:col-span-2">
          <CardContent className="p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-muted-foreground">{t(lang, "Revenue today", "आजको कमाइ")}</p>
                <p className="mt-1 text-4xl font-semibold text-foreground font-heading tracking-tight">
                  {formatCurrency(stats.todaySales, currency)}
                </p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-success/10 text-success">
                <Wallet className="h-5 w-5" aria-hidden="true" />
              </div>
            </div>
            <div className="mt-5 space-y-2">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted" aria-hidden="true">
                {stats.todaySales > 0 && stats.itemSalesToday > 0 && (
                  <span className="bg-primary" style={{ width: `${dineInShare}%` }} />
                )}
                {stats.todaySales > 0 && stats.bookingSalesToday > 0 && (
                  <span className="bg-success" style={{ width: `${100 - dineInShare}%` }} />
                )}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
                {showOrders && <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                  {t(lang, "Orders / dine-in", "अर्डर / डाइन-इन")} · {formatCurrency(stats.itemSalesToday, currency)}
                </span>}
                {showBookings && (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
                    {t(lang, "Bookings", "बुकिङ")} · {formatCurrency(stats.bookingSalesToday, currency)}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground">{t(lang, "Only recorded/paid amounts are counted.", "रेकर्ड/भुक्तानी रकम मात्र गणना गरिएको छ।")}</p>
            </div>
          </CardContent>
        </Card>
        )}

        {smallStats.map(({ labelEn, labelNep, value, noteEn, noteNep, icon: Icon, href }) => (
          <Link key={labelEn} href={href} className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Card className="h-full transition-[border-color,box-shadow] duration-150 group-hover:border-primary/30 group-hover:shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-muted-foreground">{t(lang, labelEn, labelNep)}</p>
                  <Icon className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                </div>
                <p className="mt-2 text-3xl font-semibold text-foreground font-heading">{value}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t(lang, noteEn, noteNep)}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.1fr_0.9fr]">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-3 pb-3">
            <CardTitle className="text-base text-foreground flex items-center gap-2 font-heading">
              <CircleAlert className="h-4 w-4 text-primary-text" aria-hidden="true" />
              {t(lang, "Needs your attention", "तपाईंको ध्यान चाहिने कुरा")}
            </CardTitle>
            <span className="text-xs text-muted-foreground">
              {visibleAttention.length} {t(lang, "items", "वस्तु")}
            </span>
          </CardHeader>
          <CardContent className="space-y-2">
            {visibleAttention.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-6 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-success" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-foreground">
                  {t(lang, "Nothing needs your attention right now", "अहिले कुनै कुराले ध्यान मागिरहेको छैन")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(lang, "New activity will show up here.", "नयाँ गतिविधि यहाँ देखिनेछ।")}
                </p>
              </div>
            ) : (
              visibleAttention.map((item) => {
                const priority =
                  item.id === "orders" || item.id === "bookings"
                    ? PRIORITY.violet
                    : PRIORITY[item.tone] ?? PRIORITY.muted;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="group block rounded-xl border border-border p-3 transition-[border-color,background-color] duration-150 hover:border-primary/30 hover:bg-muted/40"
                  >
                    <span className="flex items-center gap-3">
                      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-semibold", TONE_SURFACE[item.tone])}>
                        {item.count}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">{t(lang, item.labelEn, item.labelNep)}</span>
                          <span className="step-pill" data-state={priority.state}>
                            {t(lang, priority.en, priority.nep)}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">{t(lang, item.hintEn, item.hintNep)}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary-text" aria-hidden="true" />
                    </span>
                    {item.details.length > 0 && (
                      <span className="mt-3 block space-y-2 border-t border-border/70 pt-3">
                        {item.details.map((detail) => (
                          <span key={detail.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-xs">
                            <span className="font-medium text-foreground/90">{detail.primary}</span>
                            <span className="text-muted-foreground">
                              {detail.secondary}
                              {detail.pastDue && (
                                <span className="step-pill ml-2" data-state="current">
                                  {t(lang, "Past date", "मिति बित्यो")}
                                </span>
                              )}
                            </span>
                          </span>
                        ))}
                      </span>
                    )}
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base text-foreground flex items-center gap-2 font-heading">
              <TrendingUp className="h-4 w-4 text-primary-text" aria-hidden="true" />
              {t(lang, "Recent activity", "हालको गतिविधि")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {visibleTimeline.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                {t(lang, "Recent activity will appear here as it happens.", "हालको गतिविधि यहाँ देखिनेछ।")}
              </p>
            ) : (
              <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-border">
                {visibleTimeline.map((item) => (
                  <li key={item.id} className="relative flex gap-3 pl-0">
                    <span className={cn("relative z-10 mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-card", TONE_DOT[item.tone])} aria-hidden="true" />
                    <Link href={item.href} className="min-w-0 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-medium text-foreground">{t(lang, item.titleEn, item.titleNep)}</p>
                        <span className="text-[11px] text-muted-foreground">{t(lang, item.relativeEn, item.relativeNep)}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">{t(lang, item.detailEn, item.detailNep)}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground/80">{item.time}</p>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </section>

      <section aria-label={t(lang, "Rate us and share", "मूल्याङ्कन र सेयर")}>
        <div className="mb-3 flex items-center gap-2">
          <Star className="h-4 w-4 text-primary-text" aria-hidden="true" />
          <h2 className="text-base font-semibold text-foreground font-heading">
            {t(lang, "Rate us & Share", "मूल्याङ्कन र सेयर")}
          </h2>
        </div>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <ReviewPanel variant="compact" source="ADMIN" language={lang} />
          <ShareAppCard variant="compact" language={lang} />
        </div>
      </section>

      {setupRemaining.length > 0 && (
        <Card className="border-primary/20">
          <CardContent className="flex flex-wrap items-center gap-4 p-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-text">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-[220px] flex-1">
              <p className="text-sm font-semibold text-foreground">{t(lang, "A few things will make today smoother", "आजलाई सजिलो बनाउने केही कुराहरू")}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {setupRemaining.map((step) => (
                  <Link key={step.id} href={step.href} className="step-pill hover:border-primary/40">
                    <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                    {t(lang, step.labelEn, step.labelNep)}
                  </Link>
                ))}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
              {overview.setup.length - setupRemaining.length}/{overview.setup.length} {t(lang, "ready", "तयार")}
            </span>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
