"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  ClipboardPaste,
  Copy,
  FileText,
  LayoutGrid,
  Loader2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { minutesLabel, typeLabel } from "@/app/admin/bookings/services/service-utils";
import {
  CATALOGUE_IMPORT_TEMPLATE,
  parseCatalogueText,
  type CatalogueTextParseResult,
  type ImportedCatalogueItem,
} from "@/lib/catalogue-import";
import {
  BOOKING_SERVICES_IMPORT_TEMPLATE,
  parseBookingServicesText,
  type BookingServicesTextParseResult,
} from "@/lib/booking-services-import";

interface Props {
  existingCategoryNames: string[];
  existingServiceNames?: string[];
  menuEnabled?: boolean;
  bookingsEnabled?: boolean;
  initialMode?: "menu" | "bookings";
  successHref?: string;
  backHref?: string;
}

type ImportMode = "menu" | "bookings";

function formatPrice(price: number | null, priceOnRequest: boolean): string {
  if (priceOnRequest && (!price || price <= 0)) return "Price on request";
  if (price == null || price <= 0) return "No price";
  return `Rs. ${new Intl.NumberFormat("en-IN").format(price)}`;
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function CopyFormatCard({
  title,
  description,
  template,
  onInsert,
}: {
  title: string;
  description: string;
  template: string;
  onInsert: () => void;
}) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [showFormat, setShowFormat] = useState(true);

  const copyFormat = async () => {
    try {
      await navigator.clipboard.writeText(template);
      setCopied(true);
      toast({
        title: "Format copied",
        description: "Paste it anywhere, fill in your details, then paste back below.",
        variant: "success",
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({
        title: "Could not copy format",
        description: "Select and copy the template text manually.",
        variant: "destructive",
      });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <FileText className="h-4 w-4 text-primary" />
            {title}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={copyFormat}>
              {copied ? (
                <Check className="mr-1.5 h-3.5 w-3.5 text-success" />
              ) : (
                <Copy className="mr-1.5 h-3.5 w-3.5" />
              )}
              {copied ? "Copied" : "Copy format"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={onInsert}>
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
          <p className="text-xs text-muted-foreground">{description}</p>
          <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-muted/60 p-4 font-mono text-xs leading-6 text-foreground whitespace-pre-wrap select-all">
            {template}
          </pre>
        </CardContent>
      )}
    </Card>
  );
}

export default function CatalogueImportClient({
  existingCategoryNames,
  existingServiceNames = [],
  menuEnabled = true,
  bookingsEnabled = false,
  initialMode = "menu",
  successHref = "/admin/menu",
  backHref = "/admin/menu",
}: Props) {
  const router = useRouter();
  const { toast } = useToast();

  const [mode, setMode] = useState<ImportMode>(
    initialMode === "bookings" || !menuEnabled ? "bookings" : "menu"
  );
  const [copiedActiveFormat, setCopiedActiveFormat] = useState(false);

  // Menu items state
  const [source, setSource] = useState("");
  const [result, setResult] = useState<CatalogueTextParseResult | null>(null);
  const [saveAsDraft, setSaveAsDraft] = useState(false);
  const [updateExistingItems, setUpdateExistingItems] = useState(true);
  const [savingItems, setSavingItems] = useState(false);

  // Bookable services state
  const [serviceSource, setServiceSource] = useState("");
  const [serviceResult, setServiceResult] = useState<BookingServicesTextParseResult | null>(null);
  const [updateExistingServices, setUpdateExistingServices] = useState(true);
  const [savingServices, setSavingServices] = useState(false);
  const menuPreviewRef = useRef<HTMLDivElement | null>(null);
  const servicesPreviewRef = useRef<HTMLDivElement | null>(null);

  // The previews render below the paste box, which can be off-screen on
  // shorter viewports. Bring them into view so clicking Review always shows a
  // visible result instead of looking like nothing happened.
  useEffect(() => {
    if (result) menuPreviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);
  useEffect(() => {
    if (serviceResult) servicesPreviewRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [serviceResult]);

  const activeMode: ImportMode = mode === "bookings" && bookingsEnabled ? "bookings" : "menu";
  const activeTemplate = activeMode === "menu" ? CATALOGUE_IMPORT_TEMPLATE : BOOKING_SERVICES_IMPORT_TEMPLATE;

  const copyActiveFormat = async () => {
    try {
      await navigator.clipboard.writeText(activeTemplate);
      setCopiedActiveFormat(true);
      toast({
        title: `${activeMode === "menu" ? "Menu" : "Bookable services"} format copied`,
        description: "Fill in your details and paste the text back below.",
        variant: "success",
      });
      setTimeout(() => setCopiedActiveFormat(false), 2000);
    } catch {
      toast({
        title: "Could not copy format",
        description: "Use the Copy format button in the template box instead.",
        variant: "destructive",
      });
    }
  };

  const categoryExists = (name: string) =>
    existingCategoryNames.some((existing) => normalizeName(existing) === normalizeName(name));

  const serviceExists = (name: string) =>
    existingServiceNames.some((existing) => normalizeName(existing) === normalizeName(name));

  const importItems = async () => {
    if (!result || result.errors.length > 0 || result.items.length === 0) return;
    setSavingItems(true);
    try {
      const items: ImportedCatalogueItem[] = result.items.map((item) => ({
        ...item,
        isDraft: saveAsDraft ? true : item.isDraft,
        isAvailable: saveAsDraft ? false : item.isAvailable,
      }));
      const response = await fetch("/api/admin/menu/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categories: result.categories,
          items,
          saveAsDraft,
          updateExisting: updateExistingItems,
        }),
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
        title: saveAsDraft ? "Drafts imported" : "Catalogue saved",
        description: `${body.itemsCreated} added, ${body.itemsUpdated ?? 0} updated; ${body.categoriesCreated} categor${body.categoriesCreated === 1 ? "y" : "ies"} created; ${body.itemsSkipped} skipped.${saveAsDraft ? " Saved as drafts." : ""}`,
        variant: "success",
      });
      router.push(successHref);
      router.refresh();
    } catch (error) {
      toast({
        title: "Catalogue import failed",
        description: error instanceof Error ? error.message : "The request could not be completed. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingItems(false);
    }
  };

  const importServices = async () => {
    if (!serviceResult || serviceResult.errors.length > 0 || serviceResult.services.length === 0) return;
    setSavingServices(true);
    try {
      const response = await fetch("/api/admin/booking-services/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          services: serviceResult.services,
          updateExisting: updateExistingServices,
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        toast({
          title: "Bookable services import failed",
          description: typeof body.error === "string" ? body.error : JSON.stringify(body.error),
          variant: "destructive",
        });
        return;
      }

      toast({
        title: "Bookable services saved",
        description: `${body.created} added, ${body.updated ?? 0} updated, ${body.skipped} skipped.`,
        variant: "success",
      });
      router.push(successHref);
      router.refresh();
    } catch (error) {
      toast({
        title: "Bookable services import failed",
        description: error instanceof Error ? error.message : "The request could not be completed. Please try again.",
        variant: "destructive",
      });
    } finally {
      setSavingServices(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <Link href={backHref} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          Back
        </Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Bulk paste catalogue</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Copy the format for the section you need, fill in your details, paste them back, and save directly to your catalogue.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={copyActiveFormat}>
            {copiedActiveFormat ? (
              <Check className="mr-1.5 h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="mr-1.5 h-3.5 w-3.5" />
            )}
            {copiedActiveFormat ? "Copied" : "Copy format"}
          </Button>
        </div>
      </div>

      {/* Separate imports for menu items and bookable services */}
      <div className="inline-flex flex-wrap rounded-lg border border-border bg-card p-0.5">
        {menuEnabled && (
          <button
            type="button"
            onClick={() => setMode("menu")}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeMode === "menu" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <LayoutGrid className="inline w-3.5 h-3.5 mr-1.5" />
            Menu Items
          </button>
        )}
        {bookingsEnabled && (
          <button
            type="button"
            onClick={() => setMode("bookings")}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
              activeMode === "bookings" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <CalendarCheck className="inline w-3.5 h-3.5 mr-1.5" />
            Bookable Services
          </button>
        )}
      </div>

      {activeMode === "menu" ? (
        <div className="space-y-6">
          <CopyFormatCard
            title="Copy menu items format"
            description="Listing types: Product, Package, Experience, Facility, or Information. Optional lines can be removed if not needed."
            template={CATALOGUE_IMPORT_TEMPLATE}
            onInsert={() => {
              setSource(CATALOGUE_IMPORT_TEMPLATE);
              setResult(null);
              toast({ title: "Template inserted", description: "Replace the example lines with your own items and review.", variant: "success" });
            }}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardPaste className="h-4 w-4 text-primary" />
                Paste your menu items text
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
                <Button type="button" onClick={() => setResult(parseCatalogueText(source))} disabled={!source.trim()}>
                  Review pasted text
                </Button>
              </div>
            </CardContent>
          </Card>

          {result && (
          <div ref={menuPreviewRef}>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Menu import preview</CardTitle>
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
                                <p className="font-medium text-foreground">
                                  {item.name}
                                  {updateExistingItems && existingCategoryNames.some((name) => normalizeName(name) === normalizeName(item.categoryName)) && (
                                    <span className="ml-2 text-[10px] font-normal text-muted-foreground">Will update if it already exists</span>
                                  )}
                                </p>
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

                <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4 text-sm">
                  <label className="flex cursor-pointer items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-foreground">Update existing items</span>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {updateExistingItems
                          ? "Matching items (same category and name) will be updated; new items are added."
                          : "Matching items will be skipped without changing them."}
                      </p>
                    </div>
                    <Switch checked={updateExistingItems} onCheckedChange={setUpdateExistingItems} aria-label="Update existing menu items" />
                  </label>
                  <label className="flex cursor-pointer items-center justify-between gap-4 border-t border-border pt-3">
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
                  <Link href={backHref}><Button variant="outline" type="button">Cancel</Button></Link>
                  <Button
                    type="button"
                    onClick={importItems}
                    disabled={savingItems || result.errors.length > 0 || result.items.length === 0}
                  >
                    {savingItems ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    {saveAsDraft ? "Save" : "Publish"} {result.items.length} item{result.items.length === 1 ? "" : "s"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          <CopyFormatCard
            title="Copy bookable services format"
            description="Types: Room, Pool, Table Game, Adventure, or Other. Duration accepts minutes or hours; times use HH:MM. Optional lines can be removed if not needed."
            template={BOOKING_SERVICES_IMPORT_TEMPLATE}
            onInsert={() => {
              setServiceSource(BOOKING_SERVICES_IMPORT_TEMPLATE);
              setServiceResult(null);
              toast({ title: "Template inserted", description: "Replace the example service with your own and review.", variant: "success" });
            }}
          />

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ClipboardPaste className="h-4 w-4 text-primary" />
                Paste your bookable services text
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Textarea
                value={serviceSource}
                onChange={(event) => {
                  setServiceSource(event.target.value);
                  setServiceResult(null);
                }}
                placeholder={BOOKING_SERVICES_IMPORT_TEMPLATE}
                rows={14}
                className="font-mono text-xs leading-6"
                aria-label="Paste structured bookable services text"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Supports service types, prices, capacity, venue count, duration, booking hours, and photo URLs. Limit: 100 services per import.
                </p>
                <Button
                  type="button"
                  onClick={() => setServiceResult(parseBookingServicesText(serviceSource))}
                  disabled={!serviceSource.trim()}
                >
                  Review pasted text
                </Button>
              </div>
            </CardContent>
          </Card>

          {serviceResult && (
          <div ref={servicesPreviewRef}>
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Bookable services import preview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {serviceResult.errors.length > 0 && (
                  <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                    <p className="font-medium text-destructive">Fix these before importing</p>
                    <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-destructive">
                      {serviceResult.errors.map((error, index) => <li key={`${index}-${error}`}>{error}</li>)}
                    </ul>
                  </div>
                )}

                <div className="rounded-lg bg-muted p-3">
                  <p className="text-lg font-semibold text-foreground">{serviceResult.services.length}</p>
                  <p className="text-xs text-muted-foreground">
                    Services ready to import ({serviceResult.services.filter((s) => !serviceExists(s.name)).length} new)
                  </p>
                </div>

                <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                  {serviceResult.services.map((service, index) => (
                    <div key={`${service.name}-${index}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground">
                          {service.name}
                          <span className="ml-2 text-[10px] font-normal text-muted-foreground">
                            {typeLabel(service.type, "EN")}
                            {serviceExists(service.name)
                              ? updateExistingServices
                                ? " · Will update"
                                : " · Exists (will skip)"
                              : " · New"}
                          </span>
                        </p>
                        {service.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{service.description}</p>}
                        <p className="mt-1 text-xs text-muted-foreground">
                          {service.capacity} guests · {service.venueCount} venue{service.venueCount === 1 ? "" : "s"} · {Math.round(service.slotDurationMinutes / 60)}h slot · {minutesLabel(service.openingMinutes)}–{minutesLabel(service.closingMinutes)}
                        </p>
                      </div>
                      <div className="text-right text-sm font-medium text-foreground">
                        {formatPrice(service.price, false)}
                        <p className="mt-0.5 text-xs font-normal text-muted-foreground">
                          {service.isBookable ? "Bookable" : "Info only"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm">
                  <label className="flex cursor-pointer items-center justify-between gap-4">
                    <div>
                      <span className="font-medium text-foreground">Update existing services</span>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {updateExistingServices
                          ? "Services with the same name will be updated; new services are added."
                          : "Services with the same name will be skipped without changing them."}
                      </p>
                    </div>
                    <Switch
                      checked={updateExistingServices}
                      onCheckedChange={setUpdateExistingServices}
                      aria-label="Update existing bookable services"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap justify-end gap-2">
                  <Link href={backHref}><Button variant="outline" type="button">Cancel</Button></Link>
                  <Button
                    type="button"
                    onClick={importServices}
                    disabled={savingServices || serviceResult.errors.length > 0 || serviceResult.services.length === 0}
                  >
                    {savingServices ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                    Save {serviceResult.services.length} service{serviceResult.services.length === 1 ? "" : "s"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
          )}
        </div>
      )}
    </div>
  );
}
