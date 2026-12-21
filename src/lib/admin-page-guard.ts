import { prisma } from "@/lib/prisma";
import { getAdminAccessContext } from "@/lib/admin-access";
import { enforceAdminRoute } from "@/lib/admin-route-guard";

export async function requireAdminPageAccess(restaurantId: string, pathname: string) {
  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { plan: true, featureOverrides: true, limitOverrides: true, starNumber: true, bookingsEnabled: true, accountType: true },
  });
  if (!restaurant) return null;
  const ctx = await getAdminAccessContext(restaurant);
  enforceAdminRoute(pathname, ctx);
  return ctx;
}
