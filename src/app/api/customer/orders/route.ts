import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createOrder } from "@/lib/db";
import { findSessionByTableToken, findMovedSession } from "@/lib/customer-access";
import { loadOperationalRestaurant, getEffectiveAccess, canOrder } from "@/lib/plans";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

const orderSchema = z.object({
  restaurantId: z.string().min(1),
  tableSessionId: z.string().min(1),
  // The table QR token is the customer's proof that they are at this table.
  tableToken: z.string().min(1),
  customerToken: z.string().min(1).max(200),
  clientRequestId: z.string().min(1).max(200).optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        variantId: z.string().min(1).optional().nullable(),
        quantity: z.number().int().positive().max(100),
        isSpicy: z.boolean(),
        note: z.string().max(500),
      })
    )
    .min(1, "Cart is empty")
    .max(100, "Too many items in one order"),
});

export async function POST(req: Request) {
  const requestId = newRequestId();
  // Kept outside the try block so a concurrent duplicate insert can resolve to
  // the already-created order instead of surfacing a 409 to the guest.
  let retrySessionId: string | null = null;
  let retryRequestId: string | undefined;

  try {
    // Customer endpoint — no auth required, but we validate everything server-side.
    if (!rateLimit(`order:${clientIp(req)}`, 20, 60_000)) {
      return apiError("Too many attempts. Try again in a minute.", 429, { requestId });
    }

    const parsed = await readJson(req, orderSchema);
    if (!parsed.ok) return parsed.response;

    const { restaurantId, tableSessionId, tableToken, customerToken, items, clientRequestId } = parsed.data;

    // A session id is not an authorisation token. Require the table QR token so
    // a guessed/leaked session id cannot be used to place orders on another table.
    const session = await findSessionByTableToken(tableToken, tableSessionId);
    if (!session) {
      const moved = await findMovedSession(tableToken, tableSessionId);
      if (moved) {
        return apiError(
          `You have been moved to Table ${moved.tableNumber}. Please continue ordering there.`,
          409,
          { requestId, code: "SESSION_MOVED", moved }
        );
      }
    }
    if (!session || session.status !== "ACTIVE" || session.restaurantId !== restaurantId) {
      return apiError("Invalid or expired session. Please scan the QR code again.", 400, { requestId });
    }

    const restaurant = await loadOperationalRestaurant(session.restaurantId);
    if (!restaurant || !restaurant.isActive) {
      return apiError("Restaurant is unavailable", 403, { requestId });
    }
    const access = await getEffectiveAccess(restaurant);
    if (!canOrder(access, restaurant.accountType)) {
      return apiError("Ordering is not available at this restaurant.", 403, { requestId });
    }

    retrySessionId = session.id;
    retryRequestId = clientRequestId;

    if (clientRequestId) {
      const existing = await prisma.order.findFirst({
        where: { tableSessionId, clientRequestId },
        select: { id: true, orderNumber: true },
      });
      if (existing) {
        return NextResponse.json({ ok: true, duplicate: true, id: existing.id, orderNumber: existing.orderNumber });
      }
    }

    const order = await createOrder({
      restaurantId: session.restaurantId,
      tableSessionId: session.id,
      customerToken,
      items,
      clientRequestId,
    });
    return NextResponse.json(order, { status: 201 });
  } catch (error) {
    const prismaCode = (error as { code?: string } | null)?.code;
    // Unique constraint on (tableSessionId, clientRequestId) → idempotent retry.
    if (prismaCode === "P2002" && retrySessionId && retryRequestId) {
      const existing = await prisma.order.findFirst({
        where: { tableSessionId: retrySessionId, clientRequestId: retryRequestId },
        select: { id: true, orderNumber: true },
      });
      if (existing) {
        return NextResponse.json({
          ok: true,
          duplicate: true,
          id: existing.id,
          orderNumber: existing.orderNumber,
        });
      }
    }
    return handleRouteError(error, { route: "POST /api/customer/orders", requestId });
  }
}
