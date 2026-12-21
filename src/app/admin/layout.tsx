import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import AdminShell from "@/components/admin/AdminShell";
import AuthStateWatcher from "@/components/admin/AuthStateWatcher";
import { redirect } from "next/navigation";
import { getEffectiveAccess, isBookingOnlyMode } from "@/lib/plans";
import { getAdminAccessContext } from "@/lib/admin-access";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth();

  let unreadCount = 0;
  let language = "EN";
  let brandColor = "orange";
  let accessContext: Awaited<ReturnType<typeof getAdminAccessContext>> | undefined;
  if (user.restaurantId) {
    const [notifCount, restaurant] = await Promise.all([
      prisma.notification.count({
        where: { restaurantId: user.restaurantId, read: false },
      }),
      prisma.restaurant.findUnique({
        where: { id: user.restaurantId },
        select: {
          language: true,
          bookingsEnabled: true,
          brandColor: true,
          plan: true,
          featureOverrides: true,
          limitOverrides: true,
          starNumber: true,
          accountType: true,
        },
      }),
    ]);
    unreadCount = notifCount;
    language = restaurant?.language ?? "EN";
    brandColor = restaurant?.brandColor ?? "orange";

    if (restaurant) {
      const access = await getEffectiveAccess(restaurant);
      accessContext = await getAdminAccessContext(restaurant);
      if (isBookingOnlyMode(access, restaurant.bookingsEnabled ?? false)) {
        redirect("/bookings-admin");
      }
    }
  }

  return (
    <>
      <AuthStateWatcher />
      <AdminShell
        user={user}
        initialUnreadCount={unreadCount}
        language={language}
        brandColor={brandColor}
        accessContext={accessContext}
      >
        {children}
      </AdminShell>
    </>
  );
}
