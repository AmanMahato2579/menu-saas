"use client";

import { useRouter } from "next/navigation";
import { useForm, useFieldArray } from "react-hook-form";
import type { Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectItem } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import { Loader2, ArrowLeft, Upload, X, Image as ImageIcon } from "lucide-react";
import { useRef, useState } from "react";

const FOOD_TYPES = ["VEG", "NON_VEG", "NONE"] as const;
type FoodType = (typeof FOOD_TYPES)[number];

const itemSchema = z.object({
  categoryId: z.string().min(1, "Category is required"),
  name: z.string().min(1, "Name is required").max(100),
  description: z.string().optional(),
  catalogueType: z.enum(["PRODUCT", "PACKAGE", "EXPERIENCE", "FACILITY", "INFORMATION"]).default("PRODUCT"),
  referenceCode: z.string().max(80).optional(),
  unitLabel: z.string().max(40).optional(),
  specifications: z.string().max(4000).optional(),
  isFeatured: z.boolean().default(false),
  priceOnRequest: z.boolean().default(false),
  isDraft: z.boolean().default(false),
  price: z.coerce.number().min(0, "Price cannot be negative").optional().default(0),
  imageUrl: z.string().trim().optional().or(z.literal("")),
  isAvailable: z.boolean().default(true),
  hasSpicyOption: z.boolean().default(false),
  hasNoteOption: z.boolean().default(true),
  requiresPreparation: z.boolean().default(true),
  ingredients: z.string().optional(),
  discountPercent: z.coerce.number().int().min(0).max(100).default(0),
  foodType: z.enum(FOOD_TYPES).default("NONE"),
  variants: z.array(z.object({
    name: z.string().min(1, "Variant name is required"),
    price: z.coerce.number().positive("Variant price must be positive"),
    foodType: z.enum(FOOD_TYPES).default("NONE"),
  })).default([]),
}).superRefine((data, ctx) => {
  if ((!data.variants || data.variants.length === 0) && (!data.price || data.price <= 0) && !data.priceOnRequest) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Please enter a price or add at least one variant.",
      path: ["price"],
    });
  }
});

type ItemForm = z.infer<typeof itemSchema>;

interface Category {
  id: string;
  name: string;
}

interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string | null;
  catalogueType?: "PRODUCT" | "PACKAGE" | "EXPERIENCE" | "FACILITY" | "INFORMATION";
  referenceCode?: string | null;
  unitLabel?: string | null;
  specifications?: string | null;
  isFeatured?: boolean;
  priceOnRequest?: boolean;
  isDraft?: boolean;
  price: string;
  imageUrl: string | null;
  ingredients: string | null;
  discountPercent: number;
  isAvailable: boolean;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  requiresPreparation?: boolean;
  foodType: string | null;
  variants?: { id: string; name: string; price: string; foodType?: string | null }[];
}

/** Normalize legacy/unknown food-type values to the supported set. */
function normalizeFoodType(value: string | null | undefined): FoodType {
  return value === "VEG" || value === "NON_VEG" || value === "NONE" ? value : "NONE";
}

interface Props {
  categories: Category[];
  defaultCategoryId?: string;
  item?: MenuItem;
  accountType?: "RESTAURANT" | "RESORT" | string;
}

