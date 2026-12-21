import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  durationMinutes: z.coerce.number().int().min(30).max(525600),
  price: z.coerce.number().min(0),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/[id]/plans");
  if (featureDenied) return featureDenied;
  const { id } = await params;

  const service = await prisma.bookableService.findFirst({
    where: { id, restaurantId },
    select: { id: true },
  });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });

  const plans = await prisma.bookableServicePlan.findMany({
    where: { serviceId: id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
  });
  return NextResponse.json(plans);
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/[id]/plans");
  if (featureDenied) return featureDenied;
  const { id } = await params;

  const service = await prisma.bookableService.findFirst({
    where: { id, restaurantId },
    select: { id: true, type: true },
  });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });
  if (service.type === "ROOM") {
    return NextResponse.json({ error: "Room services cannot have membership plans" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  try {
    const plan = await prisma.bookableServicePlan.create({
      data: {
        serviceId: id,
        name: parsed.data.name,
        durationMinutes: parsed.data.durationMinutes,
        price: parsed.data.price,
        sortOrder: parsed.data.sortOrder ?? 0,
        isActive: parsed.data.isActive ?? true,
      },
    });
    return NextResponse.json(plan, { status: 201 });
  } catch {
    return NextResponse.json({ error: "A plan with that name already exists for this service" }, { status: 409 });
  }
}
