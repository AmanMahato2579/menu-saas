import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

/**
 * Tables with their current active session, used by the transfer dialog to show
 * which tables are free, occupied, or available to swap/merge.
 */
export async function GET() {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/tables/occupancy");
  if (featureDenied) return featureDenied;

  const tables = await prisma.table.findMany({
    where: { restaurantId },
    orderBy: { tableNumber: "asc" },
    select: {
      id: true,
      tableNumber: true,
      isActive: true,
      tableSessions: {
        where: { status: "ACTIVE" },
        orderBy: { startedAt: "desc" },
        take: 1,
        select: {
          id: true,
          customerName: true,
          startedAt: true,
          _count: { select: { orders: true } },
        },
      },
    },
  });

  return NextResponse.json(
    tables.map((table) => ({
      id: table.id,
      tableNumber: table.tableNumber,
      isActive: table.isActive,
      session: table.tableSessions[0] ?? null,
    }))
  );
}
