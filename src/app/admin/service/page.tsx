import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import ServiceTables from "./ServiceTables";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Take Order – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function ServicePage() {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/service");
  const [restaurant, tables] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
    }),
    prisma.table.findMany({
      where: { restaurantId: user.restaurantId! },
      orderBy: { tableNumber: "asc" },
      include: {
        tableSessions: {
          where: { status: "ACTIVE" },
          orderBy: { startedAt: "desc" },
          take: 1,
          include: {
            orders: { include: { orderItems: { select: { status: true } } } },
          },
        },
      },
    }),
  ]);

  const lang = restaurant?.language ?? "EN";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {t(lang, "Take Order", "अर्डर लिनुहोस्")}
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(lang, "Select a table, add items and send the order for preparation.", "टेबल छान्नुहोस्, वस्तुहरू थप्नुहोस् र अर्डर तयारीका लागि पठाउनुहोस्।")}
        </p>
      </div>
      <ServiceTables
        tables={JSON.parse(JSON.stringify(tables))}
        language={lang}
      />
    </div>
  );
}
