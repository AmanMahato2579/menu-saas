import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import TablesClient from "./TablesClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Tables – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function TablesPage() {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  await requireAdminPageAccess(restaurantId, "/admin/tables");

  const [restaurant, tables] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: restaurantId },
    }),
    prisma.table.findMany({
      where: { restaurantId },
      orderBy: { tableNumber: "asc" },
      include: {
        _count: {
          select: {
            tableSessions: { where: { status: "ACTIVE" } },
          },
        },
        tableSessions: { where: { status: "ACTIVE" }, select: { id: true, customerName: true, applyTax: true, applyServiceCharge: true } },
      },
    }),
  ]);

  const lang = restaurant?.language ?? "EN";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Tables", "टेबलहरू")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(lang, "Manage tables and print QR codes for your restaurant", "टेबलहरू व्यवस्थापन गर्नुहोस् र आफ्नो रेस्टुरेन्टको लागि QR कोडहरू प्रिन्ट गर्नुहोस्")}
        </p>
      </div>
      <TablesClient
        tables={JSON.parse(JSON.stringify(tables))}
        restaurantSlug={restaurant?.slug ?? ""}
        restaurantName={restaurant?.name ?? ""}
        language={lang}
      />
    </div>
  );
}
