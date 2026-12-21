import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import SettingsClient from "@/app/admin/settings/SettingsClient";
import { canBookings, canManageOrders, canUseQrTables, getAdminAccessContext } from "@/lib/admin-access";

export const metadata = { title: "Settings – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingOnlySettingsPage() {
  const user = await requireRestaurantAdmin();
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: user.restaurantId! },
  });

  if (!restaurant) return <div className="text-sm text-muted-foreground">Venue not found.</div>;
  const lang = restaurant.language;
  const access = await getAdminAccessContext(restaurant);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {t(lang, "Venue settings", "स्थान सेटिङहरू")}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(lang, "Update your venue information and booking preferences", "आफ्नो स्थानको जानकारी र बुकिङ प्राथमिकता अपडेट गर्नुहोस्")}
        </p>
      </div>
      <SettingsClient
        restaurant={JSON.parse(JSON.stringify(restaurant))}
        redirectTo="/bookings-admin"
        capabilities={{
          canManageBookings: canBookings(access),
          canManageOrders: canManageOrders(access),
          canUseQrTables: canUseQrTables(access),
        }}
      />
    </div>
  );
}
