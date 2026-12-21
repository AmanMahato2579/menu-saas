import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { tenantCatalogueDrafts } from "./catalogue-draft-data";

if (process.env.APPLY_QVEYRA_CATALOGUE_DRAFTS !== "1") {
  throw new Error("Set APPLY_QVEYRA_CATALOGUE_DRAFTS=1 to create hidden Qveyra catalogue drafts.");
}

const prisma = new PrismaClient();

async function main() {
  const result = await prisma.$transaction(async (tx) => {
    const summary: { slug: string; created: number; skipped: number }[] = [];

    for (const tenant of tenantCatalogueDrafts) {
      const business = await tx.restaurant.findUnique({
        where: { slug: tenant.slug },
        select: { id: true, name: true, accountType: true },
      });
      if (!business) throw new Error(`Expected business not found: ${tenant.slug}`);
      if (business.name !== tenant.expectedName) {
        throw new Error(`Business name mismatch for ${tenant.slug}; refusing to seed a different tenant.`);
      }

      await tx.restaurant.update({
        where: { id: business.id },
        data: { accountType: tenant.accountType },
      });

      let created = 0;
      let skipped = 0;
      for (const [categoryIndex, categoryDraft] of tenant.categories.entries()) {
        let category = await tx.category.findFirst({
          where: { restaurantId: business.id, name: categoryDraft.name, isActive: true },
          select: { id: true },
        });
        if (!category) {
          category = await tx.category.create({
            data: {
              restaurantId: business.id,
              name: categoryDraft.name,
              description: categoryDraft.description,
              sortOrder: categoryIndex,
            },
            select: { id: true },
          });
        }

        const existingReferences = await tx.menuItem.findMany({
          where: {
            restaurantId: business.id,
            referenceCode: { in: categoryDraft.listings.map((listing) => listing.code) },
          },
          select: { referenceCode: true },
        });
        const existingCodes = new Set(existingReferences.map((item) => item.referenceCode));
        const newListings = categoryDraft.listings
          .map((listing, itemIndex) => ({ listing, itemIndex }))
          .filter(({ listing }) => !existingCodes.has(listing.code));
        skipped += categoryDraft.listings.length - newListings.length;

        if (newListings.length > 0) {
          await tx.menuItem.createMany({
            data: newListings.map(({ listing, itemIndex }) => ({
              restaurantId: business.id,
              categoryId: category.id,
              name: listing.name,
              description: `Suggested catalogue copy: ${listing.description}`,
              catalogueType: listing.type,
              referenceCode: listing.code,
              specifications: listing.specifications,
              price: 0,
              priceOnRequest: true,
              isDraft: true,
              isAvailable: false,
              isFeatured: false,
              hasSpicyOption: false,
              hasNoteOption: false,
              requiresPreparation: true,
              sortOrder: itemIndex,
            })),
          });
          created += newListings.length;
        }
      }

      summary.push({ slug: tenant.slug, created, skipped });
    }

    return summary;
  }, { timeout: 60000 });

  console.log("Created unpublished catalogue suggestions (existing marked references were skipped):");
  console.table(result);
}

main()
  .catch((error) => {
    console.error("Could not create Qveyra catalogue drafts.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
