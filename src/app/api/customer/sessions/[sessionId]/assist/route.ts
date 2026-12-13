import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { findSessionByTableToken, findMovedSession } from "@/lib/customer-access";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { createNotification } from "@/lib/notifications";
import { assistanceMessage, assistanceTitle } from "@/lib/i18n";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { newRequestId } from "@/lib/logger";

const bodySchema = z.object({ token: z.string().min(1) });

/**
 * "Call the waiter" — requires the table's QR token so an attacker cannot spam
 * the notification feed of arbitrary sessions by guessing session ids.
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const requestId = newRequestId();
  try {
    const { sessionId } = await params;
    if (!rateLimit(`assist:${sessionId}:${clientIp(req)}`, 5, 60_000)) {
      return apiError("Please wait a moment before calling again.", 429, { requestId });
    }

    const parsed = await readJson(req, bodySchema);
    if (!parsed.ok) return parsed.response;

    const session = await findSessionByTableToken(parsed.data.token, sessionId);
    if (!session) {
      const moved = await findMovedSession(parsed.data.token, sessionId);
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

    const table = await prisma.table.findUnique({
      where: { id: session.tableId },
      select: { tableNumber: true },
    });
    const lang =
      (
        await prisma.restaurant.findUnique({
          where: { id: session.restaurantId },
          select: { language: true },
        })
      )?.language ?? "EN";

    await createNotification({
      restaurantId: session.restaurantId,
      type: "ASSISTANCE_REQUEST",
      title: assistanceTitle(lang),
      message: assistanceMessage(lang, session.customerName, table?.tableNumber),
      link: "/admin/notifications",
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    return handleRouteError(error, {
      route: "POST /api/customer/sessions/[sessionId]/assist",
      requestId,
    });
  }
}
