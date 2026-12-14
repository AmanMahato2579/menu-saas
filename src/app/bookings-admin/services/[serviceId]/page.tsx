import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import ServiceDetailClient from "@/app/admin/bookings/services/[serviceId]/ServiceDetailClient";

export const metadata = { title: "Service Details – Bookings Admin" };
export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ serviceId: string }>;
  searchParams: Promise<{ edit?: string }>;
}

export default async function BookingOnlyServiceDetailPage({ params, searchParams }: Props) {
  const { serviceId } = await params;
  const { edit } = await searchParams;
  const user = await requireRestaurantAdmin();

  const [service, restaurant] = await Promise.all([
    prisma.bookableService.findFirst({
      where: { id: serviceId, restaurantId: user.restaurantId! },
      include: {
        plans: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
        _count: { select: { bookings: true } },
      },
    }),
    prisma.restaurant.findUnique({
      where: { id: user.restaurantId! },
      select: { name: true, slug: true, currency: true, language: true, bookingsEnabled: true },
    }),
  ]);

  if (!service || !restaurant) notFound();

  const recentBookings = await prisma.booking.findMany({
    where: { serviceId: service.id, restaurantId: user.restaurantId! },
    orderBy: [{ bookingDate: "desc" }, { startMinutes: "asc" }],
    take: 10,
    select: {
      id: true,
      contactName: true,
      contactPhone: true,
      bookingDate: true,
      startMinutes: true,
      durationMinutes: true,
      guests: true,
      status: true,
      planName: true,
      amount: true,
    },
  });

  return (
    <ServiceDetailClient
      service={JSON.parse(JSON.stringify(service))}
      recentBookings={JSON.parse(JSON.stringify(recentBookings))}
      restaurant={restaurant}
      language={restaurant.language ?? "EN"}
      initialEdit={edit === "1"}
      basePath="/bookings-admin"
    />
  );
}
