import { notFound } from "next/navigation";
import { getRestaurantBySlug, getBookableServices } from "@/lib/db";
import { getEffectiveAccess, hasFeature } from "@/lib/plans";
import BookClient from "../t/[tableToken]/book/BookClient";
import { validBrandColor } from "@/lib/brand";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ restaurantSlug: string }>;
  searchParams: Promise<{ service?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const restaurant = await getRestaurantBySlug(restaurantSlug);
  return { title: `${restaurant?.name ?? "Restaurant"} | Book` };
}

export const dynamic = "force-dynamic";

export default async function PublicBookPage({ params, searchParams }: Props) {
  const { restaurantSlug } = await params;
  const { service: serviceParam } = await searchParams;

  const restaurant = await getRestaurantBySlug(restaurantSlug);
  if (!restaurant) notFound();

  const access = await getEffectiveAccess(restaurant);
  const planHasBookings = hasFeature(access, "bookings");
  const services = planHasBookings ? await getBookableServices(restaurant.id) : [];
  const enabled = restaurant.bookingsEnabled && planHasBookings;
  // When every service is information-only, show the catalogue in view-only mode.
  const readOnly = enabled && services.length > 0 && services.every((s) => !s.isBookable);
  const initialServiceId = serviceParam && services.some((s) => s.id === serviceParam) ? serviceParam : null;

  return (
    <div data-brand={validBrandColor(restaurant.brandColor)}>
      <BookClient
        restaurant={JSON.parse(JSON.stringify({ id: restaurant.id, name: restaurant.name, slug: restaurant.slug, currency: restaurant.currency, language: restaurant.language, brandColor: restaurant.brandColor }))}
        services={JSON.parse(JSON.stringify(services))}
        enabled={enabled}
        readOnly={readOnly}
        publicMode
        initialServiceId={initialServiceId}
      />
    </div>
  );
}
