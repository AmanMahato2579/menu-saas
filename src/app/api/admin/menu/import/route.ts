import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";
import { NextResponse } from "next/server";
import { z } from "zod";

const categorySchema = z.object({
  name: z.string().trim().min(1).max(50),
  description: z.string().trim().max(500).optional().default(""),
});

const itemSchema = z.object({
  name: z.string().trim().min(1).max(100),
  categoryName: z.string().trim().min(1).max(50),
  description: z.string().trim().max(4000).optional().default(""),
  catalogueType: z.enum(["PRODUCT", "PACKAGE", "EXPERIENCE", "FACILITY", "INFORMATION"]),
  specifications: z.string().trim().max(4000).optional().default(""),
  referenceCode: z.string().trim().max(80).optional().default(""),
  unitLabel: z.string().trim().max(40).optional().default(""),
  price: z.number().finite().min(0),
  priceOnRequest: z.boolean(),
  imageUrl: z.string().trim().max(2048).optional().default("").refine(
    (value) => !value || value.startsWith("/uploads/menu/") || /^https?:\/\//i.test(value),
    "Image URL must be an HTTP(S) URL or a menu upload path"
  ),
  isFeatured: z.boolean(),
  isAvailable: z.boolean(),
  isDraft: z.boolean(),
  hasSpicyOption: z.boolean(),
  hasNoteOption: z.boolean(),
  requiresPreparation: z.boolean(),
  ingredients: z.string().trim().max(4000).optional().default(""),
  discountPercent: z.number().int().min(0).max(100),
  foodType: z.enum(["VEG", "NON_VEG", "NONE"]),
  variants: z.array(z.object({
    name: z.string().trim().min(1).max(50),
    price: z.number().finite().positive(),
  })).max(20),
}).superRefine((item, ctx) => {
  if (item.price <= 0 && !item.priceOnRequest && item.variants.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Add a price, add variants, or mark the item as price on request.",
      path: ["price"],
    });
  }
  const variantNames = item.variants.map((variant) => variant.name.toLocaleLowerCase());
  if (new Set(variantNames).size !== variantNames.length) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Variant names must be unique within an item.",
      path: ["variants"],
    });
  }
});

const importSchema = z.object({
  categories: z.array(categorySchema).min(1).max(30),
  items: z.array(itemSchema).min(1).max(100),
  saveAsDraft: z.boolean().default(false),
});

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function deriveFoodType(foodTypes: Array<"VEG" | "NON_VEG" | "NONE">): "VEG" | "NON_VEG" | "NONE" {
  if (foodTypes.includes("NON_VEG")) return "NON_VEG";
  if (foodTypes.includes("VEG")) return "VEG";
  return "NONE";
}

export async function POST(request: Request) {
  const session = await auth();
  const restaurantId = (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/menu/import");
  if (featureDenied) return featureDenied;

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = importSchema.safeParse(requestBody);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const categoryNames = new Set(parsed.data.categories.map((category) => normalizeName(category.name)));
  const missingCategory = parsed.data.items.find((item) => !categoryNames.has(normalizeName(item.categoryName)));
  if (missingCategory) {
    return NextResponse.json(
      { error: `Category “${missingCategory.categoryName}” is missing from this import.` },
      { status: 400 }
    );
  }

  const existingCategories = await prisma.category.findMany({
    where: { restaurantId },
    select: { id: true, name: true, isActive: true },
  });
  const categoriesByName = new Map(existingCategories.map((category) => [normalizeName(category.name), category]));
  const inactiveCategory = parsed.data.categories.find((category) => {
    const existing = categoriesByName.get(normalizeName(category.name));
    return existing && !existing.isActive;
  });
  if (inactiveCategory) {
    return NextResponse.json(
      { error: `The existing “${inactiveCategory.name}” category is inactive. Reactivate it before importing.` },
      { status: 409 }
    );
  }

  const result = await prisma.$transaction(async (transaction) => {
    let categoriesCreated = 0;
    for (const inputCategory of parsed.data.categories) {
      const key = normalizeName(inputCategory.name);
      if (categoriesByName.has(key)) continue;

      const category = await transaction.category.create({
        data: {
          name: inputCategory.name,
          description: inputCategory.description || null,
          restaurantId,
          sortOrder: existingCategories.length + categoriesCreated,
        },
        select: { id: true, name: true, isActive: true },
      });
      categoriesByName.set(key, category);
      categoriesCreated += 1;
    }

    const categoryIds = parsed.data.categories.map((category) => categoriesByName.get(normalizeName(category.name))!.id);
    const existingItems = await transaction.menuItem.findMany({
      where: { restaurantId, categoryId: { in: categoryIds } },
      select: { name: true, categoryId: true, sortOrder: true },
    });
    const itemKeys = new Set(existingItems.map((item) => `${item.categoryId}:${normalizeName(item.name)}`));
    const nextSortOrder = new Map<string, number>();
    for (const item of existingItems) {
      nextSortOrder.set(item.categoryId, Math.max(nextSortOrder.get(item.categoryId) ?? 0, item.sortOrder + 1));
    }

    let itemsCreated = 0;
    let itemsSkipped = 0;
    for (const inputItem of parsed.data.items) {
      const { categoryName, variants, ...itemData } = inputItem;
      const category = categoriesByName.get(normalizeName(categoryName))!;
      const itemKey = `${category.id}:${normalizeName(inputItem.name)}`;
      if (itemKeys.has(itemKey)) {
        itemsSkipped += 1;
        continue;
      }

      const finalPrice = inputItem.price > 0
        ? inputItem.price
        : Math.max(0, ...variants.map((variant) => variant.price));
      const isDraft = parsed.data.saveAsDraft || itemData.isDraft;

      await transaction.menuItem.create({
        data: {
          ...itemData,
          isDraft,
          isAvailable: parsed.data.saveAsDraft ? false : itemData.isAvailable,
          referenceCode: itemData.referenceCode || null,
          unitLabel: itemData.unitLabel || null,
          specifications: itemData.specifications || null,
          ingredients: itemData.ingredients || null,
          imageUrl: itemData.imageUrl || null,
          restaurantId,
          categoryId: category.id,
          price: finalPrice,
          sortOrder: nextSortOrder.get(category.id) ?? 0,
          foodType: variants.length ? deriveFoodType(variants.map(() => itemData.foodType)) : itemData.foodType,
          variants: {
            create: variants.map((variant, index) => ({
              ...variant,
              foodType: itemData.foodType,
              sortOrder: index,
            })),
          },
        },
      });
      itemKeys.add(itemKey);
      nextSortOrder.set(category.id, (nextSortOrder.get(category.id) ?? 0) + 1);
      itemsCreated += 1;
    }

    return { categoriesCreated, itemsCreated, itemsSkipped };
  });

  return NextResponse.json(result, { status: 201 });
}
