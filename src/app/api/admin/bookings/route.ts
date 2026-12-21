import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getAdminBookings, getAwaitingPaymentBookings } from "@/lib/db";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

export async function GET(req: Request) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/bookings");
  if (featureDenied) return featureDenied;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  if (status === "awaiting-payment") {
    const bookings = await getAwaitingPaymentBookings(restaurantId);
    return NextResponse.json(bookings);
  }
  const date = searchParams.get("date");
  const bookings = await getAdminBookings(restaurantId, date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined);
  return NextResponse.json(bookings);
}