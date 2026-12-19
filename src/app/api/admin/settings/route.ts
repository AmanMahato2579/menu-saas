import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { BRAND_COLOR_KEYS } from "@/lib/brand";

const brandColorSchema = z.string().refine((v) => BRAND_COLOR_KEYS.has(v), {
  message: "Unknown brand color",
});

const settingsSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  currency: z.string().default("Rs."),
  openingHours: z.string().optional().nullable(),
  language: z.enum(["EN", "NEP"]).optional(),
  logoUrl: z.string().url().optional().nullable(),
  wifiName: z.string().max(100).optional().nullable(),
  wifiPassword: z.string().max(100).optional().nullable(),
  taxRate: z.coerce.number().min(0).max(100).optional(),
  isTaxEnabled: z.boolean().optional(),
  serviceChargeRate: z.coerce.number().min(0).max(100).optional(),
  isServiceChargeEnabled: z.boolean().optional(),
  bookingsEnabled: z.boolean().optional(),
  brandColor: brandColorSchema.optional(),
});

export async function PATCH(req: Request) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const updated = await prisma.restaurant.update({
    where: { id: restaurantId },
    data: parsed.data,
  });
  return NextResponse.json(updated);
}
