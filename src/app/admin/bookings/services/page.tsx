import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookableServices } from "@/lib/db";
import BookingServicesClient from "@/app/admin/bookings/services/BookingServicesClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Bookable Services – Qveyra Admin" };
export const dynamic = "force-dynamic";

export default async function BookingServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const { new: newParam } = await searchParams;
  const user = await requireRestaurantAdmin();
  await requireAdminPageAccess(user.restaurantId!, "/admin/bookings/services");
  const [restaurant, services] = await Promise.all([
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { language: true, bookingsEnabled: true, currency: true, slug: true },
    }),
    getAdminBookableServices(user.restaurantId!),
  ]);
  const lang = restaurant?.language ?? "EN";

  if (!restaurant?.bookingsEnabled) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookable Services", "बुक हुने सेवाहरू")}</h1>
        <p className="text-sm text-muted-foreground">{t(lang, "Booking feature is off. Ask your super-admin to enable it.", "बुकिङ सुविधा बन्द छ। सुपर-एडमिनसँग कुरा गर्नुहोस्।")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t(lang, "Bookable Services", "बुक हुने सेवाहरू")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(lang, "Rooms, pools, sessions, and activities shown in your catalogue and booking page.", "तपाईंको क्याटलग र बुकिङ पृष्ठमा देखिने कोठा, पोखरी, सेसन र गतिविधिहरू।")}
        </p>
      </div>
      <BookingServicesClient
        initialServices={JSON.parse(JSON.stringify(services))}
        language={lang}
        currency={restaurant?.currency ?? "Rs."}
        slug={restaurant?.slug ?? ""}
        initialShowAdd={newParam === "1"}
        catalogueHref="/admin/menu"
      />
    </div>
  );
}
