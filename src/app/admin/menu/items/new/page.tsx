import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import MenuItemForm from "@/components/admin/MenuItemForm";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

interface Props {
  searchParams: Promise<{ categoryId?: string }>;
}

export const metadata = { title: "Add Catalogue Item – Qveyra Admin" };

export default async function NewMenuItemPage({ searchParams }: Props) {
  const params = await searchParams;
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/menu/items/new");
  const categories = await prisma.category.findMany({
    where: { restaurantId: user.restaurantId!, isActive: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: user.restaurantId! },
    select: { accountType: true },
  });

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Add Catalogue Item</h1>
        <p className="text-muted-foreground text-sm mt-1">Create a new product, package, experience, or listing</p>
      </div>
      <MenuItemForm
        categories={JSON.parse(JSON.stringify(categories))}
        defaultCategoryId={params.categoryId}
        accountType={restaurant?.accountType}
      />
    </div>
  );
}
