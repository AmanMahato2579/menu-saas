import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";
import BulkPasteServicesClient from "@/app/admin/bookings/services/BulkPasteServicesClient";

export const metadata = { title: "Bulk Paste Services – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingServicesImportPage() {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings/services");
  return (
    <BulkPasteServicesClient
      backHref="/bookings-admin/services"
      successHref="/bookings-admin/services"
    />
  );
}
