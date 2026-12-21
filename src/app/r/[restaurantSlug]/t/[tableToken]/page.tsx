import { notFound } from "next/navigation";
import { getRestaurantBySlug, getTableByToken, getActiveSession, getPublicMenu, getBookableServices } from "@/lib/db";
import { loadOperationalRestaurant, getEffectiveAccess, canOrder, canBook } from "@/lib/plans";
import CustomerMenu from "./CustomerMenu";
import type { Metadata } from "next";

interface Props {
  params: Promise<{ restaurantSlug: string; tableToken: string }>;
  searchParams: Promise<{ booked?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const restaurant = await getRestaurantBySlug(restaurantSlug);
  return {
    title: restaurant ? `${restaurant.name} | Digital Menu` : "Menu Not Found",
    description: restaurant?.description ?? undefined,
  };
}

export const dynamic = "force-dynamic";

export default async function MenuPage({ params, searchParams }: Props) {
  const { restaurantSlug, tableToken } = await params;
  const { booked } = await searchParams;

  // 1. Find restaurant
  const restaurant = await getRestaurantBySlug(restaurantSlug);
  if (!restaurant) notFound();

  if (!restaurant.isActive) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-muted">
        <div className="text-5xl mb-4">🔒</div>
        <h1 className="text-2xl font-bold text-foreground mb-2">Account Inactive</h1>
        <p className="text-muted-foreground text-center max-w-sm">
          This restaurant&apos;s menu is currently unavailable. Please contact the administrator to open it.
        </p>
      </div>
    );
  }

  // 2. Find table
  const table = await getTableByToken(tableToken);
  if (!table || table.restaurantId !== restaurant.id || !table.isActive) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-muted">
        <div className="text-center max-w-sm">
          <div className="text-5xl mb-4">📵</div>
          <h1 className="text-xl font-bold text-foreground">Table Not Found</h1>
          <p className="text-muted-foreground mt-2">
            This table link is no longer active. Please scan the QR code on your table again.
          </p>
        </div>
      </div>
    );
  }

  // A scan is harmless; service starts only when the guest explicitly starts a session.
  const session = await getActiveSession(table.id, restaurant.id);

  // 4. Fetch menu and resolve whether this plan allows QR ordering. Plans with
  //    ordering switched off are menu-only (view-only for guests).
  const [categories, op] = await Promise.all([
    getPublicMenu(restaurant.id),
    loadOperationalRestaurant(restaurant.id),
  ]);
  const access = op ? await getEffectiveAccess(op) : null;
  const orderingEnabled = access ? canOrder(access, restaurant.accountType) : false;
  const bookingEnabled = access && op ? canBook(access, op.bookingsEnabled) : false;
  const bookableServices = bookingEnabled ? await getBookableServices(restaurant.id) : [];

  return (
    <CustomerMenu
      restaurant={JSON.parse(JSON.stringify(restaurant))}
      table={JSON.parse(JSON.stringify(table))}
      tableSession={session ? JSON.parse(JSON.stringify(session)) : null}
      categories={JSON.parse(JSON.stringify(categories))}
      bookableServices={JSON.parse(JSON.stringify(bookableServices))}
      bookingEnabled={bookingEnabled}
      orderingEnabled={orderingEnabled}
      bookingRequested={booked === "1"}
    />
  );
}
