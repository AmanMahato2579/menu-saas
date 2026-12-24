import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { getAdminBookableServices } from "@/lib/db";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";
import { bookingServiceSchema as serviceSchema } from "@/lib/booking-service-schema";

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

export async function GET() {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services");
  if (featureDenied) return featureDenied;
  const services = await getAdminBookableServices(restaurantId);
  return NextResponse.json(services);
}

export async function POST(req: Request) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services");
  if (featureDenied) return featureDenied;

  const restaurant = await prisma.restaurant.findUnique({
    where: { id: restaurantId },
    select: { bookingsEnabled: true },
  });
  if (!restaurant?.bookingsEnabled) {
    return NextResponse.json({ error: "Booking feature is disabled" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = serviceSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { imageUrl, ...rest } = parsed.data;
  const service = await prisma.bookableService.create({
    data: {
      ...rest,
      restaurantId,
      imageUrl: imageUrl ? String(imageUrl) : null,
      sortOrder: parsed.data.sortOrder,
    },
  });
  return NextResponse.json(service, { status: 201 });
}