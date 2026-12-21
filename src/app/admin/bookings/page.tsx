import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookings, getAwaitingPaymentBookings, todayInRestaurantTz } from "@/lib/db";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import BookingsClient from "./BookingsClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Bookings – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function BookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings");
  const { date, view } = await searchParams;
  const bookingDate = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date! : todayInRestaurantTz();
  const initialView = view === "awaiting-payment" ? "awaiting-payment" as const : "date" as const;

  const [restaurant, bookings, serviceCount] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { language: true, bookingsEnabled: true, currency: true },
    }),
    initialView === "awaiting-payment"
      ? getAwaitingPaymentBookings(user.restaurantId!)
      : getAdminBookings(user.restaurantId!, bookingDate),
    prisma.bookableService.count({ where: { restaurantId: user.restaurantId!, isActive: true } }),
  ]);
  const lang = restaurant?.language ?? "EN";

  if (!restaurant?.bookingsEnabled) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings", "बुकिङहरू")}</h1>
        <p className="text-sm text-muted-foreground">{t(lang, "Booking feature is off. Ask your super-admin to enable it.", "बुकिङ सुविधा बन्द छ। सुपर-एडमिनसँग कुरा गर्नुहोस्।")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings", "बुकिङहरू")}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t(lang, "Accept, reject and track service bookings for each day.", "हरेक दिनको सेवा बुकिङ स्वीकार, अस्वीकार र ट्र्याक गर्नुहोस्।")}
          </p>
        </div>
        <Link
          href="/admin/bookings/services"
          className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted"
        >
          <CalendarCheck className="w-4 h-4" /> {t(lang, "Services", "सेवाहरू")}
        </Link>
      </div>

      {serviceCount === 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          {t(lang, "No bookable services yet. Add a room, pool or activity first.", "अहिलेसम्म कुनै सेवा छैन। पहिले कोठा, पोखरी वा गतिविधि थप्नुहोस्।")} {" "}
          <Link href="/admin/bookings/services" className="underline font-medium">{t(lang, "Add service", "सेवा थप्नुहोस्")}</Link>
        </div>
      )}

      <BookingsClient
        key={`${initialView}:${bookingDate}`}
        initialBookings={JSON.parse(JSON.stringify(bookings))}
        initialDate={bookingDate}
        language={lang}
        currency={restaurant?.currency ?? "Rs."}
        initialView={initialView}
      />
    </div>
  );
}
