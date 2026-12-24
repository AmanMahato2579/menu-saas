import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import CategoriesClient from "./CategoriesClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Categories – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function CategoriesPage() {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/menu/categories");
  const categories = await prisma.category.findMany({
    where: { restaurantId: user.restaurantId! },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { menuItems: true } } },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Categories</h1>
        <p className="text-muted-foreground text-sm mt-1">Organize your catalogue into sections</p>
      </div>
      <CategoriesClient
        categories={JSON.parse(JSON.stringify(categories))}

      />
    </div>
  );
}
