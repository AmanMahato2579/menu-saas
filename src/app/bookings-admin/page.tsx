import Link from "next/link";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { getAdminBookableServices, startOfBusinessDay, todayInRestaurantTz } from "@/lib/db";
import { minutesToLabel } from "@/lib/booking-time";
import { formatCurrency, formatDateShort, cn } from "@/lib/utils";
import { t, orderStatusLabel } from "@/lib/i18n";
import { Card, CardContent } from "@/components/ui/card";
import PendingBookingActions from "./PendingBookingActions";
import {
  ArrowRight,
  BadgeCheck,
  BedDouble,
  CalendarDays,
  CheckCircle2,
  Clock,
  Gamepad2,
  Mountain,
  Package,
  QrCode,
  Users,
  Wallet,
  Waves,
} from "lucide-react";

export const metadata = { title: "Bookings Dashboard – MenuQR" };
export const dynamic = "force-dynamic";

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700",
  ACCEPTED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
  COMPLETED: "bg-blue-100 text-blue-700",
  CANCELLED: "bg-gray-200 text-gray-600",
};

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

function serviceIcon(type: string) {
  switch (type) {
    case "ROOM":
      return BedDouble;
    case "POOL":
      return Waves;
    case "TABLE_GAME":
      return Gamepad2;
    case "ADVENTURE":
      return Mountain;
    default:
      return Package;
  }
}

