import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { closeSessionWithPayment } from "@/lib/db";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/sessions/[sessionId]/close");
  if (featureDenied) return featureDenied;

  const { sessionId } = await params;

  const result = await closeSessionWithPayment(sessionId, restaurantId);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 404 });

  return NextResponse.json({ success: true });
}
