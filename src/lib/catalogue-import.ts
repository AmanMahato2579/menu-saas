export type ImportedCatalogueType = "PRODUCT" | "PACKAGE" | "EXPERIENCE" | "FACILITY" | "INFORMATION";
export type ImportedFoodType = "VEG" | "NON_VEG" | "NONE";

export interface ImportedCategory {
  name: string;
  description: string;
}

export interface ImportedVariant {
  name: string;
  price: number;
}

export interface ImportedCatalogueItem {
  name: string;
  categoryName: string;
  description: string;
  catalogueType: ImportedCatalogueType;
  specifications: string;
  referenceCode: string;
  unitLabel: string;
  price: number | null;
  priceOnRequest: boolean;
  imageUrl: string;
  isFeatured: boolean;
  isAvailable: boolean;
  isDraft: boolean;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  requiresPreparation: boolean;
  ingredients: string;
  discountPercent: number;
  foodType: ImportedFoodType;
  variants: ImportedVariant[];
}

export const CATALOGUE_IMPORT_TEMPLATE = `## Create catalogue categories
1. SIGNATURE COLLECTION
Short description of this category.

## Add catalogue items
Category 1: SIGNATURE COLLECTION
Item 1: Example Item Name
Category | SIGNATURE COLLECTION
Name | Example Item Name
Description | Clear description of what the customer receives.
Listing type | Product
Key details | Detail 1; Detail 2; Duration or material
Price unit | each
Reference code | REF-001
Price | Rs. 1,500
Variants | Small – Rs. 1,000; Large – Rs. 2,000
Photo URL | https://example.com/photo.jpg
Featured | OFF
Available | ON
Special Instructions | ON
Needs Preparation | ON
Discount | 0`;

export interface CatalogueTextParseResult {
  categories: ImportedCategory[];
  items: ImportedCatalogueItem[];
  errors: string[];
}

type MutableItem = ImportedCatalogueItem;

function cleanMarkdown(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^\s*[-*]\s+/, "")
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/\*/g, "")
    .trim();
}

function normalizedName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function parseAmount(value: string): number | null {
  const match = value.replace(/,/g, "").match(/(?:Rs\.?|NPR)?\s*(\d+(?:\.\d{1,2})?)/i);
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) ? amount : null;
}

function parseBoolean(value: string, fallback: boolean): boolean {
  const normalized = value.trim().toLowerCase();
  if (/^(on|yes|true|1|active|enabled)$/.test(normalized)) return true;
  if (/^(off|no|false|0|inactive|disabled)$/.test(normalized)) return false;
  return fallback;
}

function parseCategoryDescriptions(source: string): Map<string, ImportedCategory> {
  const categorySection = source.match(
    /create\s+catalogue\s+categories([\s\S]*?)add\s+catalogue\s+items/i
  )?.[1];
  const descriptions = new Map<string, ImportedCategory>();
  if (!categorySection) return descriptions;

  let currentName = "";
  for (const rawLine of categorySection.split(/\r?\n/)) {
    const line = cleanMarkdown(rawLine);
    if (!line) continue;

    const heading = line.match(/^\d+\.\s*(.+)$/);
    if (heading) {
      currentName = heading[1].trim();
      if (!descriptions.has(normalizedName(currentName))) {
        descriptions.set(normalizedName(currentName), { name: currentName, description: "" });
      }
      continue;
    }

    if (/^active$/i.test(line) || /^for each category/i.test(line) || /^field\s*\|/i.test(line)) {
      continue;
    }

    const category = descriptions.get(normalizedName(currentName));
    if (category && !category.description) {
      category.description = line;
    }
  }
  return descriptions;
}

function getCommonValue(lines: string[], label: string): string | undefined {
  const prefix = `${label.toLowerCase()}:`;
  const line = lines.map(cleanMarkdown).find((candidate) => candidate.toLowerCase().startsWith(prefix));
  return line?.slice(prefix.length).trim();
}