export default async function BookingsDashboardPage() {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  const today = todayInRestaurantTz();

  const [restaurant, todayBookings, pendingCount, pendingBookings, revenueToday, monthRevenue, services] =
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
      color: "text-emerald-600",
      bg: "bg-emerald-50",
      href: "/bookings-admin/revenue",
    },
    {
      label: t(lang, "Bookings today", "आजका बुकिङ"),
      value: String(todayBookings.length),
      hint: t(lang, "View today's schedule", "आजको तालिका हेर्नुहोस्"),
      icon: CalendarDays,
      color: "text-blue-600",
      bg: "bg-blue-50",
      href: `/bookings-admin/bookings?date=${today}`,
    },
    {
      label: t(lang, "Awaiting confirmation", "पुष्टि पर्खंदै"),
      value: String(pendingCount),
      hint: pendingHint,
      icon: Clock,
      color: "text-amber-600",
      bg: "bg-amber-50",
      href: "#pending-requests",
    },
    {
      label: t(lang, "Active services", "सक्रिय सेवाहरू"),
      value: String(activeServices.length),
      hint: t(lang, "Manage services", "सेवाहरू व्यवस्थापन"),
      icon: Package,
      color: "text-purple-600",
      bg: "bg-purple-50",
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
          <h1 className="text-2xl font-bold text-gray-900">{t(lang, "Booking dashboard", "बुकिङ ड्यासबोर्ड")}</h1>
          <p className="text-gray-500 text-sm mt-1">
            {t(
              lang,
              "Overview of today's reservations, services and money collected.",
              "आजका आरक्षण, सेवा र संकलित रकमको अवलोकन।"
            )}
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-bold bg-purple-50 text-purple-700 border border-purple-200">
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
            <Card className="h-full hover:shadow-md hover:border-orange-200 transition-all">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm text-gray-500 font-medium flex items-center gap-1">
                      {label}
                      <ArrowRight className="w-3.5 h-3.5 text-orange-500 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                    </p>
                    <p className={cn("text-2xl font-bold mt-1 truncate", color)}>{value}</p>
                    <p className="text-xs text-gray-400 mt-1">{hint}</p>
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
            className="group rounded-2xl border border-gray-200 bg-white p-4 hover:border-orange-300 hover:shadow-sm transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center">
                <Icon className="w-4.5 h-4.5" />
              </div>
              <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-orange-500" />
            </div>
            <p className="mt-3 text-sm font-semibold text-gray-900">{label}</p>
            <p className="text-xs text-gray-500 mt-0.5">{description}</p>
          </Link>
        ))}
      </div>

      {/* Pending requests across all dates — the destination of the
          "Awaiting confirmation" stat card. */}
      <Card id="pending-requests" className="scroll-mt-6">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
            <div>
              <p className="font-semibold text-gray-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-amber-500" />
                {t(lang, "Awaiting confirmation", "पुष्टि पर्खंदै")}
                <span className="text-xs px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">
                  {pendingCount}
                </span>
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                {pendingCount === 0
                  ? t(lang, "No requests waiting for review.", "समीक्षाका लागि कुनै अनुरोध छैन।")
                  : `${pendingToday} ${t(lang, "today", "आज")} · ${pendingUpcoming} ${t(lang, "upcoming", "आगामी")}`}
              </p>
            </div>
            <Link
              href="/bookings-admin/bookings"
              className="text-xs font-medium text-orange-600 hover:underline"
            >
              {t(lang, "Open bookings", "बुकिङ खोल्नुहोस्")} →
            </Link>
          </div>

          {pendingBookings.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <div className="w-12 h-12 rounded-2xl bg-green-50 flex items-center justify-center mx-auto mb-3">
                <CheckCircle2 className="w-6 h-6 text-green-500" />
              </div>
              <p className="text-sm text-gray-500">
                {t(lang, "You're all caught up — no pending requests.", "तपाईं अपडेट छ — कुनै पेन्डिङ अनुरोध छैन।")}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {pendingBookings.map((booking) => {
                const Icon = serviceIcon(booking.service.type);
                return (
                  <div key={booking.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-[12rem]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-medium text-gray-800 truncate">
                          {booking.contactName}
                        </p>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">
                          {dayLabel(booking.bookingDate, today, lang)} ·{" "}
                          {minutesToLabel(booking.startMinutes)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 truncate">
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
                        <span className="text-sm font-semibold text-gray-700">
                          {formatCurrency(Number(booking.amount), currency)}
                        </span>
                      )}
                      <Link
                        href={`/bookings-admin/bookings?date=${booking.bookingDate}`}
                        className="text-xs font-medium text-orange-600 hover:underline"
                      >
                        {t(lang, "View day", "दिन हेर्नुहोस्")} →
                      </Link>
                      <PendingBookingActions bookingId={booking.id} language={lang} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {pendingCount > pendingBookings.length && (
            <div className="border-t border-gray-100 px-5 py-3 text-center">
              <Link
                href="/bookings-admin/bookings"
                className="text-xs font-medium text-orange-600 hover:underline"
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
        {/* Today's schedule */}
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
              <div>
                <p className="font-semibold text-gray-900 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-orange-500" />
                  {t(lang, "Today's schedule", "आजको तालिका")}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">{today}</p>
              </div>
              <Link
                href="/bookings-admin/bookings"
                className="text-xs font-medium text-orange-600 hover:underline"
              >
                {t(lang, "View all", "सबै हेर्नुहोस्")} →
              </Link>
            </div>

            {todayBookings.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <CalendarDays className="w-6 h-6 text-gray-300" />
                </div>
                <p className="text-sm text-gray-500">
                  {t(lang, "No bookings scheduled for today.", "आजको लागि कुनै बुकिङ छैन।")}
                </p>
                <Link
                  href="/bookings-admin/bookings?tab=qr"
                  className="inline-block mt-3 text-sm font-medium text-orange-600 hover:underline"
                >
                  {t(lang, "Share a booking QR →", "बुकिङ QR सेयर गर्नुहोस् →")}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {todayBookings.map((booking) => {
                  const Icon = serviceIcon(booking.service.type);
                  return (
                    <div key={booking.id} className="flex items-center gap-3 px-5 py-3">
                      <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-gray-800 truncate">
                            {booking.contactName}
                          </p>
                          <span
                            className={cn(
                              "text-[10px] px-2 py-0.5 rounded-full font-semibold",
                              STATUS_STYLES[booking.status] ?? "bg-gray-100 text-gray-600"
                            )}
                          >
                            {orderStatusLabel(booking.status, lang)}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500 truncate">
                          {minutesToLabel(booking.startMinutes)} · {booking.service.name}
                          {booking.planName ? ` · ${booking.planName}` : ""}
                          {" · "}
                          {booking.guests} {t(lang, "guests", "जना")}
                        </p>
                      </div>
                      {booking.amount != null && Number(booking.amount) > 0 && (
                        <span className="text-sm font-semibold text-gray-800 shrink-0">
                          {formatCurrency(Number(booking.amount), currency)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Available services */}
        <Card>
          <CardContent className="p-0">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-gray-100">
              <div>
                <p className="font-semibold text-gray-900 flex items-center gap-2">
                  <Package className="w-4 h-4 text-orange-500" />
                  {t(lang, "Available services", "उपलब्ध सेवाहरू")}
                </p>
                <p className="text-xs text-gray-400 mt-0.5">
                  {activeServices.length} {t(lang, "shown to guests", "ग्राहकलाई देखिएको")}
                </p>
              </div>
              <Link
                href="/bookings-admin/services"
                className="text-xs font-medium text-orange-600 hover:underline"
              >
                {t(lang, "Manage", "व्यवस्थापन")} →
              </Link>
            </div>

            {activeServices.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <Package className="w-6 h-6 text-gray-300" />
                </div>
                <p className="text-sm text-gray-500">
                  {t(lang, "No services yet. Add your first bookable service.", "अहिलेसम्म कुनै सेवा छैन। पहिलो सेवा थप्नुहोस्।")}
                </p>
                <Link
                  href="/bookings-admin/services"
                  className="inline-block mt-3 text-sm font-medium text-orange-600 hover:underline"
                >
                  {t(lang, "Add a service →", "सेवा थप्नुहोस् →")}
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {activeServices.slice(0, 6).map((service) => {
                  const Icon = serviceIcon(service.type);
                  const activePlans = service.plans.filter((plan) => plan.isActive).length;
                  return (
                    <div key={service.id} className="flex items-center gap-3 px-5 py-3">
                      <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0 overflow-hidden">
                        {service.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={service.imageUrl} alt={service.name} className="w-full h-full object-cover" />
                        ) : (
                          <Icon className="w-4 h-4" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-medium text-gray-800 truncate">{service.name}</p>
                          {!service.isBookable && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 font-semibold">
                              {t(lang, "Info only", "जानकारी")}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 truncate">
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
                          className="w-8 h-8 rounded-lg border border-gray-200 text-gray-500 hover:text-orange-600 hover:border-orange-300 flex items-center justify-center"
                          aria-label={t(lang, "Show QR code", "QR कोड देखाउनुहोस्")}
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </Link>
                        <Link
                          href={`/bookings-admin/services/${service.id}`}
                          className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-50"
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

      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-white text-emerald-600 flex items-center justify-center border border-emerald-200">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-emerald-800">
              {t(lang, "Last 30 days", "पछिल्ला ३० दिन")}
            </p>
            <p className="text-xs text-emerald-700">
              {t(lang, "Paid booking revenue", "भुक्तानी भएको बुकिङ आय")}
            </p>
          </div>
        </div>
        <p className="text-2xl font-bold text-emerald-700">{formatCurrency(monthRevenueValue, currency)}</p>
      </div>
    </div>
  );
}
