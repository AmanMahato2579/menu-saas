import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
export { actionLabel } from "@/lib/activity-labels";

export interface ActivityInput {
  restaurantId?: string | null;
  restaurantName?: string | null;
  detail?: string | null;
}

/** Record an important Super Admin action in the lightweight audit trail. */
export async function logActivity(action: string, input?: ActivityInput) {
  try {
    const session = await auth();
    const actorEmail = (session?.user as { email?: string } | undefined)?.email ?? null;
    await prisma.adminActivity.create({
      data: {
        action,
        restaurantId: input?.restaurantId ?? null,
        restaurantName: input?.restaurantName ?? null,
        detail: input?.detail ?? null,
        actorEmail,
      },
    });
  } catch (error) {
    // Audit trail must never break the primary action.
    console.error("[activity-log] failed to record:", error);
  }
}

export async function listActivity({ limit = 60 }: { limit?: number } = {}) {
  return prisma.adminActivity.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}