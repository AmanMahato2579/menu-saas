import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";
import { z } from "zod";
import { enforceAdminApiFeature } from "@/lib/admin-api-guard";
import { bookingServiceSchema } from "@/lib/booking-service-schema";

const importSchema = z.object({
  services: z.array(bookingServiceSchema).min(1).max(100),
  updateExisting: z.boolean().default(false),
});

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

async function getRestaurantId(): Promise<string | null> {
  const session = await auth();
  return (session?.user as { restaurantId?: string | null })?.restaurantId ?? null;
}

export async function POST(request: Request) {
  const restaurantId = await getRestaurantId();
  if (!restaurantId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const featureDenied = await enforceAdminApiFeature(restaurantId, "/api/admin/booking-services/import");
  if (featureDenied) return featureDenied;

  let requestBody: unknown;
  try {
    requestBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = importSchema.safeParse(requestBody);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const existing = await prisma.bookableService.findMany({
    where: { restaurantId },
    select: { id: true, name: true },
  });
  const existingByName = new Map(existing.map((s) => [normalizeName(s.name), s]));

  const result = await prisma.$transaction(async (transaction) => {
    let nextSortOrder = existing.length;
    let createdCount = 0;
    let updated = 0;
    let skipped = 0;
    for (const input of parsed.data.services) {
      const key = normalizeName(input.name);
      const { imageUrl, ...data } = input;
      const match = existingByName.get(key);
      if (match) {
        if (!parsed.data.updateExisting) {
          skipped += 1;
          continue;
        }
        await transaction.bookableService.update({
          where: { id: match.id },
          data: {
            ...data,
            imageUrl: imageUrl ? String(imageUrl) : null,
          },
        });
        updated += 1;
        continue;
      }
      const createdService = await transaction.bookableService.create({
        data: {
          ...data,
          imageUrl: imageUrl ? String(imageUrl) : null,
          sortOrder: nextSortOrder++,
          restaurantId,
        },
        select: { id: true, name: true },
      });
      existingByName.set(key, createdService);
      createdCount += 1;
    }
    return { created: createdCount, updated, skipped };
  });

  return NextResponse.json(result, { status: 201 });
}
