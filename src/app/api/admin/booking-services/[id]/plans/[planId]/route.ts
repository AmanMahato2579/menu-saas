import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const updateSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  durationMinutes: z.coerce.number().int().min(30).max(525600).optional(),
  price: z.coerce.number().min(0).optional(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string; planId: string }> }
) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/[id]/plans/[planId]");
  if (featureDenied) return featureDenied;
  const { id, planId } = await params;

  const service = await prisma.bookableService.findFirst({
    where: { id, restaurantId },
    select: { id: true },
  });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });

  const existing = await prisma.bookableServicePlan.findFirst({
    where: { id: planId, serviceId: id },
    select: { id: true, _count: { select: { bookings: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Plan not found" }, { status: 404 });

  const parsed = updateSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  // Keep historical bookings valid: once a plan has been booked, only its
  // visibility can change (prices/durations stay frozen for past bookings).
  if (existing._count.bookings > 0) {
    const allowed = parsed.data.isActive !== undefined && Object.keys(parsed.data).every((k) => k === "isActive");
    if (!allowed) {
      return NextResponse.json(
        { error: "This plan has bookings. Only its active/hidden state can change." },
        { status: 400 }
      );
    }
  }

  try {
    const updated = await prisma.bookableServicePlan.update({
      where: { id: planId },
      data: parsed.data,
    });
    return NextResponse.json(updated);
  } catch {
    return NextResponse.json({ error: "A plan with that name already exists for this service" }, { status: 409 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; planId: string }> }
) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/[id]/plans/[planId]");
  if (featureDenied) return featureDenied;
  const { id, planId } = await params;

  const service = await prisma.bookableService.findFirst({
    where: { id, restaurantId },
    select: { id: true },
  });
  if (!service) return NextResponse.json({ error: "Service not found" }, { status: 404 });

  const existing = await prisma.bookableServicePlan.findFirst({
    where: { id: planId, serviceId: id },
    select: { id: true, _count: { select: { bookings: true } } },
  });
  if (!existing) return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  if (existing._count.bookings > 0) {
    return NextResponse.json(
      { error: "This plan has booking history. Hide it instead of deleting." },
      { status: 400 }
    );
  }

  await prisma.bookableServicePlan.delete({ where: { id: planId } });
  return NextResponse.json({ success: true });
}
