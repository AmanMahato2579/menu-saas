import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookableServices } from "@/lib/db";
import BookingServicesClient from "@/app/admin/bookings/services/BookingServicesClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Services – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingOnlyServicesPage() {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings/services"); // uses same capability
  const [restaurant, services] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { language: true, currency: true },
    }),
    getAdminBookableServices(user.restaurantId!),
  ]);
  const language = restaurant?.language ?? "EN";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t(language, "Services", "सेवाहरू")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(
            language,
            "The experiences guests can book — rooms, pools, courts, adventures and more.",
            "ग्राहकले बुक गर्न सक्ने अनुभवहरू — कोठा, पोखरी, कोर्ट, साहसिक यात्रा र थप।"
          )}
        </p>
      </div>
      <BookingServicesClient
        initialServices={JSON.parse(JSON.stringify(services))}
        language={language}
        currency={restaurant?.currency ?? "Rs."}
        basePath="/bookings-admin"
      />
    </div>
  );
}
