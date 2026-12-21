import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { startTableSession } from "@/lib/db";
import { loadOperationalRestaurant, getEffectiveAccess, canOrder } from "@/lib/plans";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

const bodySchema = z.object({ customerName: z.string().trim().max(80).optional() });

export async function POST(req: Request, { params }: { params: Promise<{ tableToken: string }> }) {
  const requestId = newRequestId();
  try {
    if (!rateLimit(`session-start:${clientIp(req)}`, 20, 60_000)) {
      return apiError("Too many attempts. Try again in a minute.", 429, { requestId });
    }

    const { tableToken } = await params;
    const parsed = await readJson(req, bodySchema);
    if (!parsed.ok) return parsed.response;

    const table = await prisma.table.findFirst({
      where: { qrToken: tableToken, isActive: true, restaurant: { isActive: true } },
    });
    if (!table) return apiError("Table is unavailable", 404, { requestId });

    const restaurant = await loadOperationalRestaurant(table.restaurantId);
    if (!restaurant || !restaurant.isActive) {
      return apiError("Restaurant is unavailable", 403, { requestId });
    }
    const access = await getEffectiveAccess(restaurant);
    if (!canOrder(access, restaurant.accountType)) {
      return apiError("Ordering is not available at this restaurant.", 403, { requestId });
    }

    const session = await startTableSession(table.id, table.restaurantId, parsed.data.customerName);
    return NextResponse.json(session, { status: 201 });
  } catch (error) {
    return handleRouteError(error, { route: "POST /api/customer/tables/[tableToken]/session", requestId });
  }
}