import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import MenuPageClient from "./MenuPageClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Catalogue – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function MenuPage() {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  await requireAdminPageAccess(restaurantId, "/admin/menu");

  const [categories, restaurant] = await Promise.all([
    prisma.category.findMany({
      where: { restaurantId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        menuItems: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          include: { variants: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
        },
      },
    }),
    prisma.restaurant.findUnique({ where: { id: restaurantId }, select: { language: true, accountType: true } }),
  ]);
  const lang = restaurant?.language ?? "EN";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t(lang, "Catalogue / Menu", "क्याटलग / मेनु")}</h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t(lang, "Organise categories and items customers can browse or book.", "ग्राहकले हेर्न वा बुक गर्न सक्ने वर्ग र वस्तुहरू व्यवस्थापन गर्नुहोस्।")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/menu/import">
            <Button variant="outline">{t(lang, "Paste Catalogue", "क्याटलग टाँस्नुहोस्")}</Button>
          </Link>
          <Link href="/admin/menu/categories">
            <Button variant="outline">{t(lang, "Manage Categories", "वर्गहरू व्यवस्थापन गर्नुहोस्")}</Button>
          </Link>
          <Link href="/admin/menu/items/new">
            <Button>{t(lang, "+ Add Item", "+ वस्तु थप्नुहोस्")}</Button>
          </Link>
        </div>
      </div>
      <MenuPageClient categories={JSON.parse(JSON.stringify(categories))} accountType={restaurant?.accountType ?? "RESTAURANT"} />
    </div>
  );
}
