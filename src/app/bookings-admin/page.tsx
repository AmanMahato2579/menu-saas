import Link from "next/link";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getAdminBookableServices, startOfBusinessDay, todayInRestaurantTz } from "@/lib/db";
import { minutesToLabel } from "@/lib/booking-time";
import { formatCurrency, formatDateShort, cn } from "@/lib/utils";
import { t, orderStatusLabel } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import PendingBookingActions from "./PendingBookingActions";
import ServiceThumb from "@/components/admin/ServiceThumb";
import StatusChip from "@/components/admin/StatusChip";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Package,
  QrCode,
  Users,
  Wallet,
} from "lucide-react";

export const metadata = { title: "Bookings Dashboard – Qevyra" };
export const dynamic = "force-dynamic";

/** Start of the rolling 30-day revenue window (kept outside render for purity). */
function last30DaysStart() {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
}

/** "Today" / "Tomorrow" / "Dec 17" for a YYYY-MM-DD booking date. */
function dayLabel(date: string, today: string, lang: string) {
  if (date === today) return t(lang, "Today", "आज");
  const [y, m, d] = today.split("-").map(Number);
  const tomorrow = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
  if (date === tomorrow) return t(lang, "Tomorrow", "भोलि");
  return formatDateShort(`${date}T00:00:00.000Z`);
}

