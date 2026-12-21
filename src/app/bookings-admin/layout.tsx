import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import AdminShell from "@/components/admin/AdminShell";
import AuthStateWatcher from "@/components/admin/AuthStateWatcher";
import { redirect } from "next/navigation";
import { getEffectiveAccess, isBookingOnlyMode } from "@/lib/plans";
import { getAdminAccessContext } from "@/lib/admin-access";

/**
 * Dedicated workspace for booking-only accounts (plans that grant bookings
 * without the dine-in/menu features). The regular /admin layout redirects these
 * accounts here, and this layout redirects everybody else back to /admin.
 */
export default async function BookingsAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRestaurantAdmin();

  const [unreadCount, restaurant] = await Promise.all([
    prisma.notification.count({
      where: { restaurantId: user.restaurantId!, read: false },
    }),
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: {
        language: true,
        brandColor: true,
        bookingsEnabled: true,
        plan: true,
        featureOverrides: true,
        limitOverrides: true,
        starNumber: true,
        accountType: true,
      },
    }),
  ]);

  if (!restaurant) redirect("/inactive");

  const access = await getEffectiveAccess(restaurant);
  if (!isBookingOnlyMode(access, restaurant.bookingsEnabled)) {
    redirect("/admin");
  }

  const language = restaurant.language ?? "EN";
  const accessContext = await getAdminAccessContext(restaurant);

  return (
    <>
      <AuthStateWatcher />
      <AdminShell
        user={user}
        initialUnreadCount={unreadCount}
        language={language}
        brandColor={restaurant.brandColor}
        bookingOnly
        basePath="/bookings-admin"
        accessContext={accessContext}
      >
        {children}
      </AdminShell>
    </>
  );
}