function parseVariants(value: string): ImportedVariant[] | null {
  if (!value.trim()) return [];
  const variants: ImportedVariant[] = [];
  for (const part of value.split(";").map((entry) => entry.trim()).filter(Boolean)) {
    const match = part.match(/^(.*?)\s*[-–—]\s*(?:(?:Rs\.?|NPR)\s*)?([\d,]+(?:\.\d{1,2})?)$/i);
    if (!match) return null;
    const price = parseAmount(match[2]);
    if (!match[1].trim() || price == null || price <= 0) return null;
    variants.push({ name: match[1].trim(), price });
  }
  return variants;
}

function parseCatalogueType(value: string): ImportedCatalogueType {
  const normalized = value.trim().toLowerCase();
  if (/package|bundle/i.test(normalized)) return "PACKAGE";
  if (/experience|service|session|activity/i.test(normalized)) return "EXPERIENCE";
  if (/facility|amenity/i.test(normalized)) return "FACILITY";
  if (/information|info|guide/i.test(normalized)) return "INFORMATION";
  return "PRODUCT";
}

function defaultItem(name: string, categoryName: string): MutableItem {
  return {
    name,
    categoryName,
    description: "",
    catalogueType: "PRODUCT",
    specifications: "",
    referenceCode: "",
    unitLabel: "",
    price: null,
    priceOnRequest: false,
    imageUrl: "",
    isFeatured: false,
    isAvailable: true,
    isDraft: false,
    hasSpicyOption: false,
    hasNoteOption: true,
    requiresPreparation: false,
    ingredients: "",
    discountPercent: 0,
    foodType: "NONE",
    variants: [],
  };
}

