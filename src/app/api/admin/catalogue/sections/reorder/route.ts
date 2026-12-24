import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const reorderSchema = z.object({
  order: z.array(z.enum(["BOOKABLE_SERVICES", "CATALOGUE"])).length(2),
});

export async function PATCH(req: Request) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/catalogue/sections/reorder");
  if (featureDenied) return featureDenied;

  const parsed = reorderSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  if (new Set(parsed.data.order).size !== 2) {
    return NextResponse.json({ error: "Both catalogue sections must be included once" }, { status: 400 });
  }

  await prisma.restaurant.update({
    where: { id: restaurantId },
    data: { catalogueSectionOrder: parsed.data.order.join(",") },
  });

  return NextResponse.json({ success: true });
}