export default function MenuItemForm({ categories, defaultCategoryId, item, accountType = "RESTAURANT" }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ItemForm>({
    resolver: zodResolver(itemSchema) as unknown as Resolver<ItemForm>,
    defaultValues: {
      categoryId: item?.categoryId ?? defaultCategoryId ?? "",
      name: item?.name ?? "",
      description: item?.description ?? "",
      catalogueType: item?.catalogueType ?? "PRODUCT",
      referenceCode: item?.referenceCode ?? "",
      unitLabel: item?.unitLabel ?? "",
      specifications: item?.specifications ?? "",
      isFeatured: item?.isFeatured ?? false,
      priceOnRequest: item?.priceOnRequest ?? false,
      isDraft: item?.isDraft ?? false,
      price: item?.price ? parseFloat(item.price) : undefined,
      imageUrl: item?.imageUrl ?? "",
      ingredients: item?.ingredients ?? "",
      discountPercent: item?.discountPercent ?? 0,
      isAvailable: item?.isAvailable ?? true,
      hasSpicyOption: item?.hasSpicyOption ?? false,
      hasNoteOption: item?.hasNoteOption ?? true,
      requiresPreparation: item?.requiresPreparation ?? true,
      foodType: normalizeFoodType(item?.foodType),
      variants: item?.variants?.map((variant) => ({
        name: variant.name,
        price: Number(variant.price),
        foodType: normalizeFoodType(variant.foodType),
      })) ?? [],
    },
  });
  const { fields: variants, append: addVariant, remove: removeVariant } = useFieldArray({ control, name: "variants" });

  const isAvailable = watch("isAvailable");
  const hasSpicyOption = watch("hasSpicyOption");
  const hasNoteOption = watch("hasNoteOption");
  const requiresPreparation = watch("requiresPreparation");
  const foodType = watch("foodType");
  const watchedVariants = watch("variants");
  const priceOnRequest = watch("priceOnRequest");
  const isDraft = watch("isDraft");
  const imageUrlValue = watch("imageUrl");

  const onSubmit = async (data: ItemForm) => {
    const url = item ? `/api/admin/menu/items/${item.id}` : "/api/admin/menu/items";
    const method = item ? "PATCH" : "POST";
    const normalizedImageUrl = data.imageUrl?.trim() ?? "";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, imageUrl: normalizedImageUrl || null }),
    });

    if (res.ok) {
      toast({ title: item ? "Item updated!" : "Item created!", variant: "success" });
      router.push("/admin/menu");
      router.refresh();
    } else {
      const err = await res.json();
      toast({ title: "Error", variant: "destructive", description: JSON.stringify(err.error) });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Item Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Category */}
          <div className="space-y-1.5">
            <Label htmlFor="categoryId">Category *</Label>
            <Select id="categoryId" {...register("categoryId")}>
              <option value="">Select a category</option>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </Select>
            {errors.categoryId && <p className="text-[#DC2626] text-xs">{errors.categoryId.message}</p>}
          </div>

          {/* Name */}
          <div className="space-y-1.5">
            <Label htmlFor="name">Name *</Label>
            <Input id="name" placeholder="e.g. Momo / Pizza" {...register("name")} />
            {errors.name && <p className="text-[#DC2626] text-xs">{errors.name.message}</p>}
          </div>

          {/* Description */}
          <div className="space-y-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea
              id="description"
              placeholder={accountType === "RESTAURANT"
                ? "Describe the dish, portion, and what makes it special."
                : "Describe what customers receive, what is included, and any important conditions."}
              rows={3}
              {...register("description")}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="catalogueType">Listing type</Label>
            <Select id="catalogueType" {...register("catalogueType")}>
              <option value="PRODUCT">Product</option>
              <option value="PACKAGE">Package</option>
              <option value="EXPERIENCE">Experience</option>
              <option value="FACILITY">Facility</option>
              <option value="INFORMATION">Information</option>
            </Select>
          </div>

          {accountType !== "RESTAURANT" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="unitLabel">Price unit</Label>
                <Input id="unitLabel" placeholder="e.g. per person, per night, each" {...register("unitLabel")} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="referenceCode">Reference code (optional)</Label>
                <Input id="referenceCode" placeholder="e.g. QV-001" {...register("referenceCode")} />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="specifications">Key details</Label>
            <Textarea
              id="specifications"
              placeholder={accountType === "RESTAURANT"
                ? "One detail per line, e.g. serving size or dietary note."
                : "One detail per line, e.g. materials, duration, capacity, inclusions, or conditions."}
              rows={4}
              {...register("specifications")}
            />
            <p className="text-xs text-muted-foreground">These details are shown on the public catalogue.</p>
          </div>

          {/* Price */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="price">
                {watchedVariants && watchedVariants.length > 0 ? "Base Price (Rs.) (Optional)" : priceOnRequest ? "Price (optional)" : "Price (Rs.) *"}
              </Label>
              {watchedVariants && watchedVariants.length > 0 && (
                <span className="text-[11px] text-primary-text font-medium bg-muted px-2 py-0.5 rounded border border-primary/20">
                  Auto-set from 1st variant if left empty
                </span>
              )}
            </div>
            <Input
              id="price"
              type="number"
              step="1"
              min="0"
              disabled={priceOnRequest}
              placeholder={watchedVariants && watchedVariants.length > 0 ? "Auto-filled from variants" : "180"}
              {...register("price")}
              className="appearance-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            {errors.price && <p className="text-[#DC2626] text-xs">{errors.price.message}</p>}
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-foreground">Price on request</p>
              <p className="text-xs text-muted-foreground">Use when the price varies or must be confirmed directly</p>
            </div>
            <Switch
              checked={priceOnRequest}
              onCheckedChange={(val) => setValue("priceOnRequest", val, { shouldValidate: true })}
            />
          </div>

          {/* Variants Block */}
          <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm font-semibold">Item Variants (Optional)</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {accountType === "RESTAURANT"
                    ? "Add portions or types such as Veg / Chicken, Half / Full, or Small / Large, each with its own price and food type."
                    : "Add options such as sizes, packages, or tiers, each with its own price."}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="bg-card hover:bg-muted border-primary/20 text-primary-text font-semibold shrink-0"
                onClick={() => addVariant({ name: "", price: 0, foodType: normalizeFoodType(foodType) })}
              >
                + Add Variant
              </Button>
            </div>

            {variants.length > 0 && (
              <div className="space-y-2 pt-1">
                {variants.map((variant, index) => (
                  <div key={variant.id} className="flex flex-wrap sm:flex-nowrap items-center gap-2 bg-card p-2.5 rounded-lg border shadow-sm">
                    <Input
                      placeholder="Variant Name (e.g. Veg Momo / Half)"
                      {...register(`variants.${index}.name`)}
                      className="flex-1 min-w-[130px]"
                    />
                    <Input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Price (Rs.)"
                      {...register(`variants.${index}.price`)}
                      className="w-28"
                    />
                    {accountType === "RESTAURANT" && (
                      <select
                        {...register(`variants.${index}.foodType`)}
                        className="w-32 h-10 rounded-md border border-input bg-background px-3 py-2 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-ring"
                      >
                        <option value="VEG">🟢 Veg</option>
                        <option value="NON_VEG">🔴 Non-Veg</option>
                        <option value="NONE">⚪ None / Other</option>
                      </select>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-[#DC2626] hover:text-[#DC2626] hover:bg-[#FEE2E2] px-2"
                      onClick={() => removeVariant(index)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
            {errors.variants && <p className="text-[#DC2626] text-xs mt-1">Check variant names and prices.</p>}
          </div>

          {/* Image */}
          <div className="space-y-2">
            <Label htmlFor="imageUrl">{accountType === "RESTAURANT" ? "Food Photo (optional)" : "Listing Image (optional)"}</Label>
            <div className="flex flex-col sm:flex-row gap-3 items-start">
              <div className="w-28 h-28 rounded-xl border border-border bg-muted/40 overflow-hidden flex items-center justify-center shrink-0">
                {imageUrlValue ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={imageUrlValue} alt="Listing preview" className="w-full h-full object-cover" />
                ) : (
                  <div className="text-muted-foreground flex flex-col items-center gap-1">
                    <ImageIcon className="w-6 h-6" />
                    <span className="text-[10px]">No photo</span>
                  </div>
                )}
              </div>
              <div className="flex-1 w-full space-y-2">
                <div className="flex flex-wrap gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      setUploading(true);
                      try {
                        const fd = new FormData();
                        fd.append("file", file);
                        const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
                        const body = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          toast({ title: body.error || "Upload failed", variant: "destructive" });
                          return;
                        }
                        setValue("imageUrl", body.url, { shouldDirty: true, shouldValidate: true });
                        toast({ title: "Photo uploaded", variant: "success" });
                      } catch {
                        toast({ title: "Upload failed", variant: "destructive" });
                      } finally {
                        setUploading(false);
                        e.target.value = "";
                      }
                    }}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    {uploading ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading...</> : <><Upload className="w-4 h-4 mr-1" /> Upload photo</>}
                  </Button>
                  {imageUrlValue && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setValue("imageUrl", "", { shouldDirty: true, shouldValidate: true })}
                    >
                      <X className="w-4 h-4 mr-1" /> Remove
                    </Button>
                  )}
                </div>
                <Input
                  id="imageUrl"
                  type="text"
                  placeholder="Or paste image URL (https://... or /uploads/menu/...)"
                  {...register("imageUrl")}
                />
                <p className="text-xs text-muted-foreground">Upload from your device (JPG/PNG/WEBP, max 5MB), or paste an image URL.</p>
              </div>
            </div>
            {accountType !== "RESTAURANT" && (
              <div className="flex items-center justify-between border-t pt-3">
                <div>
                  <p className="text-sm font-medium text-foreground">Featured listing</p>
                  <p className="text-xs text-muted-foreground">Highlight this listing in the public catalogue</p>
                </div>
                <Switch
                  checked={watch("isFeatured")}
                  onCheckedChange={(val) => setValue("isFeatured", val)}
                />
              </div>
            )}
          </div>

          {accountType === "RESTAURANT" && (
            <div className="space-y-1.5">
              <Label htmlFor="ingredients">Ingredients</Label>
              <Input id="ingredients" placeholder="e.g. Chicken, Flour, Spices" {...register("ingredients")} />
              <p className="text-xs text-muted-foreground">Comma-separated ingredients</p>
            </div>
          )}

          {/* Discount */}
          <div className="space-y-1.5">
            <Label htmlFor="discountPercent">Discount (%)</Label>
            <Input
              id="discountPercent"
              type="number"
              step="1"
              min="0"
              max="100"
              placeholder="0"
              {...register("discountPercent")}
              className="appearance-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            {errors.discountPercent && <p className="text-[#DC2626] text-xs">{errors.discountPercent.message}</p>}
          </div>

          {accountType === "RESTAURANT" && (
          <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
            <Label>Food Type</Label>
            <div className="flex flex-wrap gap-3">
              <label
                className={`relative flex-1 flex items-center justify-center gap-2 cursor-pointer rounded-lg border-2 py-2.5 text-sm font-medium transition-all ${
                  foodType === "VEG"
                    ? "border-green-500 bg-[#DCFCE7] text-[#15803D]"
                    : "border-border bg-card text-muted-foreground hover:border-border"
                }`}
              >
                <input
                  type="radio"
                  value="VEG"
                  {...register("foodType")}
                  className="sr-only"
                />
                <span className="text-lg">🟢</span> Veg
              </label>
              <label
                className={`relative flex-1 flex items-center justify-center gap-2 cursor-pointer rounded-lg border-2 py-2.5 text-sm font-medium transition-all ${
                  foodType === "NON_VEG"
                    ? "border-red-500 bg-red-50 text-[#DC2626]"
                    : "border-border bg-card text-muted-foreground hover:border-border"
                }`}
              >
                <input
                  type="radio"
                  value="NON_VEG"
                  {...register("foodType")}
                  className="sr-only"
                />
                <span className="text-lg">🔴</span> Non-Veg
              </label>
              <label
                className={`relative flex basis-full sm:basis-0 flex-1 items-center justify-center gap-2 cursor-pointer rounded-lg border-2 py-2.5 text-sm font-medium transition-all ${
                  foodType === "NONE"
                    ? "border-gray-500 bg-muted text-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border"
                }`}
              >
                <input
                  type="radio"
                  value="NONE"
                  {...register("foodType")}
                  className="sr-only"
                />
                <span className="text-lg">⚪</span> None / Other
              </label>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Use <strong>None / Other</strong> for drinks, beverages, snacks and other non-food items. No Veg/Non-Veg indicator will be shown for these.
            </p>
          </div>
          )}

          {/* Toggles */}
          <div className="space-y-3 pt-2 border-t">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Available</p>
                <p className="text-xs text-muted-foreground">Show this item to customers</p>
              </div>
              <Switch
                checked={isAvailable}
                onCheckedChange={(val) => setValue("isAvailable", val)}
              />
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Draft — hidden from customers</p>
                <p className="text-xs text-muted-foreground">
                  {isDraft ? "Keep this listing hidden until its details are verified." : "This listing can appear publicly when available."}
                </p>
              </div>
              <Switch
                checked={isDraft}
                onCheckedChange={(val) => setValue("isDraft", val)}
              />
            </div>

            {accountType === "RESTAURANT" && (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Spicy Option</p>
                <p className="text-xs text-muted-foreground">Let customers choose Normal or Spicy</p>
              </div>
              <Switch
                checked={hasSpicyOption}
                onCheckedChange={(val) => setValue("hasSpicyOption", val)}
              />
            </div>
            )}

            {accountType === "RESTAURANT" && (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Special Instructions</p>
                <p className="text-xs text-muted-foreground">Allow customers to add notes</p>
              </div>
              <Switch
                checked={hasNoteOption}
                onCheckedChange={(val) => setValue("hasNoteOption", val)}
              />
            </div>
            )}

            {accountType === "RESTAURANT" && (
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">Needs Kitchen Preparation</p>
                <p className="text-xs text-muted-foreground">
                  {requiresPreparation
                    ? "Requires cooking — staff serves it and it appears on the bill as cooking in progress."
                    : "Ready-to-serve item — can be served instantly, no cooking needed."}
                </p>
              </div>
              <Switch
                checked={requiresPreparation}
                onCheckedChange={(val) => setValue("requiresPreparation", val)}
              />
            </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4">
            <Button
              type="submit"
              className="flex-1 bg-primary text-primary-foreground hover:bg-primary/90"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
              ) : (
                item ? "Update Item" : "Create Item"
              )}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push("/admin/menu")}
            >
              <ArrowLeft className="w-4 h-4 mr-1" />
              Back
            </Button>
          </div>
        </CardContent>
      </Card>
    </form>
  );
}
