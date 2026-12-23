import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";
import BulkPasteServicesClient from "../BulkPasteServicesClient";

export const metadata = { title: "Bulk Paste Services – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function BulkPasteServicesPage() {
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings/services");
  return (
    <BulkPasteServicesClient
      backHref="/admin/bookings/services"
      successHref="/admin/bookings/services"
    />
  );
}
