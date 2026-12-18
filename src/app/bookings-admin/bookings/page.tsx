import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookings, getAdminBookableServices, getAwaitingPaymentBookings, todayInRestaurantTz } from "@/lib/db";
import BookingsHub from "./BookingsHub";

export const metadata = { title: "Bookings & QR – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingOnlyBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; tab?: string; service?: string; view?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  const params = await searchParams;
  const bookingDate = /^\d{4}-\d{2}-\d{2}$/.test(params.date ?? "")
    ? params.date!
    : todayInRestaurantTz();
  const initialTab = params.tab === "qr" ? "qr" : "requests";
  const selectedService = params.service?.trim() || null;
  const initialView = params.view === "awaiting-payment" ? "awaiting-payment" as const : "date" as const;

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

  if (!restaurant) {
    return <div className="text-sm text-muted-foreground">{t("EN", "Restaurant not found.", "रेस्टुरेन्ट भेटिएन।")}</div>;
  }

  const lang = restaurant.language ?? "EN";

  if (!restaurant.bookingsEnabled) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings", "बुकिङहरू")}</h1>
        <div className="bg-card rounded-2xl border border-border p-10 text-center text-sm text-muted-foreground">
          {t(
            lang,
            "Bookings are currently switched off. Turn them on in Settings to receive requests.",
            "बुकिङ अहिले बन्द छ। अनुरोध प्राप्त गर्न सेटिङमा सक्रिय गर्नुहोस्।"
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookings", "बुकिङहरू")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(
            lang,
            "Review guest requests, confirm reservations and print QR codes for your services.",
            "ग्राहकका अनुरोध समीक्षा गर्नुहोस्, आरक्षण पुष्टि गर्नुहोस् र सेवाहरूका QR कोड प्रिन्ट गर्नुहोस्।"
          )}
        </p>
      </div>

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
