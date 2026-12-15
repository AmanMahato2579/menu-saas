import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { getDashboardStats, getRestaurantById } from "@/lib/db";
import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Wallet, CalendarDays, Armchair, LayoutGrid, Clock, ChefHat, ArrowRight } from "lucide-react";

export const metadata = { title: "Dashboard" };

export default async function AdminDashboard() {
  const user = await requireRestaurantAdmin();
  const [stats, restaurant] = await Promise.all([
    getDashboardStats(user.restaurantId!),
    getRestaurantById(user.restaurantId!),
  ]);

  const planId = restaurant?.plan ?? "";
  const planRow = planId
    ? await prisma.plan.findUnique({ where: { id: planId }, select: { name: true } })
    : null;
  const plan = planRow?.name ?? (planId ? planId.replace(/_/g, " ") : "No plan");
  const lang = restaurant?.language ?? "EN";

  const statCards = [
    { label: t(lang, "Revenue today", "आजको कमाइ"), value: formatCurrency(Number(stats.todaySales)), icon: Wallet, color: "text-[#15803D]", bg: "bg-[#DCFCE7]" },
    { label: t(lang, "Sessions today", "आजका सेसनहरू"), value: stats.todaySessions, icon: CalendarDays, color: "text-primary-text", bg: "bg-primary/10" },
    { label: t(lang, "Active tables", "चालू टेबलहरू"), value: stats.activeTables, icon: Armchair, color: "text-[#B45309]", bg: "bg-[#FEF3C7]" },
    { label: t(lang, "Total tables", "जम्मा टेबलहरू"), value: stats.totalTables, icon: LayoutGrid, color: "text-primary-text", bg: "bg-primary/5" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-foreground font-heading">{t(lang, "Dashboard", "ड्यासबोर्ड")}</h1>
          <p className="text-muted-foreground text-sm mt-1">{t(lang, "An overview of your business today.", "आज तपाईंको व्यवसायको अवलोकन।")}</p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border border-border bg-muted text-foreground">
          {plan}
          <span className="text-xs font-normal text-muted-foreground">{t(lang, "plan", "योजना")}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map(({ label, value, icon: Icon, color, bg }) => (
          <Card key={label}>
            <CardContent className="p-6">
              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground font-medium">{label}</p>
                  <p className={`text-3xl font-semibold mt-1 font-heading ${color}`}>{value}</p>
                </div>
                <div className={`w-12 h-12 rounded-full ${bg} flex items-center justify-center shrink-0`}>
                  <Icon className={`w-6 h-6 ${color}`} aria-hidden="true" />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-foreground flex items-center gap-2 font-heading">
              <Clock className="w-4 h-4 text-primary-text" aria-hidden="true" /> {t(lang, "Pending orders", "पेन्डिङ अर्डरहरू")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-semibold text-primary-text font-heading">{stats.pendingCount}</p>
            <p className="text-sm text-muted-foreground mt-1">{t(lang, "Orders waiting for your reply.", "तपाईंको जवाफ पर्खिरहेका अर्डरहरू।")}</p>
            <Link href="/admin/orders" className="inline-flex items-center gap-1.5 mt-4 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
              {t(lang, "Review orders", "अर्डर हेर्नुहोस्")} <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base text-foreground flex items-center gap-2 font-heading">
              <ChefHat className="w-4 h-4 text-primary-text" aria-hidden="true" /> {t(lang, "In kitchen", "किचनमा")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-semibold text-primary-text font-heading">{stats.preparingItems}</p>
            <p className="text-sm text-muted-foreground mt-1">{t(lang, "Items being prepared right now.", "अहिले तयार भइरहेका परिकारहरू।")}</p>
            <Link href="/admin/service" className="inline-flex items-center gap-1.5 mt-4 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">
              {t(lang, "Open service desk", "सेवा डेस्क खोल्नुहोस्")} <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
