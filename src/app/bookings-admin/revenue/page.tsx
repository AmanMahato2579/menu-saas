import Link from "next/link";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { formatCurrency, formatDateTimeShort, formatDateShort, cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { getRevenueSummary, REVENUE_RANGES } from "@/lib/revenue";
import { Card, CardContent } from "@/components/ui/card";
import { Wallet, CalendarDays, Receipt, TrendingUp, CreditCard, BedDouble } from "lucide-react";

export const metadata = { title: "Revenue – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingOnlyRevenuePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string; from?: string; to?: string; page?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  const params = await searchParams;
  const summary = await getRevenueSummary(user.restaurantId!, params);

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: user.restaurantId! },
    select: { currency: true, language: true },
  });

  const lang = restaurant?.language ?? "EN";
  const currency = restaurant?.currency ?? "Rs.";
  const maxBucket = Math.max(...summary.buckets.map((bucket) => bucket.amount), 1);
  const activePreset = REVENUE_RANGES.find((range) => range.value === summary.preset);
  const fromLabel = formatDateShort(summary.from);
  const toLabel = formatDateShort(summary.to);

  const methodLabel = (method: string) => {
    switch (method) {
      case "CARD":
        return t(lang, "Card", "कार्ड");
      case "ONLINE":
        return t(lang, "Online", "अनलाइन");
      case "OTHER":
        return t(lang, "Other", "अन्य");
      case "CASH":
      default:
        return t(lang, "Cash", "नगद");
    }
  };

  const statementHref = (page: number) => {
    const query = new URLSearchParams();
    if (summary.custom) {
      query.set("from", summary.from);
      query.set("to", summary.to);
    } else if (summary.preset) {
      query.set("range", summary.preset);
    }
    if (page > 1) query.set("page", String(page));
    return `/bookings-admin/revenue?${query.toString()}`;
  };

  const statementGroups: Array<{ key: string; payments: typeof summary.payments }> = [];
  for (const payment of summary.payments) {
    const last = statementGroups[statementGroups.length - 1];
    if (last && last.key === payment.dateKey) last.payments.push(payment);
    else statementGroups.push({ key: payment.dateKey, payments: [payment] });
  }

  const cards = [
    {
      label: t(lang, "Total revenue", "कुल आय"),
      value: formatCurrency(summary.total, currency),
      hint: `${summary.paymentCount} ${t(lang, "payments", "भुक्तानी")}`,
      icon: Wallet,
      color: "text-[#15803D]",
      bg: "bg-[#DCFCE7]",
    },
    {
      label: t(lang, "Booking revenue", "बुकिङ आय"),
      value: formatCurrency(summary.bookingRevenue, currency),
      hint: t(lang, "Completed & paid", "सम्पन्न र भुक्तानी"),
      icon: BedDouble,
      color: "text-primary-text",
      bg: "bg-primary/10",
    },
    {
      label: t(lang, "Average payment", "औसत भुक्तानी"),
      value: formatCurrency(summary.average, currency),
      hint: t(lang, "Per transaction", "प्रति कारोबार"),
      icon: TrendingUp,
      color: "text-primary-text",
      bg: "bg-primary/5",
    },
    {
      label: t(lang, "Days with revenue", "आय भएका दिन"),
      value: String(Object.keys(summary.dailyTotals).length),
      hint: t(lang, "In this period", "यो अवधिमा"),
      icon: CalendarDays,
      color: "text-primary-text",
      bg: "bg-muted",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Wallet className="w-6 h-6 text-[#15803D]" />
            {t(lang, "Revenue", "आय")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t(
              lang,
              "Money collected from completed bookings and memberships.",
              "सम्पन्न बुकिङ र सदस्यताबाट संकलित रकम।"
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]">
          <CalendarDays className="w-3.5 h-3.5" />
          {summary.custom
            ? `${fromLabel} – ${toLabel}`
            : t(lang, activePreset?.label ?? "Past week", activePreset?.labelNep ?? "पछिल्लो हप्ता")}
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {REVENUE_RANGES.map((option) => {
            const active = !summary.custom && option.value === summary.preset;
            return (
              <Link
                key={option.value}
                href={`/bookings-admin/revenue?range=${option.value}`}
                className={cn(
                  "px-4 py-2 rounded-lg text-sm font-medium border transition-colors",
                  active
                    ? "bg-green-600 text-white border-green-600 shadow-sm"
                    : "bg-card text-muted-foreground border-border hover:border-green-300 hover:text-[#15803D]"
                )}
              >
                {t(lang, option.label, option.labelNep)}
              </Link>
            );
          })}
        </div>

        <form
          action="/bookings-admin/revenue"
          method="get"
          className={cn(
            "flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3",
            summary.custom ? "border-green-300 ring-1 ring-green-100" : "border-border"
          )}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="revenue-from" className="text-xs font-medium text-muted-foreground">
              {t(lang, "From", "देखि")}
            </label>
            <input
              id="revenue-from"
              type="date"
              name="from"
              defaultValue={summary.from}
              className="h-9 rounded-lg border border-border px-3 text-sm text-foreground focus:border-green-400 focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="revenue-to" className="text-xs font-medium text-muted-foreground">
              {t(lang, "To", "सम्म")}
            </label>
            <input
              id="revenue-to"
              type="date"
              name="to"
              defaultValue={summary.to}
              className="h-9 rounded-lg border border-border px-3 text-sm text-foreground focus:border-green-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="h-9 px-4 rounded-lg bg-green-600 text-sm font-semibold text-white hover:bg-green-700"
          >
            {t(lang, "Apply", "लागू गर्नुहोस्")}
          </button>
          {summary.custom && (
            <Link
              href="/bookings-admin/revenue?range=week"
              className="h-9 px-4 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:bg-muted/40 inline-flex items-center"
            >
              {t(lang, "Reset", "रिसेट")}
            </Link>
          )}
          <span className="text-xs text-muted-foreground sm:ml-auto">
            {t(
              lang,
              "Pick any start and end date, like a bank statement.",
              "बैंक स्टेटमेन्ट जस्तै कुनै पनि सुरु र अन्त्य मिति छान्नुहोस्।"
            )}
          </span>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {cards.map(({ label, value, hint, icon: Icon, color, bg }) => (
          <Card key={label} className="hover:shadow-md transition-shadow">
            <CardContent className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-muted-foreground font-medium">{label}</p>
                  <p className={cn("text-2xl font-bold mt-1 truncate", color)}>{value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{hint}</p>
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
        <Card className="lg:col-span-2">
          <CardContent className="p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <p className="font-semibold text-foreground">{t(lang, "Revenue trend", "आय प्रवृत्ति")}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t(lang, "Paid booking amounts over the selected period", "छानिएको अवधिको भुक्तानी बुकिङ रकम")}
                </p>
              </div>
              <Receipt className="w-5 h-5 text-muted-foreground" />
            </div>

            {summary.total === 0 ? (
              <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
                {t(lang, "No payments in this period yet.", "यस अवधिमा अहिलेसम्म कुनै भुक्तानी छैन।")}
              </div>
            ) : (
              <div className="flex items-end gap-1 sm:gap-2 h-48 pt-2">
                {summary.buckets.map((bucket, index) => {
                  const height = Math.max((bucket.amount / maxBucket) * 100, bucket.amount > 0 ? 4 : 1);
                  const showLabel =
                    summary.buckets.length <= 7 ||
                    index % Math.max(1, Math.ceil(summary.buckets.length / 7)) === 0 ||
                    index === summary.buckets.length - 1;
                  return (
                    <div key={bucket.key} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1">
                      <div
                        className={cn(
                          "w-full rounded-t-md transition-colors",
                          bucket.amount > 0 ? "bg-[#166534] hover:bg-[#14532d]" : "bg-muted"
                        )}
                        style={{ height: `${height}%` }}
                        title={`${bucket.label}: ${formatCurrency(bucket.amount, currency)}`}
                      />
                      <span className={cn("text-[9px] text-muted-foreground whitespace-nowrap", showLabel ? "block" : "invisible")}>
                        {bucket.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5 space-y-4">
            <div>
              <p className="font-semibold text-foreground">{t(lang, "Booking revenue", "बुकिङ आय")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t(lang, "Completed bookings only", "सम्पन्न बुकिङ मात्र")}
              </p>
            </div>
            <div className="rounded-xl bg-primary/10 border border-blue-100 p-4">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                {t(lang, "Collected", "संकलित")}
              </p>
              <p className="text-2xl font-bold text-foreground mt-1">
                {formatCurrency(summary.bookingRevenue, currency)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/40 border border-border p-3 text-xs text-muted-foreground leading-relaxed">
              {t(
                lang,
                "Revenue is recorded when a booking is marked completed/paid. Pending and accepted reservations are not counted until then.",
                "बुकिङ सम्पन्न/भुक्तानी भएपछि मात्र आयमा गणना हुन्छ। पेन्डिङ र स्वीकृत आरक्षण त्यतिन्जेल गणना हुँदैन।"
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <p className="font-semibold text-foreground">{t(lang, "Statement", "विवरण")}</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {summary.custom
                  ? t(
                      lang,
                      `${summary.paymentCount} transactions from ${fromLabel} to ${toLabel}`,
                      `${fromLabel} देखि ${toLabel} सम्मका ${summary.paymentCount} कारोबार`
                    )
                  : t(
                      lang,
                      `${summary.paymentCount} transactions · page ${summary.page} of ${summary.pageCount}`,
                      `${summary.paymentCount} कारोबार · पृष्ठ ${summary.page}/${summary.pageCount}`
                    )}
              </p>
            </div>
            <CreditCard className="w-5 h-5 text-muted-foreground" />
          </div>

          {summary.payments.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
                <Wallet className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">
                {t(lang, "No payments in this range.", "यस अवधिमा कुनै भुक्तानी छैन।")}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                {t(
                  lang,
                  "Mark a booking as paid to see it here.",
                  "बुकिङ भुक्तानी भयो भनी चिन्ह लगाउनुहोस्।"
                )}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {statementGroups.map((group) => {
                const dayTotal = summary.dailyTotals[group.key];
                return (
                  <div key={group.key}>
                    <div className="flex items-center justify-between gap-3 bg-muted/40/80 px-5 py-2">
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                        {formatDateShort(`${group.key}T00:00:00.000Z`)}
                      </span>
                      <span className="text-xs font-semibold text-muted-foreground">
                        {dayTotal
                          ? `${formatCurrency(dayTotal.amount, currency)} · ${dayTotal.count}`
                          : formatCurrency(0, currency)}
                      </span>
                    </div>
                    <div className="divide-y divide-border">
                      {group.payments.map((payment) => (
                        <div key={payment.id} className="flex items-center gap-3 px-5 py-3">
                          <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-primary/10 text-primary-text">
                            <BedDouble className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-foreground truncate">{payment.detail}</p>
                            <p className="text-xs text-muted-foreground">
                              {formatDateTimeShort(payment.paidAt)} · {t(lang, "Booking", "बुकिङ")} ·{" "}
                              {methodLabel(payment.method)}
                            </p>
                          </div>
                          <span className="font-semibold text-foreground shrink-0">
                            {formatCurrency(payment.amount, currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {summary.pageCount > 1 && (
            <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3">
              {summary.page > 1 ? (
                <Link
                  href={statementHref(summary.page - 1)}
                  className="px-3 py-1.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:bg-muted/40"
                >
                  {t(lang, "Previous", "अघिल्लो")}
                </Link>
              ) : (
                <span className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground">
                  {t(lang, "Previous", "अघिल्लो")}
                </span>
              )}
              <span className="text-xs text-muted-foreground">
                {t(lang, `Page ${summary.page} of ${summary.pageCount}`, `पृष्ठ ${summary.page}/${summary.pageCount}`)}
              </span>
              {summary.page < summary.pageCount ? (
                <Link
                  href={statementHref(summary.page + 1)}
                  className="px-3 py-1.5 rounded-lg border border-border text-sm font-medium text-muted-foreground hover:bg-muted/40"
                >
                  {t(lang, "Next", "अर्को")}
                </Link>
              ) : (
                <span className="px-3 py-1.5 rounded-lg border border-border text-sm text-muted-foreground">
                  {t(lang, "Next", "अर्को")}
                </span>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
