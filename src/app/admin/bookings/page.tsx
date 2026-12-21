import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookings, getAdminBookableServices, getAwaitingPaymentBookings, todayInRestaurantTz } from "@/lib/db";
import Link from "next/link";
import { CalendarCheck, LayoutGrid } from "lucide-react";
import BookingsHub from "@/app/bookings-admin/bookings/BookingsHub";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Bookings & QR – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; tab?: string; service?: string; view?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings");
  const { date, tab, service, view } = await searchParams;
  const bookingDate = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : todayInRestaurantTz();
  const initialTab = tab === "qr" ? "qr" : "requests";
  const selectedService = service?.trim() || null;
  const initialView = view === "awaiting-payment" ? "awaiting-payment" as const : "date" as const;

  const [restaurant, bookings, services] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { language: true, bookingsEnabled: true, currency: true, slug: true },
    }),
    initialView === "awaiting-payment"
      ? getAwaitingPaymentBookings(user.restaurantId!)
      : getAdminBookings(user.restaurantId!, bookingDate),
    getAdminBookableServices(user.restaurantId!),
  ]);
  const lang = restaurant?.language ?? "EN";

  if (!restaurant?.bookingsEnabled) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings & QR", "बुकिङ र QR")}</h1>
        <p className="text-sm text-muted-foreground">{t(lang, "Booking feature is off. Ask your super-admin to enable it.", "बुकिङ सुविधा बन्द छ। सुपर-एडमिनसँग कुरा गर्नुहोस्।")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings & QR", "बुकिङ र QR")}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t(lang, "Accept, reject, track bookings, and share QR posters for your services.", "बुकिङ स्वीकार, अस्वीकार, ट्र्याक गर्नुहोस् र सेवाका QR पोस्टर सेयर गर्नुहोस्।")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/menu"
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <LayoutGrid className="w-4 h-4" /> {t(lang, "Catalogue", "क्याटलग")}
          </Link>
          <Link
            href="/admin/bookings/services"
            className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
          >
            <CalendarCheck className="w-4 h-4" /> {t(lang, "Bookable services", "बुक हुने सेवाहरू")}
          </Link>
        </div>
      </div>

      {services.filter((s) => s.isActive).length === 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
          {t(lang, "No active bookable services yet. Add a service so guests can see and book it right away.", "अहिलेसम्म कुनै सक्रिय सेवा छैन। ग्राहकले तुरुन्त देख्न र बुक गर्न सेवा थप्नुहोस्।")}{" "}
          <Link href="/admin/bookings/services?new=1" className="underline font-semibold">{t(lang, "Add service", "सेवा थप्नुहोस्")}</Link>
        </div>
      )}

      <BookingsHub
        slug={restaurant.slug}
        language={lang}
        currency={restaurant.currency}
        initialDate={bookingDate}
        initialBookings={JSON.parse(JSON.stringify(bookings))}
        services={JSON.parse(JSON.stringify(services))}
        initialTab={initialTab}
        initialServiceId={selectedService}
        initialView={initialView}
      />
    </div>
  );
}
