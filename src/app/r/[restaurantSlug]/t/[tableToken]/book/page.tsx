import { notFound } from "next/navigation";
import { getRestaurantBySlug, getTableByToken, getActiveSession, getBookableServices } from "@/lib/db";
import { getEffectiveAccess, hasFeature } from "@/lib/plans";
import BookClient from "./BookClient";
import { validBrandColor } from "@/lib/brand";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ restaurantSlug: string; tableToken: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const restaurant = await getRestaurantBySlug(restaurantSlug);
  return { title: `${restaurant?.name ?? "Menu"} | Book` };
}

export const dynamic = "force-dynamic";

export default async function BookPage({ params }: Props) {
  const { restaurantSlug, tableToken } = await params;

  const restaurant = await getRestaurantBySlug(restaurantSlug);
  if (!restaurant) notFound();

  const table = await getTableByToken(tableToken);
  if (!table || table.restaurantId !== restaurant.id || !table.isActive) notFound();

  const session = await getActiveSession(table.id, restaurant.id);
  const access = await getEffectiveAccess(restaurant);
  const planHasBookings = hasFeature(access, "bookings");
  const enabled = restaurant.bookingsEnabled && planHasBookings;
  const services = enabled ? await getBookableServices(restaurant.id) : [];
  // Info-only catalogues (for example a resort's rooms) are still shown so
  // guests can browse, but nothing can be booked online.
  const readOnly = enabled && services.length > 0 && services.every((s) => !s.isBookable);

  return (
    <div data-brand={validBrandColor(restaurant.brandColor)}>
      <BookClient
        restaurant={JSON.parse(JSON.stringify({ id: restaurant.id, name: restaurant.name, slug: restaurant.slug, currency: restaurant.currency, language: restaurant.language, brandColor: restaurant.brandColor }))}
        tableToken={tableToken}
        sessionId={session?.id ?? null}
        services={JSON.parse(JSON.stringify(services))}
        enabled={enabled}
        readOnly={readOnly}
      />
    </div>
  );
}