import { redirect } from "next/navigation";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { canBookings, canUseMenu, getAdminAccessContext } from "@/lib/admin-access";
import { prisma } from "@/lib/prisma";
import CatalogueImportClient from "./CatalogueImportClient";

export const metadata = { title: "Import Catalogue – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function CatalogueImportPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  const { mode } = await searchParams;

  const [categories, services, restaurant] = await Promise.all([
    prisma.category.findMany({
      where: { restaurantId },
      select: { name: true },
    }),
    prisma.bookableService.findMany({
      where: { restaurantId },
      select: { name: true },
    }),
    prisma.restaurant.findUnique({
      where: { id: restaurantId },
      select: { plan: true, featureOverrides: true, limitOverrides: true, starNumber: true, bookingsEnabled: true, accountType: true },
    }),
  ]);
  const accessCtx = restaurant ? await getAdminAccessContext(restaurant) : null;
  const menuEnabled = accessCtx ? canUseMenu(accessCtx) : false;
  const bookingsEnabled = accessCtx ? canBookings(accessCtx) : false;
  if (!menuEnabled && !bookingsEnabled) {
    redirect(`/admin/feature-unavailable?from=${encodeURIComponent("/admin/menu/import")}`);
  }

  return (
    <CatalogueImportClient
      existingCategoryNames={categories.map((category) => category.name)}
      existingServiceNames={services.map((service) => service.name)}
      menuEnabled={menuEnabled}
      bookingsEnabled={bookingsEnabled}
      initialMode={mode === "bookings" || !menuEnabled ? "bookings" : "menu"}
    />
  );
}
