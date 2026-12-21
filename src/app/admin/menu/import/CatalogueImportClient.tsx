"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardPaste, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  parseCatalogueText,
  type CatalogueTextParseResult,
  type ImportedCatalogueItem,
} from "@/lib/catalogue-import";

interface Props {
  existingCategoryNames: string[];
}

function formatPrice(price: number | null, priceOnRequest: boolean): string {
  if (priceOnRequest && (!price || price <= 0)) return "Price on request";
  if (price == null || price <= 0) return "No price";
  return `Rs. ${new Intl.NumberFormat("en-IN").format(price)}`;
}

export default function CatalogueImportClient({ existingCategoryNames }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [source, setSource] = useState("");
  const [result, setResult] = useState<CatalogueTextParseResult | null>(null);
  const [saveAsDraft, setSaveAsDraft] = useState(true);
  const [saving, setSaving] = useState(false);

  const review = () => setResult(parseCatalogueText(source));

  const importItems = async () => {
    if (!result || result.errors.length > 0 || result.items.length === 0) return;
    setSaving(true);
    try {
      const items: ImportedCatalogueItem[] = result.items.map((item) => ({
        ...item,
        isDraft: saveAsDraft || item.isDraft,
        isAvailable: saveAsDraft ? false : item.isAvailable,
      }));
      const response = await fetch("/api/admin/menu/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categories: result.categories, items, saveAsDraft }),
      });
      const body = await response.json();
      if (!response.ok) {
        toast({
          title: "Catalogue import failed",
          description: typeof body.error === "string" ? body.error : JSON.stringify(body.error),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Catalogue imported",
        description: `${body.itemsCreated} item${body.itemsCreated === 1 ? "" : "s"} added; ${body.categoriesCreated} categor${body.categoriesCreated === 1 ? "y" : "ies"} created; ${body.itemsSkipped} duplicate${body.itemsSkipped === 1 ? "" : "s"} skipped. ${saveAsDraft ? "Items are saved as drafts." : ""}`,
        variant: "success",
      });
      router.push("/admin/menu");
      router.refresh();
    } catch (error) {
      toast({
        title: "Catalogue import failed",
        description: error instanceof Error ? error.message : "The request could not be completed. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const categoryExists = (name: string) =>
    existingCategoryNames.some((existing) =>
      existing.trim().replace(/\s+/g, " ").toLocaleLowerCase() === name.trim().replace(/\s+/g, " ").toLocaleLowerCase()
    );

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href="/admin/menu" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back to catalogue
        </Link>
        <h1 className="mt-4 text-2xl font-bold text-foreground">Paste catalogue details</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Paste the structured categories and item details. We’ll parse them into a reviewable catalogue before anything is saved.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardPaste className="h-4 w-4 text-primary" />
            Catalogue text
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setResult(null);
            }}
            placeholder={`## Create catalogue categories
1. WOODEN HANDICRAFTS
Hand-carved decor and traditional Nepali craft.

## Add catalogue items
Category 1: WOODEN HANDICRAFTS
Item 1: Handcrafted Wooden Buddha Statue
Category | WOODEN HANDICRAFTS
Name | Handcrafted Wooden Buddha Statue
Description | Hand-carved from natural wood.
Price | Rs. 2,500
Variants | Small – Rs. 1,500; Large – Rs. 4,000
Photo URL | https://example.com/product.jpg`}
            rows={14}
            className="font-mono text-xs leading-6"
            aria-label="Paste structured catalogue text"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              Supports category descriptions, item fields, variants, prices, and photo URLs. Limit: 30 categories and 100 items per import.
            </p>
            <Button type="button" onClick={review} disabled={!source.trim()}>
              Review pasted text
            </Button>
          </div>
        </CardContent>
      </Card>

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Import preview</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {result.errors.length > 0 && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                <p className="font-medium text-destructive">Fix these before importing</p>
                <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-destructive">
                  {result.errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}
                </ul>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-muted p-3">
                <p className="text-lg font-semibold text-foreground">{result.categories.length}</p>
                <p className="text-xs text-muted-foreground">Categories ({result.categories.filter((category) => !categoryExists(category.name)).length} new)</p>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-lg font-semibold text-foreground">{result.items.length}</p>
                <p className="text-xs text-muted-foreground">Items to review</p>
              </div>
            </div>

            <div className="space-y-3">
              {result.categories.map((category) => {
                const categoryItems = result.items.filter(
                  (item) => item.categoryName.trim().toLocaleLowerCase() === category.name.trim().toLocaleLowerCase()
                );
                return (
                  <section key={category.name} className="overflow-hidden rounded-xl border border-border">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/60 px-4 py-3">
                      <div>
                        <h2 className="font-semibold text-foreground">{category.name}</h2>
                        {category.description && <p className="mt-0.5 text-xs text-muted-foreground">{category.description}</p>}
                      </div>
                      <span className="text-xs text-muted-foreground">{categoryExists(category.name) ? "Existing category" : "New category"}</span>
                    </div>
                    <div className="divide-y divide-border">
                      {categoryItems.map((item, index) => (
                        <div key={`${item.name}-${index}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                          <div className="min-w-0 flex-1">
                            <p className="font-medium text-foreground">{item.name}</p>
                            {item.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.description}</p>}
                            {item.variants.length > 0 && (
                              <p className="mt-1 text-xs text-muted-foreground">
                                {item.variants.length} variant{item.variants.length === 1 ? "" : "s"}: {item.variants.map((variant) => `${variant.name} (${formatPrice(variant.price, false)})`).join(", ")}
                              </p>
                            )}
                          </div>
                          <div className="text-right text-sm font-medium text-foreground">
                            {formatPrice(item.price, item.priceOnRequest)}
                            <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                              {item.imageUrl ? "Photo link supplied" : "No photo link"}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              })}
            </div>

            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
              <p className="font-medium text-foreground">Review prices and photo links before publishing</p>
              <p className="mt-1 text-xs text-muted-foreground">
                External photo links may expire or block hotlinking. Imported items are drafts by default and won’t appear to customers until you publish them.
              </p>
              <label className="mt-4 flex cursor-pointer items-center justify-between gap-4">
                <span className="font-medium text-foreground">Save imported items as drafts</span>
                <Switch checked={saveAsDraft} onCheckedChange={setSaveAsDraft} aria-label="Save imported items as drafts" />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Link href="/admin/menu"><Button variant="outline" type="button">Cancel</Button></Link>
              <Button
                type="button"
                onClick={importItems}
                disabled={saving || result.errors.length > 0 || result.items.length === 0}
              >
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                Import {result.items.length} item{result.items.length === 1 ? "" : "s"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