export function parseCatalogueText(source: string): CatalogueTextParseResult {
  const categoriesByName = parseCategoryDescriptions(source);
  const errors: string[] = [];
  const items: ImportedCatalogueItem[] = [];
  const commonLines = source.split(/\r?\n/);
  const commonDiscount = parseAmount(getCommonValue(commonLines, "Discount") ?? "") ?? 0;
  const commonAvailability = parseBoolean(getCommonValue(commonLines, "Available") ?? "", true);
  const commonDraft = parseBoolean(getCommonValue(commonLines, "Draft") ?? "", false);
  const commonSpicy = parseBoolean(getCommonValue(commonLines, "Spicy Option") ?? "", false);
  const commonPreparation = parseBoolean(
    getCommonValue(commonLines, "Needs Preparation") ??
      getCommonValue(commonLines, "Needs Kitchen Preparation") ??
      "",
    false
  );
  const commonPriceOnRequest = parseBoolean(getCommonValue(commonLines, "Price on request") ?? "", false);
  const commonFoodType = /non[\s-]?veg/i.test(getCommonValue(commonLines, "Food Type") ?? "")
    ? "NON_VEG"
    : /veg/i.test(getCommonValue(commonLines, "Food Type") ?? "") &&
        !/none|other/i.test(getCommonValue(commonLines, "Food Type") ?? "")
      ? "VEG"
      : "NONE";

  let currentCategory = "";
  let currentItem: MutableItem | null = null;

  const rememberCategory = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const key = normalizedName(trimmed);
    if (!categoriesByName.has(key)) categoriesByName.set(key, { name: trimmed, description: "" });
  };

  const finishItem = () => {
    if (!currentItem) return;
    currentItem.categoryName ||= currentCategory;
    if (!currentItem.name.trim()) {
      errors.push("An item is missing its name.");
    } else if (!currentItem.categoryName.trim()) {
      errors.push(`“${currentItem.name}” is missing a category.`);
    } else {
      rememberCategory(currentItem.categoryName);
      if (currentItem.price == null && currentItem.variants.length > 0) {
        currentItem.price = Math.max(...currentItem.variants.map((variant) => variant.price));
      }
      if (currentItem.price == null || currentItem.price <= 0) {
        currentItem.priceOnRequest = true;
        currentItem.price = 0;
      }
      if (
        currentItem.imageUrl &&
        !currentItem.imageUrl.startsWith("/uploads/menu/") &&
        !/^https?:\/\//i.test(currentItem.imageUrl)
      ) {
        errors.push(`The photo URL for “${currentItem.name}” must be an HTTP(S) URL or a menu upload path.`);
      }
      items.push(currentItem);
    }
    currentItem = null;
  };

  for (const rawLine of source.split(/\r?\n/)) {
    const line = cleanMarkdown(rawLine);
    if (!line) continue;

    const categoryHeading = line.match(/^Category\s+\d+\s*:\s*(.+)$/i);
    if (categoryHeading) {
      finishItem();
      currentCategory = categoryHeading[1].trim();
      rememberCategory(currentCategory);
      continue;
    }

    const itemHeading = line.match(/^Item\s+\d+\s*:\s*(.+)$/i);
    if (itemHeading) {
      finishItem();
      currentItem = defaultItem(itemHeading[1].trim(), currentCategory);
      currentItem.discountPercent = commonDiscount;
      currentItem.isAvailable = commonAvailability;
      currentItem.isDraft = commonDraft;
      currentItem.hasSpicyOption = commonSpicy;
      currentItem.requiresPreparation = commonPreparation;
      currentItem.priceOnRequest = commonPriceOnRequest;
      currentItem.foodType = commonFoodType;
      continue;
    }

    if (!currentItem) continue;
    const separator = rawLine.indexOf("|");
    if (separator < 0) continue;
    const field = cleanMarkdown(rawLine.slice(0, separator)).toLowerCase();
    const value = cleanMarkdown(rawLine.slice(separator + 1));

    switch (field) {
      case "category":
        currentItem.categoryName = value;
        rememberCategory(value);
        break;
      case "name":
        currentItem.name = value;
        break;
      case "description":
        currentItem.description = value;
        break;
      case "listing type":
        currentItem.catalogueType = parseCatalogueType(value);
        break;
      case "key details":
      case "specifications":
        currentItem.specifications = value;
        break;
      case "price":
        if (/on request|ask for price/i.test(value)) {
          currentItem.price = 0;
          currentItem.priceOnRequest = true;
        } else {
          currentItem.price = parseAmount(value);
          if (currentItem.price == null && value && !/^(n\/?a|none|not applicable|[-–—])$/i.test(value)) {
            errors.push(`Could not read the price for “${currentItem.name}”.`);
          }
        }
        break;
      case "variants": {
        const variants = parseVariants(value);
        if (!variants) errors.push(`Could not read the variants for “${currentItem.name}”. Use “Size – Rs. 1,000; …”.`);
        else currentItem.variants = variants;
        break;
      }
      case "photo url":
      case "image url":
        currentItem.imageUrl = /^(none|n\/?a|not applicable|[-–—])$/i.test(value)
          ? ""
          : value.replace(/^["']|["']$/g, "");
        break;
      case "special instructions":
        currentItem.hasNoteOption = parseBoolean(value, currentItem.hasNoteOption);
        break;
      case "price on request":
        currentItem.priceOnRequest = parseBoolean(value, currentItem.priceOnRequest);
        break;
      case "discount":
        currentItem.discountPercent = Math.min(100, Math.max(0, parseAmount(value) ?? 0));
        break;
      case "available":
        currentItem.isAvailable = parseBoolean(value, currentItem.isAvailable);
        break;
      case "draft":
        currentItem.isDraft = parseBoolean(value, currentItem.isDraft);
        break;
      case "featured":
        currentItem.isFeatured = parseBoolean(value, currentItem.isFeatured);
        break;
      case "spicy option":
        currentItem.hasSpicyOption = parseBoolean(value, currentItem.hasSpicyOption);
        break;
      case "needs preparation":
      case "needs kitchen preparation":
        currentItem.requiresPreparation = parseBoolean(value, currentItem.requiresPreparation);
        break;
      case "food type":
        currentItem.foodType = /non[\s-]?veg/i.test(value)
          ? "NON_VEG"
          : /veg/i.test(value) && !/none|other/i.test(value)
            ? "VEG"
            : "NONE";
        break;
      case "reference code":
        currentItem.referenceCode = value;
        break;
      case "price unit":
      case "unit":
        currentItem.unitLabel = value;
        break;
      case "ingredients":
        currentItem.ingredients = value;
        break;
      default:
        break;
    }
  }
  finishItem();

  if (items.length === 0) {
    errors.push("No catalogue items found. Include headings such as “Item 1: Product name” and “Category | Category name”.");
  }
  if (items.length > 100) errors.push("A single import can contain at most 100 items.");
  if (categoriesByName.size > 30) errors.push("A single import can contain at most 30 categories.");

  return {
    categories: [...categoriesByName.values()],
    items,
    errors,
  };
}
