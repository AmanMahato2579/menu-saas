import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const reorderSchema = z.object({
  order: z.array(z.string().min(1)).max(200),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/[id]/plans/reorder");
  if (featureDenied) return featureDenied;

  const { id } = await params;
  const service = await prisma.bookableService.findFirst({ where: { id, restaurantId } });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });

  const parsed = reorderSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const owned = await prisma.bookableServicePlan.findMany({
    where: { serviceId: id },
    select: { id: true },
  });
  const validIds = new Set(owned.map((p) => p.id));
  const order = parsed.data.order
    .filter((pid) => validIds.has(pid))
    .filter((pid, index, arr) => arr.indexOf(pid) === index);

  await prisma.$transaction(
    order.map((pid, index) =>
      prisma.bookableServicePlan.update({ where: { id: pid }, data: { sortOrder: index } })
    )
  );

  return NextResponse.json({ success: true });
}
