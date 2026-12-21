import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";

const itemSchema = z.object({
  categoryId: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  catalogueType: z.enum(["PRODUCT", "PACKAGE", "EXPERIENCE", "FACILITY", "INFORMATION"]).default("PRODUCT"),
  referenceCode: z.string().trim().max(80).optional().nullable(),
  unitLabel: z.string().trim().max(40).optional().nullable(),
  specifications: z.string().trim().max(4000).optional().nullable(),
  isFeatured: z.boolean().default(false),
  priceOnRequest: z.boolean().default(false),
  isDraft: z.boolean().default(false),
  price: z.coerce.number().min(0).default(0),
  imageUrl: z.string().trim().optional().nullable().refine(
    (v) => !v || v === "" || v.startsWith("/uploads/menu/") || /^https?:\/\//i.test(v),
    "Invalid image URL"
  ),
  isAvailable: z.boolean().default(true),
  hasSpicyOption: z.boolean().default(false),
  hasNoteOption: z.boolean().default(true),
  requiresPreparation: z.boolean().default(true),
  ingredients: z.string().optional().nullable(),
  discountPercent: z.coerce.number().int().min(0).max(100).default(0),
  variants: z.array(z.object({
    name: z.string().trim().min(1).max(50),
    price: z.coerce.number().positive(),
    foodType: z.enum(["VEG", "NON_VEG", "NONE"]).optional().nullable(),
    isAvailable: z.boolean().optional(),
  })).max(20).default([]),
}).superRefine((data, ctx) => {
  if ((!data.variants || data.variants.length === 0) && data.price <= 0 && !data.priceOnRequest) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Price must be greater than 0 when no variants are added",
      path: ["price"],
    });
  }
});

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

/** The item-level food type is derived from its variants (no separate input). */
function deriveFoodType(variants: { foodType?: string | null }[]): "VEG" | "NON_VEG" | "NONE" {
  if (variants.some((v) => v.foodType === "NON_VEG")) return "NON_VEG";
  if (variants.some((v) => v.foodType === "VEG")) return "VEG";
  return "NONE";
}

export async function POST(req: Request) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/menu/items");
  if (featureDenied) return featureDenied;

  const body = await req.json();
  const parsed = itemSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  // Verify category belongs to this restaurant
  const category = await prisma.category.findFirst({
    where: { id: parsed.data.categoryId, restaurantId },
  });
  if (!category) return NextResponse.json({ error: "Category not found" }, { status: 404 });

  // If variants exist and base price is 0, auto-fill base price with highest variant price
  let finalPrice = parsed.data.price;
  if (parsed.data.variants.length > 0 && finalPrice <= 0) {
    finalPrice = Math.max(...parsed.data.variants.map(v => v.price));
  }

  const item = await prisma.menuItem.create({
    data: {
      ...parsed.data,
      referenceCode: parsed.data.referenceCode || null,
      unitLabel: parsed.data.unitLabel || null,
      specifications: parsed.data.specifications || null,
      price: finalPrice,
      restaurantId,
      categoryId: category.id,
      sortOrder: await prisma.menuItem.count({ where: { categoryId: category.id } }),
      foodType: deriveFoodType(parsed.data.variants),
      imageUrl: parsed.data.imageUrl || null,
      variants: { create: parsed.data.variants },
    },
  });
  return NextResponse.json(item, { status: 201 });
}
