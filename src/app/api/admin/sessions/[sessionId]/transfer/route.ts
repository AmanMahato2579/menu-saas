import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { createNotification } from "@/lib/notifications";
import { moveSession, swapSessions, mergeSessions, TableTransferError } from "@/lib/table-transfers";
import { newRequestId } from "@/lib/logger";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

async function getActor(): Promise<{ restaurantId: string; userId: string | null } | null> {
  const session = await auth();
  const user = session?.user as { id?: string; restaurantId?: string | null } | undefined;
  if (!user?.restaurantId) return null;
  return { restaurantId: user.restaurantId, userId: user.id ?? null };
}

const bodySchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("move"),
    toTableId: z.string().min(1),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("swap"),
    toSessionId: z.string().min(1),
    reason: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("merge"),
    toSessionId: z.string().min(1),
    reason: z.string().max(300).optional(),
  }),
]);

function transferMessage(action: "move" | "swap" | "merge", from: number, to: number, reason?: string) {
  const suffix = reason ? ` Reason: ${reason}` : "";
  if (action === "swap") return `Tables ${from} and ${to} were swapped.${suffix}`;
  if (action === "merge") return `Table ${from}'s bill was merged into Table ${to}.${suffix}`;
  return `Table ${from} moved to Table ${to}.${suffix}`;
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const requestId = newRequestId();
  try {
    const actor = await getActor();
    if (!actor) return apiError("Unauthorized", 401, { requestId });
    const featureDenied = await enforceAdminApiFeature(actor.restaurantId, "/api/admin/sessions/[sessionId]/transfer");
    if (featureDenied) return featureDenied;

    const { sessionId } = await params;
    const parsed = await readJson(req, bodySchema);
    if (!parsed.ok) return parsed.response;

    const base = {
      restaurantId: actor.restaurantId,
      sessionId,
      movedByUserId: actor.userId,
      reason: parsed.data.reason,
    };

    let result: Awaited<ReturnType<typeof moveSession>> | Awaited<ReturnType<typeof swapSessions>> | Awaited<ReturnType<typeof mergeSessions>>;
    if (parsed.data.action === "move") {
      result = await moveSession({ ...base, toTableId: parsed.data.toTableId });
    } else if (parsed.data.action === "swap") {
      result = await swapSessions({ ...base, withSessionId: parsed.data.toSessionId });
    } else {
      result = await mergeSessions({ ...base, intoSessionId: parsed.data.toSessionId });
    }

    const targetTableNumber = result.targetTableNumber;
    const fromTableNumber = result.fromTableNumber;

    await createNotification({
      restaurantId: actor.restaurantId,
      type: "TABLE_TRANSFER",
      title:
        result.action === "MERGE"
          ? `Bill merged into Table ${targetTableNumber}`
          : result.action === "SWAP"
            ? `Tables ${fromTableNumber} ↔ ${targetTableNumber} swapped`
            : `Table ${fromTableNumber} moved to Table ${targetTableNumber}`,
      message: transferMessage(parsed.data.action, fromTableNumber, targetTableNumber, parsed.data.reason),
      link: `/admin/service/${result.targetTableId}`,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof TableTransferError) {
      return apiError(error.message, error.status, { requestId, code: error.code });
    }
    return handleRouteError(error, { route: "POST /api/admin/sessions/[sessionId]/transfer", requestId });
  }
}
