import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";
import { prisma } from "@/lib/prisma";
import CatalogueImportClient from "./CatalogueImportClient";

export const metadata = { title: "Import Catalogue – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function CatalogueImportPage() {
  const user = await requireRestaurantAdmin();
  const restaurantId = user.restaurantId!;
  await requireAdminPageAccess(restaurantId, "/admin/menu/import");
  const categories = await prisma.category.findMany({
    where: { restaurantId },
    select: { name: true },
  });

  return <CatalogueImportClient existingCategoryNames={categories.map((category) => category.name)} />;
}
