import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const reorderSchema = z.object({
  order: z.array(z.string().min(1)).max(500),
});

export async function PATCH(req: Request) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/reorder");
  if (featureDenied) return featureDenied;

  const parsed = reorderSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  // Only touch services owned by this restaurant (tenant isolation).
  const owned = await prisma.bookableService.findMany({
    where: { restaurantId },
    select: { id: true },
  });
  const validIds = new Set(owned.map((s) => s.id));
  const order = parsed.data.order.filter((id) => validIds.has(id));

  await prisma.$transaction(
    order.map((id, index) =>
      prisma.bookableService.update({ where: { id }, data: { sortOrder: index } })
    )
  );

  return NextResponse.json({ success: true });
}
