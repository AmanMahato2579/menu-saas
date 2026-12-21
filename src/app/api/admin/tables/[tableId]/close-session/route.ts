import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { closeTableSessionsWithPayment } from "@/lib/db";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ tableId: string }> }
) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/tables/[tableId]/close-session");
  if (featureDenied) return featureDenied;

  const { tableId } = await params;

  const result = await closeTableSessionsWithPayment(tableId, restaurantId);
  return NextResponse.json({ success: true, ...result });
}
