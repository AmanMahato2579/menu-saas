import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { findSessionByTableToken, findMovedSession } from "@/lib/customer-access";
import { apiError, handleRouteError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

/**
 * Customer order feed for one table session.
 *
 * Requires the table's QR token in addition to the session id so a leaked or
 * guessed session id cannot be used to read another table's orders (IDOR).
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const requestId = newRequestId();
  try {
    if (!rateLimit(`session-orders:${clientIp(req)}`, 120, 60_000)) {
      return apiError("Too many requests. Try again in a minute.", 429, { requestId });
    }

    const { sessionId } = await params;
    const tableToken = new URL(req.url).searchParams.get("token");
    const session = await findSessionByTableToken(tableToken, sessionId);
    if (!session) {
      const moved = await findMovedSession(tableToken, sessionId);
      if (moved) {
        return apiError(
          `This session has moved to Table ${moved.tableNumber}.`,
          409,
          { requestId, code: "SESSION_MOVED", moved }
        );
      }
      return apiError("Session not found", 404, { requestId });
    }
    if (session.status !== "ACTIVE") {
      return apiError("This table session has ended.", 410, { requestId });
    }

    const orders = await prisma.order.findMany({
      where: { tableSessionId: session.id, restaurantId: session.restaurantId },
      include: { orderItems: true },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(JSON.parse(JSON.stringify(orders)));
  } catch (error) {
    return handleRouteError(error, {
      route: "GET /api/customer/sessions/[sessionId]/orders",
      requestId,
    });
  }
}
