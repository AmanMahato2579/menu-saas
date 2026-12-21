"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ClipboardPaste, Copy, FileText, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  CATALOGUE_IMPORT_TEMPLATE,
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
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedFormat, setCopiedFormat] = useState(false);
  const [showFormat, setShowFormat] = useState(true);

  const review = () => setResult(parseCatalogueText(source));

  const copyFormat = async () => {
    try {
      await navigator.clipboard.writeText(CATALOGUE_IMPORT_TEMPLATE);
      setCopiedFormat(true);
      toast({ title: "Format copied", description: "Paste it anywhere, fill in your items, then paste back below.", variant: "success" });
      setTimeout(() => setCopiedFormat(false), 2000);
    } catch {
      toast({ title: "Could not copy format", description: "Select and copy the template text manually.", variant: "destructive" });
    }
  };

  const insertExample = () => {
    setSource(CATALOGUE_IMPORT_TEMPLATE);
    setResult(null);
    toast({ title: "Template inserted", description: "Replace the example lines with your own items and review.", variant: "success" });
  };

  const importItems = async () => {
    if (!result || result.errors.length > 0 || result.items.length === 0) return;
    setSaving(true);
    try {
      const items: ImportedCatalogueItem[] = result.items.map((item) => ({
        ...item,
        isDraft: saveAsDraft ? true : item.isDraft,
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
        title: saveAsDraft ? "Drafts imported" : "Catalogue published",
        description: `${body.itemsCreated} item${body.itemsCreated === 1 ? "" : "s"} added; ${body.categoriesCreated} categor${body.categoriesCreated === 1 ? "y" : "ies"} created; ${body.itemsSkipped} duplicate${body.itemsSkipped === 1 ? "" : "s"} skipped.${saveAsDraft ? " Saved as drafts." : " Visible to customers right away."}`,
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
        <h1 className="mt-4 text-2xl font-bold text-foreground">Bulk paste catalogue</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Copy the format below, fill in your products or listings, paste them back, and import directly into your live catalogue.
        </p>
      </div>

      {/* Copyable format template */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <FileText className="h-4 w-4 text-primary" />
              Copy format template
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={copyFormat}>
                {copiedFormat ? <Check className="mr-1.5 h-3.5 w-3.5 text-success" /> : <Copy className="mr-1.5 h-3.5 w-3.5" />}
                {copiedFormat ? "Copied" : "Copy format"}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={insertExample}>
                Insert example
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowFormat((v) => !v)}>
                {showFormat ? "Hide" : "Show"}
              </Button>
            </div>
          </div>
        </CardHeader>
        {showFormat && (
          <CardContent className="space-y-2 pt-0">
            <p className="text-xs text-muted-foreground">
              Listing types: <strong>Product</strong>, <strong>Package</strong>, <strong>Experience</strong>, <strong>Facility</strong>, or <strong>Information</strong>. Optional lines can be removed if not needed.
            </p>
            <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/60 p-4 font-mono text-xs leading-6 text-foreground whitespace-pre-wrap select-all">
              {CATALOGUE_IMPORT_TEMPLATE}
            </pre>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardPaste className="h-4 w-4 text-primary" />
            Paste your catalogue text
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <Textarea
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setResult(null);
            }}
            placeholder={CATALOGUE_IMPORT_TEMPLATE}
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
                <p className="text-xs text-muted-foreground">Items ready to import</p>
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

            <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm">
              <label className="flex cursor-pointer items-center justify-between gap-4">
                <div>
                  <span className="font-medium text-foreground">Save as drafts instead of publishing right away</span>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {saveAsDraft
                      ? "Imported items will be hidden until you publish them."
                      : "Items will go live immediately and appear to customers right away."}
                  </p>
                </div>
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
                {saveAsDraft ? "Save" : "Publish"} {result.items.length} item{result.items.length === 1 ? "" : "s"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
