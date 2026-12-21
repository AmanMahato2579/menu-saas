import { describe, expect, it } from "vitest";
import { CATALOGUE_IMPORT_TEMPLATE, parseCatalogueText } from "@/lib/catalogue-import";

describe("parseCatalogueText", () => {
  it("parses category descriptions, prices, variants, and encoded image URLs", () => {
    const result = parseCatalogueText(`
      ## 1. Create catalogue categories
      **1****. ****WOODEN HANDICRAFTS**
      Active
      Traditional handmade wooden products and decorative artwork.

      ## 2. Add catalogue items
      ## **Category 1: WOODEN HANDICRAFTS**
      **Item 1: Handcrafted Wooden Buddha Statue**

      Category | WOODEN HANDICRAFTS
      Name | Handcrafted Wooden Buddha Statue
      Description | Hand-carved wooden statue inspired by Nepali craft.
      Listing type | Product
      Key details | Material: Natural wood; Finish: Hand-polished
      Price | Rs. 2,500
      Variants | Small – Rs. 1,500; Medium – Rs. 2,500; Large – Rs. 4,000
      Photo URL | \`https://example.com/photo.jpg?a=1&amp;b=2\`
      Special Instructions | ON
    `);

    expect(result.errors).toEqual([]);
    expect(result.categories).toEqual([
      { name: "WOODEN HANDICRAFTS", description: "Traditional handmade wooden products and decorative artwork." },
    ]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      name: "Handcrafted Wooden Buddha Statue",
      categoryName: "WOODEN HANDICRAFTS",
      catalogueType: "PRODUCT",
      price: 2500,
      priceOnRequest: false,
      imageUrl: "https://example.com/photo.jpg?a=1&b=2",
      hasNoteOption: true,
      variants: [
        { name: "Small", price: 1500 },
        { name: "Medium", price: 2500 },
        { name: "Large", price: 4000 },
      ],
    });
  });

  it("reports missing categories and unrecognized variant prices rather than importing partial rows", () => {
    const result = parseCatalogueText(`
      **Item 1: Product Without a Category**
      Name | Product Without a Category
      Variants | Small size; Large size
    `);

    expect(result.errors).toEqual([
      "Could not read the variants for “Product Without a Category”. Use “Size – Rs. 1,000; …”.",
      "“Product Without a Category” is missing a category.",
      "No catalogue items found. Include headings such as “Item 1: Product name” and “Category | Category name”.",
    ]);
    expect(result.items).toEqual([]);
  });

  it("supports service-style listings and prices on request", () => {
    const result = parseCatalogueText(`
      Item 1: Traditional Craft Workshop
      Category | Experiences
      Listing type | Experience
      Price | On request
      Photo URL | None
    `);

    expect(result.errors).toEqual([]);
    expect(result.items[0]).toMatchObject({
      catalogueType: "EXPERIENCE",
      price: 0,
      priceOnRequest: true,
      imageUrl: "",
    });
  });

  it("parses the copyable universal template cleanly without errors", () => {
    const result = parseCatalogueText(CATALOGUE_IMPORT_TEMPLATE);
    expect(result.errors).toEqual([]);
    expect(result.categories).toHaveLength(1);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({
      name: "Example Item Name",
      categoryName: "SIGNATURE COLLECTION",
      requiresPreparation: true,
      isDraft: false,
      isAvailable: true,
    });
  });

  it("accepts both Needs Preparation and legacy Needs Kitchen Preparation", () => {
    const modern = parseCatalogueText(`
      Item 1: Custom Bouquet
      Category | Flowers
      Price | Rs. 800
      Needs Preparation | ON
    `);
    const legacy = parseCatalogueText(`
      Item 1: Legacy Item
      Category | General
      Price | Rs. 500
      Needs Kitchen Preparation | ON
    `);

    expect(modern.errors).toEqual([]);
    expect(modern.items[0].requiresPreparation).toBe(true);
    expect(legacy.errors).toEqual([]);
    expect(legacy.items[0].requiresPreparation).toBe(true);
  });
});
