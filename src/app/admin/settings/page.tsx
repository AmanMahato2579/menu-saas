import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { canBookings, canManageOrders, canTakeOrders, canUseMenu, canUseQrTables, getAdminAccessContext } from "@/lib/admin-access";
import SettingsClient from "./SettingsClient";

export const metadata = { title: "Settings – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const user = await requireRestaurantAdmin();
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: user.restaurantId! },
  });

  if (!restaurant) return <div>Restaurant not found.</div>;
  const lang = restaurant.language;
  const isRestaurant = restaurant.accountType === "RESTAURANT";
  const access = await getAdminAccessContext(restaurant);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {isRestaurant ? t(lang, "Restaurant Settings", "रेस्टुरेन्ट सेटिङहरू") : t(lang, "Business Settings", "व्यवसाय सेटिङहरू")}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {isRestaurant ? t(lang, "Update your restaurant information", "आफ्नो रेस्टुरेन्टको जानकारी अपडेट गर्नुहोस्") : t(lang, "Update your business information", "आफ्नो व्यवसायको जानकारी अपडेट गर्नुहोस्")}
        </p>
      </div>
      <SettingsClient
        restaurant={JSON.parse(JSON.stringify(restaurant))}
        redirectTo="/admin"
        capabilities={{
          canManageBookings: canBookings(access),
          canManageOrders: canManageOrders(access),
          canUseQrTables: canUseQrTables(access),
          canUseCatalogue: canUseMenu(access),
          canTakeOrders: canTakeOrders(access),
        }}
      />
    </div>
  );
}
