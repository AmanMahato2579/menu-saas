import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import MenuItemForm from "@/components/admin/MenuItemForm";

interface Props {
  params: Promise<{ itemId: string }>;
}

export const metadata = { title: "Edit Catalogue Item – Qveyra Admin" };

export default async function EditMenuItemPage({ params }: Props) {
  const { itemId } = await params;
  const user = await requireRestaurantAdmin();

  const [item, categories, restaurant] = await Promise.all([
    prisma.menuItem.findFirst({
      where: { id: itemId, restaurantId: user.restaurantId! },
      include: { variants: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
    }),
    prisma.category.findMany({
      where: { restaurantId: user.restaurantId!, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { accountType: true },
    }),
  ]);

  if (!item) notFound();

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Edit Catalogue Item</h1>
        <p className="text-muted-foreground text-sm mt-1">Update &quot;{item.name}&quot;</p>
      </div>
      <MenuItemForm
        categories={JSON.parse(JSON.stringify(categories))}
        defaultCategoryId={item.categoryId}
        item={JSON.parse(JSON.stringify(item))}
        accountType={restaurant?.accountType}
      />
    </div>
  );
}