export default async function BookingsDashboardPage() {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  const today = todayInRestaurantTz();

  const [restaurant, todayBookings, pendingCount, pendingBookings, awaitingPaymentCount, awaitingPaymentBookings, revenueToday, monthRevenue, services] =
    await Promise.all([
      prisma.restaurant.findUnique({
        where: { id: restaurantId },
        select: {
          name: true,
          currency: true,
          language: true,
          plan: true,
          bookingsEnabled: true,
        },
      }),
      prisma.booking.findMany({
        where: { restaurantId, bookingDate: today },
        orderBy: [{ startMinutes: "asc" }, { createdAt: "asc" }],
        take: 100,
        include: { service: { select: { name: true, type: true } } },
      }),
      prisma.booking.count({ where: { restaurantId, status: "PENDING" } }),
      prisma.booking.findMany({
        where: { restaurantId, status: "PENDING" },
        orderBy: [{ bookingDate: "asc" }, { startMinutes: "asc" }],
        take: 50,
        include: { service: { select: { name: true, type: true } } },
      }),
      prisma.booking.count({ where: { restaurantId, status: "ACCEPTED" } }),
      prisma.booking.findMany({
        where: { restaurantId, status: "ACCEPTED" },
        orderBy: [{ bookingDate: "asc" }, { startMinutes: "asc" }],
        take: 8,
        include: { service: { select: { name: true, type: true } } },
      }),
      prisma.payment.aggregate({
        where: { restaurantId, type: "BOOKING", paidAt: { gte: startOfBusinessDay() } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: {
          restaurantId,
          type: "BOOKING",
          paidAt: { gte: last30DaysStart() },
        },
        _sum: { amount: true },
      }),
      getAdminBookableServices(restaurantId),
    ]);

  const planRow = restaurant?.plan
    ? await prisma.plan.findUnique({ where: { id: restaurant.plan }, select: { name: true } })
    : null;

  const lang = restaurant?.language ?? "EN";
  const currency = restaurant?.currency ?? "Rs.";
  const planName = planRow?.name ?? restaurant?.plan?.replace(/_/g, " ") ?? "Bookings";
  const activeServices = services.filter((service) => service.isActive);
  const firstName = (user.name ?? "Admin").trim().split(/\s+/)[0];

  const todayRevenue = Number(revenueToday._sum.amount ?? 0);
  const monthRevenueValue = Number(monthRevenue._sum.amount ?? 0);
  const pendingToday = todayBookings.filter((booking) => booking.status === "PENDING").length;
  const pendingUpcoming = Math.max(0, pendingCount - pendingToday);
  const pendingHint =
    pendingCount === 0
      ? t(lang, "All caught up", "सबै सकियो")
      : `${pendingToday} ${t(lang, "today", "आज")} · ${pendingUpcoming} ${t(lang, "upcoming", "आगामी")}`;

  const stats = [
    {
      label: t(lang, "Revenue today", "आजको आय"),
      value: formatCurrency(todayRevenue, currency),
      hint: t(lang, "Paid bookings today", "आज भुक्तानी भएका बुकिङ"),
      icon: Wallet,
      color: "text-success",
      bg: "bg-success/10",
      href: "/bookings-admin/revenue",
    },
    {
      label: t(lang, "Bookings today", "आजका बुकिङ"),
      value: String(todayBookings.length),
      hint: t(lang, "View today's schedule", "आजको तालिका हेर्नुहोस्"),
      icon: CalendarDays,
      color: "text-primary-text",
      bg: "bg-primary/10",
      href: `/bookings-admin/bookings?date=${today}`,
    },
    {
      label: t(lang, "Awaiting confirmation", "पुष्टि पर्खंदै"),
      value: String(pendingCount),
      hint: pendingHint,
      icon: Clock,
      color: "text-warning",
      bg: "bg-warning/10",
      href: "#pending-requests",
    },
    {
      label: t(lang, "Awaiting payment", "भुक्तानी पर्खिरहेको"),
      value: String(awaitingPaymentCount),
      hint: t(lang, "Accepted, not marked paid (all dates)", "स्वीकृत, भुक्तानी नचिन्हिएको (सबै मिति)"),
      icon: Wallet,
      color: "text-primary-text",
      bg: "bg-primary/10",
      href: "/bookings-admin/bookings?view=awaiting-payment",
    },
    {
      label: t(lang, "Active services", "सक्रिय सेवाहरू"),
      value: String(activeServices.length),
      hint: t(lang, "Manage services", "सेवाहरू व्यवस्थापन"),
      icon: Package,
      color: "text-muted-foreground",
      bg: "bg-muted",
      href: "/bookings-admin/services",
    },
  ];

  const quickActions = [
    {
      href: "/bookings-admin/services",
      label: t(lang, "Manage services", "सेवाहरू व्यवस्थापन"),
      description: t(lang, "Add rooms, pools and adventures", "कोठा, पोखरी र साहसिक सेवा थप्नुहोस्"),
      icon: Package,
    },
    {
      href: "/bookings-admin/bookings",
      label: t(lang, "Booking requests", "बुकिङ अनुरोध"),
      description: t(lang, "Accept, decline or complete", "स्वीकार, अस्वीकार वा सम्पन्न गर्नुहोस्"),
      icon: CalendarDays,
    },
    {
      href: "/bookings-admin/bookings?tab=qr",
      label: t(lang, "QR codes", "QR कोडहरू"),
      description: t(lang, "Printable booking posters", "प्रिन्ट गर्न मिल्ने बुकिङ पोस्टर"),
      icon: QrCode,
    },
    {
      href: "/bookings-admin/revenue",
      label: t(lang, "Revenue", "आय"),
      description: t(lang, "Payments and statements", "भुक्तानी र विवरण"),
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-text">
            {t(lang, "Today at your venue", "आज तपाईंको स्थानमा")}
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-foreground font-heading">
            {t(lang, `Here's what's happening, ${firstName}`, `${firstName}जी, आज यो भइरहेको छ`)}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t(
              lang,
              "A calm view of today's reservations, services and payments.",
              "आजका आरक्षण, सेवा र भुक्तानीको शान्त अवलोकन।"
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold bg-primary/5 text-primary-text border border-primary/20">
          <BadgeCheck className="w-4 h-4" />
          {planName}
          <span className="text-xs font-normal opacity-70">{t(lang, "Plan", "योजना")}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map(({ label, value, hint, icon: Icon, color, bg, href }) => (
          <Link
            key={label}
            href={href}
            className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2"
          >
            <Card className="h-full hover:shadow-md hover:border-primary/20 transition-all">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-muted-foreground font-medium flex items-center gap-1">
                      {label}
                      <ArrowRight className="w-3.5 h-3.5 text-primary-text opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </p>
                    <p className={cn("text-2xl font-bold mt-1 truncate", color)}>{value}</p>
                    <p className="text-xs text-muted-foreground mt-1">{hint}</p>
                  </div>
                  <div className={cn("w-11 h-11 rounded-xl flex items-center justify-center shrink-0", bg)}>
                    <Icon className={cn("w-5 h-5", color)} />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {quickActions.map(({ href, label, description, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl border border-border bg-card p-4 transition-[border-color,box-shadow] duration-150 hover:border-primary/30 hover:shadow-sm"
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-lg bg-muted text-primary-text flex items-center justify-center">
                <Icon className="w-4.5 h-4.5" />
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground group-hover:text-primary-text" />
            </div>
            <p className="mt-3 text-sm font-semibold text-foreground">{label}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </Link>
        ))}
      </div>

      {/* Pending requests across all dates — the destination of the
          "Awaiting confirmation" stat card. */}
      <Card id="pending-requests" className="scroll-mt-6">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <p className="font-semibold text-foreground flex flex-wrap items-center gap-2">
                <Clock className="w-4 h-4 text-warning" />
                {t(lang, "Awaiting confirmation", "पुष्टि पर्खंदै")}
                <span className="text-xs px-2 py-0.5 rounded-full bg-warning/10 text-warning font-semibold">
                  {pendingCount}
                </span>
                <span className="step-pill" data-state="current">
                  {t(lang, "Needs action", "कार्य आवश्यक")}
                </span>
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {pendingCount === 0
                  ? t(lang, "No requests waiting for review.", "समीक्षाका लागि कुनै अनुरोध छैन।")
                  : `${pendingToday} ${t(lang, "today", "आज")} · ${pendingUpcoming} ${t(lang, "upcoming", "आगामी")}`}
              </p>
            </div>
            <Link
              href="/bookings-admin/bookings"
              className="text-xs font-medium text-primary-text hover:underline"
            >
              {t(lang, "Open bookings", "बुकिङ खोल्नुहोस्")} →
            </Link>
          </div>

          {pendingBookings.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10">
                <CheckCircle2 className="h-6 w-6 text-success" />
              </div>
              <p className="text-sm text-muted-foreground">
                {t(lang, "You're all caught up — no pending requests.", "तपाईं अपडेट छ — कुनै पेन्डिङ अनुरोध छैन।")}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {pendingBookings.map((booking) => (
                  <div key={booking.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <ServiceThumb name={booking.service.name} type={booking.service.type} />
                    <div className="flex-1 min-w-[12rem]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-foreground truncate">
                          {booking.contactName}
                        </p>
                        <span className="status-pending text-[10px] font-semibold">
                          {dayLabel(booking.bookingDate, today, lang)} ·{" "}
                          {minutesToLabel(booking.startMinutes)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {booking.service.name}
                        {booking.planName ? ` · ${booking.planName}` : ""}
                        {" · "}
                        {booking.guests} {t(lang, "guests", "जना")}
                        {" · "}
                        {booking.contactPhone}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {booking.amount != null && Number(booking.amount) > 0 && (
                        <span className="text-sm font-semibold text-foreground">
                          {formatCurrency(Number(booking.amount), currency)}
                        </span>
                      )}
                      <Link
                        href={`/bookings-admin/bookings?date=${booking.bookingDate}`}
                        className="text-xs font-medium text-primary-text hover:underline"
                      >
                        {t(lang, "View day", "दिन हेर्नुहोस्")} →
                      </Link>
                      <PendingBookingActions bookingId={booking.id} language={lang} />
                    </div>
                  </div>
              ))}
            </div>
          )}

          {pendingCount > pendingBookings.length && (
            <div className="border-t border-border px-5 py-3 text-center">
              <Link
                href="/bookings-admin/bookings"
                className="text-xs font-medium text-primary-text hover:underline"
              >
                {t(
                  lang,
                  `Showing first ${pendingBookings.length} of ${pendingCount} — open bookings`,
                  `पहिलो ${pendingBookings.length}/${pendingCount} देखाइएको — बुकिङ खोल्नुहोस्`
                )}
              </Link>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Accepted but not paid yet — visible across ALL dates so nothing is forgotten. */}
      <Card className="scroll-mt-6">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-border">
            <div>
              <p className="font-semibold text-foreground flex flex-wrap items-center gap-2">
                <Wallet className="w-4 h-4 text-primary-text" />
                {t(lang, "Awaiting payment", "भुक्तानी पर्खिरहेको")}
                <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary-text font-semibold">
                  {awaitingPaymentCount}
                </span>
                <span className="step-pill" data-state="current">
                  {t(lang, "Needs action", "कार्य आवश्यक")}
                </span>
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t(lang, "Accepted bookings not marked paid yet (all dates).", "स्वीकृत तर भुक्तानी नचिन्हिएका बुकिङ (सबै मिति)।")}
              </p>
            </div>
            <Link
              href="/bookings-admin/bookings?view=awaiting-payment"
              className="text-xs font-medium text-primary-text hover:underline"
            >
              {t(lang, "View all", "सबै हेर्नुहोस्")} →
            </Link>
          </div>

          {awaitingPaymentBookings.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10">
                <CheckCircle2 className="h-6 w-6 text-success" />
              </div>
              <p className="text-sm text-muted-foreground">
                {t(lang, "No accepted bookings waiting for payment.", "भुक्तानी पर्खिरहेको कुनै स्वीकृत बुकिङ छैन।")}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {awaitingPaymentBookings.map((booking) => (
                <Link
                  key={booking.id}
                  href="/bookings-admin/bookings?view=awaiting-payment"
                  className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-muted/30 transition-colors"
                >
                  <ServiceThumb name={booking.service.name} type={booking.service.type} />
                  <div className="flex-1 min-w-[12rem]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-medium text-foreground truncate">
                        {booking.contactName}
                      </p>
                      <StatusChip status="ACCEPTED" label={orderStatusLabel("ACCEPTED", lang)} />
                      <span className="text-[11px] text-muted-foreground">
                        {dayLabel(booking.bookingDate, today, lang)} · {minutesToLabel(booking.startMinutes)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {booking.service.name}
                      {booking.planName ? ` · ${booking.planName}` : ""}
                      {" · "}
                      {booking.guests} {t(lang, "guests", "जना")}
                      {booking.amount ? ` · ${formatCurrency(String(booking.amount), currency)}` : ""}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-primary-text">{t(lang, "Mark paid", "भुक्तानी भयो")} →</span>
                </Link>
              ))}
              {awaitingPaymentCount > awaitingPaymentBookings.length && (
                <div className="px-5 py-3 text-xs text-muted-foreground">
                  +{awaitingPaymentCount - awaitingPaymentBookings.length} {t(lang, "more — open the full list", "थप — पूरा सूची खोल्नुहोस्")}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Today's schedule */}
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
              <div>
                <p className="font-semibold text-foreground flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-primary-text" />
                  {t(lang, "Today's schedule", "आजको तालिका")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">{today}</p>
              </div>
              <Link
                href="/bookings-admin/bookings"
                className="text-xs font-medium text-primary-text hover:underline"
              >
                {t(lang, "View all", "सबै हेर्नुहोस्")} →
              </Link>
            </div>

            {todayBookings.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
                  <CalendarDays className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t(lang, "No bookings scheduled for today.", "आजको लागि कुनै बुकिङ छैन।")}
                </p>
                <Link
                  href="/bookings-admin/bookings?tab=qr"
                  className="inline-block mt-3 text-sm font-medium text-primary-text hover:underline"
                >
                  {t(lang, "Share a booking QR →", "बुकिङ QR सेयर गर्नुहोस् →")}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {todayBookings.map((booking) => (
                    <div key={booking.id} className="flex items-center gap-3 px-5 py-3">
                      <ServiceThumb name={booking.service.name} type={booking.service.type} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-foreground truncate">
                            {booking.contactName}
                          </p>
                          <StatusChip status={booking.status} label={orderStatusLabel(booking.status, lang)} />
                          <span
                            className="step-pill"
                            data-state={booking.status === "PENDING" ? "current" : booking.status === "ACCEPTED" ? "todo" : "done"}
                          >
                            {booking.status === "PENDING"
                              ? t(lang, "Needs action", "कार्य आवश्यक")
                              : booking.status === "ACCEPTED"
                                ? t(lang, "Waiting", "पर्खिरहेको")
                                : t(lang, "Done", "सम्पन्न")}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {minutesToLabel(booking.startMinutes)} · {booking.service.name}
                          {booking.planName ? ` · ${booking.planName}` : ""}
                          {" · "}
                          {booking.guests} {t(lang, "guests", "जना")}
                        </p>
                      </div>
                      {booking.amount != null && Number(booking.amount) > 0 && (
                        <span className="text-sm font-semibold text-foreground shrink-0">
                          {formatCurrency(Number(booking.amount), currency)}
                        </span>
                      )}
                    </div>
              ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Available services */}
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-border">
              <div>
                <p className="font-semibold text-foreground flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary-text" />
                  {t(lang, "Available services", "उपलब्ध सेवाहरू")}
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {activeServices.length} {t(lang, "shown to guests", "ग्राहकलाई देखिएको")}
                </p>
              </div>
              <Link
                href="/bookings-admin/services"
                className="text-xs font-medium text-primary-text hover:underline"
              >
                {t(lang, "Manage", "व्यवस्थापन")} →
              </Link>
            </div>

            {activeServices.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <div className="w-12 h-12 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-3">
                  <Package className="w-6 h-6 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">
                  {t(lang, "No services yet. Add your first bookable service.", "अहिलेसम्म कुनै सेवा छैन। पहिलो सेवा थप्नुहोस्।")}
                </p>
                <Link
                  href="/bookings-admin/services"
                  className="inline-block mt-3 text-sm font-medium text-primary-text hover:underline"
                >
                  {t(lang, "Add a service →", "सेवा थप्नुहोस् →")}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {activeServices.slice(0, 6).map((service) => {
                  const activePlans = service.plans.filter((plan) => plan.isActive).length;
                  return (
                    <div key={service.id} className="flex items-center gap-3 px-5 py-3">
                      <ServiceThumb name={service.name} type={service.type} imageUrl={service.imageUrl} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-foreground truncate">{service.name}</p>
                          {!service.isBookable && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 font-semibold">
                              {t(lang, "Info only", "जानकारी")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatCurrency(Number(service.price), currency)}
                          {" · "}
                          <Users className="w-3 h-3 inline -mt-0.5" /> {service.capacity}
                          {activePlans > 0 && ` · ${activePlans} ${t(lang, "plans", "योजना")}`}
                          {service._count.bookings > 0 && ` · ${service._count.bookings} ${t(lang, "bookings", "बुकिङ")}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Link
                          href={`/bookings-admin/bookings?tab=qr&service=${service.id}`}
                          className="w-8 h-8 rounded-lg border border-border text-muted-foreground hover:text-primary-text hover:border-orange-300 flex items-center justify-center"
                          aria-label={t(lang, "Show QR code", "QR कोड देखाउनुहोस्")}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/bookings-admin/services/${service.id}`}
                          className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted/40"
                        >
                          {t(lang, "Manage", "व्यवस्थापन")}
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success/10 text-success">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground">
              {t(lang, "Last 30 days", "पछिल्ला ३० दिन")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(lang, "Paid booking revenue", "भुक्तानी भएको बुकिङ आय")}
            </p>
          </div>
        </div>
        <p className="font-heading text-2xl font-semibold text-foreground">{formatCurrency(monthRevenueValue, currency)}</p>
      </div>
    </div>
  );
}
