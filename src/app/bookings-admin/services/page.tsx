import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { t } from "@/lib/i18n";
import { getAdminBookableServices } from "@/lib/db";
import BookingServicesClient from "@/app/admin/bookings/services/BookingServicesClient";
import { requireAdminPageAccess } from "@/lib/admin-page-guard";

export const metadata = { title: "Services – Bookings Admin" };
export const dynamic = "force-dynamic";

export default async function BookingOnlyServicesPage({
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
      select: { language: true, currency: true, slug: true },
    }),
    getAdminBookableServices(user.restaurantId!),
  ]);
  const language = restaurant?.language ?? "EN";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t(language, "Services Catalogue", "सेवा क्याटलग")}</h1>
        <p className="text-muted-foreground text-sm mt-1">
          {t(
            language,
            "Organise the services guests can browse and book — visible immediately on your public booking page.",
            "ग्राहकले हेर्न र बुक गर्न सक्ने सेवाहरू व्यवस्थापन गर्नुहोस् — सार्वजनिक बुकिङ पृष्ठमा तुरुन्त देखिन्छ।"
          )}
        </p>
      </div>
      <BookingServicesClient
        initialServices={JSON.parse(JSON.stringify(services))}
        language={language}
        currency={restaurant?.currency ?? "Rs."}
        basePath="/bookings-admin"
        slug={restaurant?.slug ?? ""}
        initialShowAdd={newParam === "1"}
      />
    </div>
  );
}
