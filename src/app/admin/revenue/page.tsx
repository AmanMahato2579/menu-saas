import Link from "next/link";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDateTimeShort, cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { getRevenueSummary, parseRevenueRange, REVENUE_RANGES } from "@/lib/revenue";
import { Card, CardContent } from "@/components/ui/card";
import { Wallet, CalendarDays, Receipt, TrendingUp, CreditCard, BedDouble } from "lucide-react";

export const metadata = { title: "Revenue – MenuQR Admin" };
export const dynamic = "force-dynamic";

export default async function RevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  const { range: rawRange } = await searchParams;
  const range = parseRevenueRange(rawRange);

  const [restaurant, summary] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { currency: true, language: true },
    }),
    getRevenueSummary(user.restaurantId!, range),
  ]);

  const lang = restaurant?.language ?? "EN";
  const currency = restaurant?.currency ?? "Rs.";
  const maxBucket = Math.max(...summary.buckets.map((b) => b.amount), 1);
  const rangeLabel = REVENUE_RANGES.find((r) => r.value === range);

  const cards = [
    {
      label: t(lang, "Total revenue", "कुल आय"),
      value: formatCurrency(summary.total, currency),
      hint: t(lang, `${summary.paymentCount} payments`, `${summary.paymentCount} भुक्तानी`),
      icon: Wallet,
      color: "text-green-600",
      bg: "bg-green-50",
    },
    {
      label: t(lang, "Dine-in", "डाइन-इन"),
      value: formatCurrency(summary.orderRevenue, currency),
      hint: t(lang, "Paid table checkouts", "भुक्तानी भएका टेबल"),
      icon: Receipt,
      color: "text-orange-600",
      bg: "bg-orange-50",
    },
    {
      label: t(lang, "Bookings", "बुकिङ"),
      value: formatCurrency(summary.bookingRevenue, currency),
      hint: t(lang, "Completed & paid", "सम्पन्न र भुक्तानी"),
      icon: BedDouble,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      label: t(lang, "Average payment", "औसत भुक्तानी"),
      value: formatCurrency(summary.average, currency),
      hint: t(lang, "Per transaction", "प्रति कारोबार"),
      icon: TrendingUp,
      color: "text-purple-600",
      bg: "bg-purple-50",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Wallet className="w-6 h-6 text-green-600" />
            {t(lang, "Revenue", "आय")}
          </h1>
          <p className="text-gray-500 text-sm mt-1">
            {t(
              lang,
              "Money collected from table checkouts and completed bookings.",
              "टेबल चेकआउट र सम्पन्न बुकिङबाट संकलित रकम।"
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-green-50 text-green-700 border border-green-200">
          <CalendarDays className="w-3.5 h-3.5" />
          {t(lang, rangeLabel?.label ?? "Past week", rangeLabel?.labelNep ?? "पछिल्लो हप्ता")}
        </span>
      </div>

      {/* Range filter */}
      <div className="flex flex-wrap gap-2">
        {REVENUE_RANGES.map((option) => {
          const active = option.value === range;
          return (
            <Link
              key={option.value}
              href={`/admin/revenue?range=${option.value}`}
              className={cn(
                "px-4 py-2 rounded-lg text-sm font-medium border transition-colors",
                active
                  ? "bg-green-600 text-white border-green-600 shadow-sm"
                  : "bg-white text-gray-600 border-gray-200 hover:border-green-300 hover:text-green-700"
              )}
            >
              {t(lang, option.label, option.labelNep)}
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map(({ label, value, hint, icon: Icon, color, bg }) => (
          <Card key={label} className="hover:shadow-md transition-shadow">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-gray-500 font-medium">{label}</p>
                  <p className={cn("text-2xl font-bold mt-1 truncate", color)}>{value}</p>
                  <p className="text-xs text-gray-400 mt-1">{hint}</p>
                </div>
                <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center shrink-0", bg)}>
                  <Icon className={cn("w-5 h-5", color)} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Chart */}
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="font-semibold text-gray-900">
                  {t(lang, "Revenue trend", "आय प्रवृत्ति")}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {t(lang, "Paid amounts over the selected period", "छानिएको अवधिको भुक्तानी रकम")}
                </p>
              </div>
              <Receipt className="w-5 h-5 text-gray-300" />
            </div>

            {summary.total === 0 ? (
              <div className="h-48 flex items-center justify-center text-sm text-gray-400">
                {t(lang, "No payments in this period yet.", "यस अवधिमा अहिलेसम्म कुनै भुक्तानी छैन।")}
              </div>
            ) : (
              <div className="flex items-end gap-1 sm:gap-2 h-48 pt-2">
                {summary.buckets.map((bucket, index) => {
                  const height = Math.max((bucket.amount / maxBucket) * 100, bucket.amount > 0 ? 4 : 1);
                  const showLabel =
                    summary.buckets.length <= 7 ||
                    index % 5 === 0 ||
                    index === summary.buckets.length - 1;
                  return (
                    <div key={bucket.key} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1">
                      <div
                        className={cn(
                          "w-full rounded-t-md transition-colors",
                          bucket.amount > 0 ? "bg-green-500 hover:bg-green-600" : "bg-gray-100"
                        )}
                        style={{ height: `${height}%` }}
                        title={`${bucket.label}: ${formatCurrency(bucket.amount, currency)}`}
                      />
                      <span className={cn("text-[9px] text-gray-400 whitespace-nowrap", showLabel ? "block" : "invisible")}>
                        {bucket.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Split */}
        <Card>
          <CardContent className="p-5 space-y-4">
            <div>
              <p className="font-semibold text-gray-900">{t(lang, "Where it came from", "आयको स्रोत")}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {t(lang, "Paid table bills vs bookings", "टेबल बिल र बुकिङ")}
              </p>
            </div>
            {[
              {
                label: t(lang, "Dine-in", "डाइन-इन"),
                amount: summary.orderRevenue,
                className: "bg-orange-500",
              },
              {
                label: t(lang, "Bookings", "बुकिङ"),
                amount: summary.bookingRevenue,
                className: "bg-blue-500",
              },
            ].map((row) => {
              const percent = summary.total > 0 ? (row.amount / summary.total) * 100 : 0;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-2 text-gray-600">
                      <span className={cn("w-2.5 h-2.5 rounded-full", row.className)} />
                      {row.label}
                    </span>
                    <span className="font-semibold text-gray-800">{formatCurrency(row.amount, currency)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div className={cn("h-full rounded-full", row.className)} style={{ width: `${percent}%` }} />
                  </div>
                  <p className="text-[11px] text-gray-400 text-right">{percent.toFixed(1)}%</p>
                </div>
              );
            })}
            <div className="rounded-xl bg-gray-50 border border-gray-100 p-3 text-xs text-gray-500 leading-relaxed">
              {t(
                lang,
                "Revenue is recorded when a table is checked out or a booking is marked paid/completed.",
                "टेबल चेकआउट वा बुकिङ भुक्तानी/सम्पन्न भएपछि आयमा गणना हुन्छ।"
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent payments */}
      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
            <div>
              <p className="font-semibold text-gray-900">{t(lang, "Recent payments", "पछिल्ला भुक्तानीहरू")}</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {t(lang, "Latest 40 payments in this period", "यस अवधिका पछिल्ला ४० भुक्तानी")}
              </p>
            </div>
            <CreditCard className="w-5 h-5 text-gray-300" />
          </div>

          {summary.recent.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Wallet className="w-6 h-6 text-gray-300" />
              </div>
              <p className="text-sm text-gray-500">
                {t(lang, "No payments recorded yet.", "अहिलेसम्म कुनै भुक्तानी रेकर्ड भएको छैन।")}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                {t(
                  lang,
                  "Checkout a table or mark a booking as paid to see it here.",
                  "टेबल चेकआउट गर्नुहोस् वा बुकिङ भुक्तानी भयो भनी चिन्ह लगाउनुहोस्।"
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {summary.recent.map((payment) => (
                <div key={payment.id} className="flex items-center gap-3 px-5 py-3">
                  <div
                    className={cn(
                      "w-9 h-9 rounded-lg flex items-center justify-center shrink-0",
                      payment.type === "BOOKING" ? "bg-blue-50 text-blue-600" : "bg-orange-50 text-orange-600"
                    )}
                  >
                    {payment.type === "BOOKING" ? <BedDouble className="w-4 h-4" /> : <Receipt className="w-4 h-4" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{payment.detail}</p>
                    <p className="text-xs text-gray-400">
                      {formatDateTimeShort(payment.paidAt)} ·{" "}
                      {payment.type === "BOOKING"
                        ? t(lang, "Booking", "बुकिङ")
                        : t(lang, "Dine-in", "डाइन-इन")}
                    </p>
                  </div>
                  <span className="font-semibold text-gray-800 shrink-0">
                    {formatCurrency(payment.amount, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
