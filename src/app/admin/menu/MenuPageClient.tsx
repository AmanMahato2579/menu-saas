"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { Pencil, Trash2, Flame, StickyNote, ChevronDown, ChevronRight, GripVertical, Power, QrCode, ExternalLink, Send, CalendarCheck, Loader2 } from "lucide-react";
import ServiceThumb from "@/components/admin/ServiceThumb";
import { minutesLabel, typeLabel } from "@/app/admin/bookings/services/service-utils";
import { t } from "@/lib/i18n";

interface Variant {
  id: string;
  name: string;
  price: string;
  isAvailable: boolean;
  _count?: { orderItems: number };
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  catalogueType?: string;
  referenceCode?: string | null;
  unitLabel?: string | null;
  specifications?: string | null;
  isFeatured?: boolean;
  priceOnRequest?: boolean;
  isDraft?: boolean;
  price: string;
  imageUrl: string | null;
  isAvailable: boolean;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  discountPercent: number;
  foodType: string | null;
  variants?: Variant[];
  _count?: { orderItems: number };
}

interface Category {
  id: string;
  name: string;
  isActive: boolean;
  menuItems: MenuItem[];
}

interface BookableServicePlan {
  id: string;
  name: string;
  durationMinutes: number;
  price: string;
  isActive: boolean;
}

interface BookableService {
  id: string;
  name: string;
  type: "ROOM" | "POOL" | "TABLE_GAME" | "ADVENTURE" | "OTHER";
  description: string | null;
  price: string;
  imageUrl: string | null;
  capacity: number;
  venueCount: number;
  slotDurationMinutes: number;
  openingMinutes: number;
  closingMinutes: number;
  isBookable: boolean;
  isActive: boolean;
  plans?: BookableServicePlan[];
  _count?: { bookings: number };
}

interface Props {
  categories: Category[];
  bookableServices?: BookableService[];
  bookingsEnabled?: boolean;
  accountType: string;
  currency?: string;
  slug?: string;
  language?: string;
  sectionOrder?: string;
}

type DragKind = "category" | "item" | "variant";

interface DragState {
  kind: DragKind;
  id: string;
  /** categoryId for items, itemId for variants */
  parentId?: string;
  name: string;
}

interface OverState {
  id: string;
  before: boolean;
}

function normalizeCatalogueSections(value: string): Array<"BOOKABLE_SERVICES" | "CATALOGUE"> {
  const parts = value.split(",");
  const order: Array<"BOOKABLE_SERVICES" | "CATALOGUE"> = [];
  for (const part of parts) {
    if ((part === "BOOKABLE_SERVICES" || part === "CATALOGUE") && !order.includes(part)) order.push(part);
  }
  for (const section of ["BOOKABLE_SERVICES", "CATALOGUE"] as const) {
    if (!order.includes(section)) order.push(section);
  }
  return order;
}

/** Move `sourceId` to sit immediately before/after `targetId` in `list`. */
function reorderList<T>(list: T[], getId: (x: T) => string, sourceId: string, targetId: string, before: boolean): T[] {
  const ids = list.map(getId);
  const s = ids.indexOf(sourceId);
  const t = ids.indexOf(targetId);
  if (s < 0 || t < 0 || s === t) return list;
  let pos = before ? t : t + 1;
  if (s < pos) pos -= 1;
  const next = [...list];
  const [moved] = next.splice(s, 1);
  next.splice(pos, 0, moved);
  return next;
}

function DropLine({ show, before }: { show: boolean; before: boolean }) {
  if (!show) return null;
  return (
    <div
      className={`pointer-events-none absolute inset-x-2 h-0.5 rounded-full bg-primary shadow-sm ${
        before ? "top-0" : "bottom-0"
      }`}
    />
  );
}

export default function MenuPageClient({
  categories,
  bookableServices = [],
  bookingsEnabled = false,
  accountType,
  currency = "Rs.",
  slug = "",
  language = "EN",
  sectionOrder = "BOOKABLE_SERVICES,CATALOGUE",
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [, startTransition] = useTransition();
  const [cats, setCats] = useState<Category[]>(categories);
  const [services, setServices] = useState<BookableService[]>(bookableServices);
  const [view, setView] = useState<"all" | "items" | "services" | "availability">("all");
  const [publishingAll, setPublishingAll] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [servicesExpanded, setServicesExpanded] = useState(true);
  const [catalogueSections, setCatalogueSections] = useState<Array<"BOOKABLE_SERVICES" | "CATALOGUE">>(
    normalizeCatalogueSections(sectionOrder)
  );
  const [draggedSection, setDraggedSection] = useState<"BOOKABLE_SERVICES" | "CATALOGUE" | null>(null);
  const [savingSections, setSavingSections] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(
    Object.fromEntries(categories.map((c) => [c.id, true]))
  );

  // Keep local ordering/availability in sync with fresh server data (after
  // router.refresh()) using the "adjust state during render" pattern, so the
  // list reflects persisted changes without forcing the user to reload.
  const [prevCategories, setPrevCategories] = useState(categories);
  if (prevCategories !== categories) {
    setPrevCategories(categories);
    setCats(categories);
  }
  const [prevServices, setPrevServices] = useState(bookableServices);
  if (prevServices !== bookableServices) {
    setPrevServices(bookableServices);
    setServices(bookableServices);
  }

  // ─── Drag & drop state (pointer-based: mouse + touch) ──────────────────────
  const [drag, setDrag] = useState<DragState | null>(null);
  const [over, setOver] = useState<OverState | null>(null);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(null);

  const rowName = (kind: DragKind, parentId: string | undefined, id: string): string => {
    if (kind === "category") return cats.find((c) => c.id === id)?.name ?? "Item";
    if (kind === "item")
      return cats.find((c) => c.id === parentId)?.menuItems.find((i) => i.id === id)?.name ?? "Item";
    return (
      cats
        .flatMap((c) => c.menuItems)
        .find((i) => i.id === parentId)
        ?.variants?.find((v) => v.id === id)?.name ?? "Item"
    );
  };

  const startDrag = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.preventDefault();
    const t = e.currentTarget;
    const kind = t.getAttribute("data-grip-kind") as DragKind | null;
    const id = t.getAttribute("data-grip-id") ?? "";
    if (!kind || !id) return;
    const parentId = t.getAttribute("data-grip-parent") ?? undefined;
    try {
      t.setPointerCapture(e.pointerId);
    } catch {
      /* ignore capture errors */
    }
    setDrag({ kind, id, parentId, name: rowName(kind, parentId, id) });
    setOver(null);
    setGhostPos({ x: e.clientX, y: e.clientY });
  };

  /** Find the nearest row of the dragged kind under the pointer. */
  const findHoveredRow = (kind: DragKind, x: number, y: number): HTMLElement | null => {
    const el = document.elementFromPoint(x, y);
    if (!(el instanceof Element)) return null;
    let cur: Element | null = el;
    while (cur instanceof Element) {
      if (cur.getAttribute("data-row-kind") === kind) return cur as HTMLElement;
      cur = cur.parentElement;
    }
    return null;
  };

  const moveDrag = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (!drag) return;
    setGhostPos({ x: e.clientX, y: e.clientY });
    const row = findHoveredRow(drag.kind, e.clientX, e.clientY);
    if (!row) {
      setOver(null);
      return;
    }
    const rowId = row.getAttribute("data-row-id") ?? "";
    const rowParent = row.getAttribute("data-row-parent") ?? undefined;
    if (!rowId || (drag.parentId && rowParent !== drag.parentId)) {
      setOver(null);
      return;
    }
    const rect = row.getBoundingClientRect();
    const before = e.clientY < rect.top + rect.height / 2;
    setOver({ id: rowId, before });
  };

  const endDrag = () => {
    const current = drag;
    const drop = over;
    setDrag(null);
    setOver(null);
    setGhostPos(null);
    if (!current || !drop || drop.id === current.id) return;

    if (current.kind === "category") {
      const next = reorderList(cats, (c) => c.id, current.id, drop.id, drop.before);
      if (next !== cats) {
        setCats(next);
        persistCategoryOrder(next);
      }
    } else if (current.kind === "item") {
      const category = cats.find((c) => c.id === current.parentId);
      if (!category) return;
      const next = reorderList(category.menuItems, (i) => i.id, current.id, drop.id, drop.before);
      if (next !== category.menuItems) {
        setCats((prev) => prev.map((c) => (c.id === category.id ? { ...c, menuItems: next } : c)));
        persistItemOrder(category.id, next);
      }
    } else if (current.kind === "variant") {
      const catOfItem = cats.find((c) => c.menuItems.some((i) => i.id === current.parentId));
      const categoryId = catOfItem?.id;
      const item = catOfItem?.menuItems.find((i) => i.id === current.parentId);
      const variants = item?.variants ?? [];
      const next = reorderList(variants, (v) => v.id, current.id, drop.id, drop.before);
      if (item && categoryId && next !== variants) {
        const catId = categoryId;
        const itemId = item.id;
        setCats((prev) =>
          prev.map((c) =>
            c.id === catId
              ? { ...c, menuItems: c.menuItems.map((i) => (i.id === itemId ? { ...i, variants: next } : i)) }
              : c
          )
        );
        persistVariantOrder(item.id, next);
      }
    }
  };

  const cancelDrag = () => {
    setDrag(null);
    setOver(null);
    setGhostPos(null);
  };

  // ─── Availability ─────────────────────────────────────────────────────────

  const toggleAvailability = async (itemId: string, current: boolean) => {
    const next = !current;
    setCats((prev) =>
      prev.map((c) => ({
        ...c,
        menuItems: c.menuItems.map((i) => (i.id === itemId ? { ...i, isAvailable: next } : i)),
      }))
    );
    const res = await fetch(`/api/admin/menu/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: next }),
    });
    if (res.ok) {
      toast({ title: next ? "Item marked available" : "Item marked unavailable", variant: "success" });
      startTransition(() => router.refresh());
    }
  };

  const toggleVariantAvailability = async (itemId: string, variantId: string, current: boolean) => {
    const next = !current;
    setCats((prev) =>
      prev.map((c) => ({
        ...c,
        menuItems: c.menuItems.map((i) =>
          i.id === itemId
            ? {
                ...i,
                variants: i.variants?.map((v) =>
                  v.id === variantId ? { ...v, isAvailable: next } : v
                ),
              }
            : i
        ),
      }))
    );
    const res = await fetch(`/api/admin/menu/items/${itemId}/variants/${variantId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: next }),
    });
    if (res.ok) {
      toast({ title: next ? "Variant marked available" : "Variant marked unavailable", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      toast({ title: "Error", variant: "destructive", description: "Could not update variant." });
    }
  };

  const draftItems = cats.flatMap((c) => c.menuItems.filter((i) => i.isDraft));

  const publishItem = async (itemId: string) => {
    setPublishingId(itemId);
    const res = await fetch(`/api/admin/menu/items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDraft: false, isAvailable: true }),
    });
    setPublishingId(null);
    if (res.ok) {
      setCats((prev) =>
        prev.map((c) => ({
          ...c,
          menuItems: c.menuItems.map((i) => (i.id === itemId ? { ...i, isDraft: false, isAvailable: true } : i)),
        }))
      );
      toast({ title: "Item published", description: "Visible to customers now.", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ title: "Could not publish", description: typeof err.error === "string" ? err.error : "Review item details first.", variant: "destructive" });
    }
  };

  const publishAllDrafts = async () => {
    if (draftItems.length === 0) return;
    setPublishingAll(true);
    let published = 0;
    let failed = 0;
    await Promise.all(
      draftItems.map(async (item) => {
        const res = await fetch(`/api/admin/menu/items/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isDraft: false, isAvailable: true }),
        });
        if (res.ok) published += 1;
        else failed += 1;
      })
    );
    setPublishingAll(false);
    toast({
      title: published > 0 ? `Published ${published} item${published === 1 ? "" : "s"}` : "No drafts published",
      description: failed > 0 ? `${failed} item${failed === 1 ? "" : "s"} need manual review first.` : "All items are now live.",
      variant: failed > 0 && published === 0 ? "destructive" : "success",
    });
    startTransition(() => router.refresh());
  };

  const toggleServiceAvailability = async (service: BookableService) => {
    const next = !service.isActive;
    setServices((prev) => prev.map((s) => (s.id === service.id ? { ...s, isActive: next } : s)));
    const res = await fetch(`/api/admin/booking-services/${service.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: next }),
    });
    if (res.ok) {
      toast({
        title: next ? "Service visible to customers" : "Service hidden from customers",
        variant: "success",
      });
      startTransition(() => router.refresh());
    } else {
      setServices((prev) => prev.map((s) => (s.id === service.id ? { ...s, isActive: service.isActive } : s)));
      toast({ title: "Error", variant: "destructive", description: "Could not update service." });
    }
  };

  const deleteService = async (service: BookableService) => {
    if (!confirm(`Delete "${service.name}"?`)) return;
    const res = await fetch(`/api/admin/booking-services/${service.id}`, { method: "DELETE" });
    if (res.ok) {
      setServices((prev) => prev.filter((s) => s.id !== service.id));
      toast({ title: "Service deleted", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ title: "Could not delete service", variant: "destructive", description: err.error });
    }
  };

  const deleteItem = async (item: MenuItem) => {
    if (!confirm(`Delete "${item.name}"?`)) return;
    const res = await fetch(`/api/admin/menu/items/${item.id}`, { method: "DELETE" });
    if (res.ok) {
      toast({ title: "Item deleted", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json().catch(() => ({}));
      toast({
        title: "Could not delete item",
        variant: "destructive",
        description: typeof err.error === "string" ? err.error : "Please try again.",
      });
    }
  };

  // ─── Persistence ──────────────────────────────────────────────────────────

  const persistCategoryOrder = async (ordered: Category[]) => {
    const res = await fetch("/api/admin/menu/categories/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: ordered.map((c) => c.id) }),
    });
    if (!res.ok) {
      setCats(categories);
      toast({ title: "Error", variant: "destructive", description: "Could not save category order." });
      return;
    }
    toast({ title: "Category order saved", variant: "success" });
    startTransition(() => router.refresh());
  };

  const persistItemOrder = async (categoryId: string, ordered: MenuItem[]) => {
    const res = await fetch("/api/admin/menu/items/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ categoryId, order: ordered.map((i) => i.id) }),
    });
    if (!res.ok) {
      setCats(categories);
      toast({ title: "Error", variant: "destructive", description: "Could not save item order." });
      return;
    }
    toast({ title: "Item order saved", variant: "success" });
    startTransition(() => router.refresh());
  };

  const persistVariantOrder = async (itemId: string, ordered: Variant[]) => {
    const res = await fetch(`/api/admin/menu/items/${itemId}/variants/reorder`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: ordered.map((v) => v.id) }),
    });
    if (!res.ok) {
      setCats(categories);
      toast({ title: "Error", variant: "destructive", description: "Could not save variant order." });
      return;
    }
    toast({ title: "Variant order saved", variant: "success" });
    startTransition(() => router.refresh());
  };

  const toggleExpand = (id: string) => setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));

  if (cats.length === 0 && (!bookingsEnabled || services.length === 0)) {
    return (
      <Card className="border-dashed">
        <CardContent className="py-16 text-center">
          <p className="text-muted-foreground text-lg font-medium">Your catalogue is empty</p>
          <p className="text-muted-foreground text-sm mt-1">
            {bookingsEnabled
              ? "Start by creating a category for items or adding a bookable service."
              : "Start by creating a category, then add items. Drag categories to reorder them."}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/admin/menu/categories">
              <Button className="bg-primary text-primary-foreground hover:bg-primary/90">
                Create Category
              </Button>
            </Link>
            {bookingsEnabled && (
              <Link href="/admin/bookings/services?new=1">
                <Button variant="outline">+ Bookable Service</Button>
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const saveSectionOrder = async (order: Array<"BOOKABLE_SERVICES" | "CATALOGUE">) => {
    setSavingSections(true);
    try {
      const res = await fetch("/api/admin/catalogue/sections/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order }),
      });
      if (!res.ok) throw new Error("Failed to save section order");
      toast({ title: "Catalogue section order saved" });
      router.refresh();
    } catch {
      toast({ title: "Could not save catalogue section order", variant: "destructive" });
    } finally {
      setSavingSections(false);
    }
  };

  const moveSection = (source: "BOOKABLE_SERVICES" | "CATALOGUE", target: "BOOKABLE_SERVICES" | "CATALOGUE") => {
    if (source === target) return;
    const next = [...catalogueSections];
    const from = next.indexOf(source);
    const to = next.indexOf(target);
    next.splice(from, 1);
    next.splice(to, 0, source);
    setCatalogueSections(next);
    void saveSectionOrder(next);
  };

  const gripProps = (kind: DragKind, id: string, parentId?: string) => ({
    className:
      "cursor-grab active:cursor-grabbing text-muted-foreground hover:text-primary-text transition-colors touch-none select-none",
    title: "Drag to reorder",
    "data-grip-kind": kind,
    "data-grip-id": id,
    ...(parentId ? { "data-grip-parent": parentId } : {}),
    onPointerDown: startDrag,
    onPointerMove: moveDrag,
    onPointerUp: endDrag,
    onPointerCancel: cancelDrag,
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    onClick: (e: React.MouseEvent) => e.stopPropagation(),
  });

  const showServicesSection = bookingsEnabled && (view === "all" || view === "services");
  const showItemsSection = view === "all" || view === "items";

  return (
    <div className="space-y-4">
      {/* Quick publish bar for any remaining drafts */}
      {draftItems.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm">
          <p className="font-medium text-foreground">
            {draftItems.length} draft item{draftItems.length === 1 ? "" : "s"} hidden from customers
          </p>
          <Button size="sm" onClick={publishAllDrafts} disabled={publishingAll}>
            {publishingAll ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Send className="w-3.5 h-3.5 mr-1.5" />}
            Publish all drafts
          </Button>
        </div>
      )}

      {/* View toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-lg border border-border bg-card p-0.5">
          <button
            onClick={() => setView("all")}
            className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            All ({cats.reduce((n, c) => n + c.menuItems.length, 0) + (bookingsEnabled ? services.length : 0)})
          </button>
          <button
            onClick={() => setView("items")}
            className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === "items" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            Items ({cats.reduce((n, c) => n + c.menuItems.length, 0)})
          </button>
          {bookingsEnabled && (
            <button
              onClick={() => setView("services")}
              className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === "services" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <CalendarCheck className="inline w-3.5 h-3.5 mr-1" />
              Bookable Services ({services.length})
            </button>
          )}
          <button
            onClick={() => setView("availability")}
            className={`px-3.5 py-1.5 rounded-md text-sm font-medium transition-colors ${
              view === "availability" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
            }`}
          >
            <Power className="inline w-3.5 h-3.5 mr-1" />
            Availability
          </button>
        </div>
        <span className="text-xs text-muted-foreground">
          {view === "availability"
            ? "On/Off for items, variants & bookable services"
            : "Drag to reorder · toggle availability"}
        </span>
      </div>

      {view === "all" && bookingsEnabled && (
        <Card className="p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-foreground">Customer section order</p>
              <p className="text-xs text-muted-foreground">Drag the two sections to change which one customers see first.</p>
            </div>
            {savingSections && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {catalogueSections.map((section) => (
              <div
                key={section}
                draggable
                onDragStart={() => setDraggedSection(section)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => draggedSection && moveSection(draggedSection, section)}
                onDragEnd={() => setDraggedSection(null)}
                className="flex cursor-grab items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-sm font-medium active:cursor-grabbing"
              >
                <GripVertical className="w-4 h-4 text-muted-foreground" />
                {section === "BOOKABLE_SERVICES" ? "Bookable Services" : "Catalogue"}
              </div>
            ))}
          </div>
        </Card>
      )}

      {view === "availability" ? (
        <AvailabilityView
          categories={cats}
          bookableServices={bookingsEnabled ? services : []}
          currency={currency}
          onToggleItem={toggleAvailability}
          onToggleVariant={toggleVariantAvailability}
          onToggleService={toggleServiceAvailability}
        />
      ) : (
        <div className="space-y-4">
          {showServicesSection && (
            <Card className="overflow-hidden border-primary/20">
              <CardHeader
                className="py-3 cursor-pointer hover:bg-muted/40 transition-colors"
                onClick={() => setServicesExpanded((v) => !v)}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {servicesExpanded ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                    <CalendarCheck className="w-4 h-4 text-primary-text" />
                    <CardTitle className="text-base">{t(language, "Bookable Services", "बुक हुने सेवाहरू")}</CardTitle>
                    <Badge variant="secondary">{services.length}</Badge>
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {slug && (
                      <Link href={`/r/${slug}/book`} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="ghost" className="text-xs">
                          <ExternalLink className="w-3.5 h-3.5 mr-1" /> Preview
                        </Button>
                      </Link>
                    )}
                    <Link href="/admin/bookings/services?new=1">
                      <Button size="sm" variant="outline" className="text-xs">
                        + Add Service
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardHeader>
              {servicesExpanded && (
                <CardContent className="p-0 border-t">
                  {services.length === 0 ? (
                    <div className="py-8 text-center text-muted-foreground text-sm">
                      No bookable services yet.{" "}
                      <Link href="/admin/bookings/services?new=1" className="text-primary-text underline font-medium">
                        Add your first service
                      </Link>{" "}
                      so customers can see and book it here.
                    </div>
                  ) : (
                    <div className="divide-y">
                      {services.map((service) => {
                        const canDelete = !service._count || service._count.bookings === 0;
                        const planCount = (service.plans ?? []).filter((p) => p.isActive).length;
                        return (
                          <div
                            key={service.id}
                            className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 hover:bg-muted/40 transition-colors sm:flex-nowrap sm:gap-4 sm:px-6"
                          >
                            <Link href={`/admin/bookings/services/${service.id}`} className="shrink-0">
                              <ServiceThumb name={service.name} type={service.type} imageUrl={service.imageUrl} />
                            </Link>
                            <Link href={`/admin/bookings/services/${service.id}`} className="flex-1 min-w-0 basis-full sm:basis-auto group">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium text-foreground text-sm group-hover:text-primary-text">{service.name}</p>
                                <Badge variant="secondary" className="text-[10px]">
                                  {typeLabel(service.type, language)}
                                </Badge>
                                <Badge variant="outline" className="text-[10px]">
                                  {service.isBookable ? "Bookable" : "Info only"}
                                </Badge>
                              </div>
                              {service.description && (
                                <p className="text-xs text-muted-foreground truncate mt-0.5">{service.description}</p>
                              )}
                              <p className="text-[11px] text-muted-foreground mt-1">
                                {service.capacity} guests · {Math.round(service.slotDurationMinutes / 60)}h slot · {minutesLabel(service.openingMinutes)}–{minutesLabel(service.closingMinutes)}
                                {planCount > 0 ? ` · ${planCount} plan${planCount === 1 ? "" : "s"}` : ""}
                              </p>
                            </Link>
                            <p className="font-semibold text-foreground text-sm shrink-0">
                              {formatCurrency(Number(service.price), currency)}
                            </p>
                            <button
                              onClick={() => toggleServiceAvailability(service)}
                              className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors shrink-0 ${
                                service.isActive
                                  ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0] dark:bg-[#0F3320] dark:text-[#4ADE80] dark:hover:bg-[#14532d]"
                                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                              }`}
                            >
                              {service.isActive ? "Available" : "Hidden"}
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              <Link
                                href={`/admin/bookings?tab=qr&service=${service.id}`}
                                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title="QR code"
                              >
                                <QrCode className="w-4 h-4" />
                              </Link>
                              <Link
                                href={`/admin/bookings/services/${service.id}`}
                                className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                                title="Edit service"
                              >
                                <Pencil className="w-4 h-4" />
                              </Link>
                              <button
                                onClick={() => deleteService(service)}
                                disabled={!canDelete}
                                className="p-1.5 rounded-md hover:bg-[#FEE2E2] text-muted-foreground hover:text-[#DC2626] transition-colors disabled:opacity-40"
                                title={canDelete ? "Delete service" : "Has bookings — hide instead"}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          )}

          {showItemsSection && cats.map((category) => {
            const catOver =
              over && drag?.kind === "category" && over.id === category.id ? over : null;
            return (
              <Card
                key={category.id}
                data-row-kind="category"
                data-row-id={category.id}
                className={`relative overflow-hidden ${
                  catOver ? "ring-2 ring-orange-400" : ""
                }`}
              >
                <CardHeader
                  className="py-3 cursor-pointer hover:bg-muted/40 transition-colors"
                  onClick={() => toggleExpand(category.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span {...gripProps("category", category.id)}>
                        <GripVertical className="w-4 h-4" />
                      </span>
                      {expanded[category.id] ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                      <CardTitle className="text-base">{category.name}</CardTitle>
                      <Badge variant={category.isActive ? "success" : "secondary"}>
                        {category.isActive ? "Active" : "Inactive"}
                      </Badge>
                      <span className="text-sm text-muted-foreground">
                        {category.menuItems.length} items
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/menu/categories?edit=${category.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-muted-foreground hover:text-primary-text transition-colors"
                        title="Edit category"
                      >
                        <Pencil className="w-4 h-4" />
                      </Link>
                      <Link
                        href={`/admin/menu/items/new?categoryId=${category.id}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <Button size="sm" variant="outline" className="text-xs">
                          + Add Item
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardHeader>

                {expanded[category.id] && (
                  <CardContent className="p-0">
                    {category.menuItems.length === 0 ? (
                      <div className="py-8 text-center text-muted-foreground text-sm border-t">
                        No items in this category yet.
                      </div>
                    ) : (
                      <div className="border-t">
                        {category.menuItems.map((item) => {
                          const itemOver =
                          over && drag?.kind === "item" && over.id === item.id ? over : null;
                          const hasOrderHistory =
                            (item._count?.orderItems ?? 0) > 0 ||
                            (item.variants ?? []).some((v) => (v._count?.orderItems ?? 0) > 0);
                          return (
                            <div
                              key={item.id}
                              data-row-kind="item"
                              data-row-id={item.id}
                              data-row-parent={category.id}
                              className={`relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 hover:bg-muted/40/50 transition-colors border-b last:border-b-0 sm:flex-nowrap sm:gap-4 sm:px-6 ${
                                itemOver ? "bg-muted/70" : ""
                              }`}
                            >
                              <DropLine show={!!itemOver} before={itemOver?.before ?? false} />
                              {/* Drag handle */}
                              <span {...gripProps("item", item.id, category.id)}>
                                <GripVertical className="w-4 h-4" />
                              </span>

                              {/* Image */}
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="w-12 h-12 rounded-lg object-cover shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-muted flex items-center justify-center shrink-0 text-muted-foreground text-xl">
                                  {accountType === "RESTAURANT"
                                    ? "🍽️"
                                    : accountType === "BEAUTY_STUDIO"
                                      ? "✂️"
                                      : accountType === "HANDICRAFT"
                                        ? "🧵"
                                        : accountType === "POOL_HOUSE"
                                          ? "🍽️"
                                          : accountType === "RESORT"
                                            ? "🏨"
                                            : "📦"}
                                </div>
                              )}

                              {/* Info */}
                              <div className="flex-1 min-w-0 basis-full sm:basis-auto">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <p className="font-medium text-foreground text-sm">{item.name}</p>
                                  {item.hasSpicyOption && (
                                    <Flame className="w-3.5 h-3.5 text-red-400" />
                                  )}
                                  {item.hasNoteOption && (
                                    <StickyNote className="w-3.5 h-3.5 text-blue-400" />
                                  )}
                                  {accountType === "RESTAURANT" && <span
                                    className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                      item.foodType === "NON_VEG"
                                        ? "bg-[#FEE2E2] text-[#DC2626]"
                                        : item.foodType === "NONE"
                                        ? "bg-muted text-foreground"
                                        : "bg-[#DCFCE7] text-[#15803D]"
                                    }`}
                                  >
                                    {item.foodType === "NON_VEG"
                                      ? "🔴 Non-Veg"
                                      : item.foodType === "NONE"
                                      ? "⚪ Other"
                                      : "🟢 Veg"}
                                  </span>}
                                  {item.isFeatured && <Badge variant="secondary">Featured</Badge>}
                                  {item.isDraft && <Badge variant="warning">Draft</Badge>}
                                </div>
                                {item.description && (
                                  <p className="text-xs text-muted-foreground truncate">{item.description}</p>
                                )}
                                {(item.catalogueType && item.catalogueType !== "PRODUCT" || item.unitLabel || item.referenceCode) && (
                                  <p className="text-[11px] text-muted-foreground mt-1">
                                    {[item.catalogueType && item.catalogueType !== "PRODUCT" ? item.catalogueType.toLowerCase() : null, item.unitLabel, item.referenceCode ? `Ref ${item.referenceCode}` : null].filter(Boolean).join(" · ")}
                                  </p>
                                )}

                                {/* Variants (draggable, like items) */}
                                {item.variants && item.variants.length > 0 && (
                                  <div className="mt-2 flex flex-col gap-1">
                                    {item.variants.map((variant) => {
                                      const variantOver =
                                        over && drag?.kind === "variant" && over.id === variant.id ? over : null;
                                      return (
                                        <div
                                          key={variant.id}
                                          data-row-kind="variant"
                                          data-row-id={variant.id}
                                          data-row-parent={item.id}
                                          className={`relative flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border px-2 py-1 ${
                                            variant.isAvailable
                                              ? "border-[#BBF7D0] dark:border-[#1A5A35] bg-[#DCFCE7]/50 dark:bg-[#0F3320]/60"
                                              : "border-border bg-muted/40"
                                          } ${
                                            variantOver ? "ring-1 ring-orange-400 bg-muted/70" : ""
                                          }`}
                                        >
                                          <DropLine
                                            show={!!variantOver}
                                            before={variantOver?.before ?? false}
                                          />
                                          <span {...gripProps("variant", variant.id, item.id)}>
                                            <GripVertical className="w-3.5 h-3.5" />
                                          </span>
                                          <span className="text-xs font-medium text-foreground">
                                            {variant.name}
                                          </span>
                                          <span className="text-xs text-muted-foreground">
                                            {formatCurrency(variant.price)}
                                          </span>
                                          <button
                                            onClick={() =>
                                              toggleVariantAvailability(
                                                item.id,
                                                variant.id,
                                                variant.isAvailable
                                              )
                                            }
                                            title="Toggle variant availability"
                                            className={`ml-auto text-[10px] px-2 py-0.5 rounded-full font-medium border transition-colors ${
                                              variant.isAvailable
                                                ? "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0] hover:bg-[#BBF7D0] dark:bg-[#0F3320] dark:text-[#4ADE80] dark:border-[#1A5A35] dark:hover:bg-[#14532d]"
                                                : "bg-muted text-muted-foreground border-border hover:bg-muted"
                                            }`}
                                          >
                                            {variant.isAvailable ? "🟢" : "⚪"}
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>

                              {/* Price */}
                              <p className="font-semibold text-foreground text-sm shrink-0">
                                {item.priceOnRequest ? "Price on request" : formatCurrency(item.price)}{!item.priceOnRequest && item.unitLabel && <span className="ml-1 text-xs font-normal text-muted-foreground">{item.unitLabel}</span>}
                              </p>

                              {/* Available / Publish toggle */}
                              {item.isDraft ? (
                                <button
                                  onClick={() => publishItem(item.id)}
                                  disabled={publishingId === item.id}
                                  className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shrink-0 disabled:opacity-50"
                                >
                                  {publishingId === item.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                  Publish
                                </button>
                              ) : (
                                <button
                                  onClick={() => toggleAvailability(item.id, item.isAvailable)}
                                  className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors shrink-0 ${
                                    item.isAvailable
                                      ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0] dark:bg-[#0F3320] dark:text-[#4ADE80] dark:hover:bg-[#14532d]"
                                      : "bg-muted text-muted-foreground hover:bg-muted"
                                  }`}
                                >
                                  {item.isAvailable ? "Available" : "Unavailable"}
                                </button>
                              )}

                              {/* Actions */}
                              <div className="flex items-center gap-1 shrink-0">
                                <Link href={`/admin/menu/items/${item.id}/edit`}>
                                  <button className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-muted-foreground transition-colors">
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                </Link>
                                <button
                                  onClick={() => deleteItem(item)}
                                  disabled={hasOrderHistory}
                                  className="p-1.5 rounded-md hover:bg-[#FEE2E2] text-muted-foreground hover:text-[#DC2626] transition-colors disabled:opacity-40 disabled:hover:bg-transparent"
                                  title={hasOrderHistory ? "Has order history — mark unavailable instead" : "Delete item"}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                )}

                <DropLine show={!!catOver} before={catOver?.before ?? false} />
              </Card>
            );
          })}

          <p className="text-xs text-muted-foreground text-center">
            Drag the <GripVertical className="inline w-3.5 h-3.5" /> handle to reorder categories,
            items, and item variants.
          </p>
        </div>
      )}

      {/* Drag ghost */}
      {drag && ghostPos && (
        <div
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium px-3 py-1.5 shadow-lg"
          style={{ left: ghostPos.x, top: ghostPos.y }}
        >
          <GripVertical className="w-3.5 h-3.5" />
          <span>{drag.name}</span>
        </div>
      )}
    </div>
  );
}

interface AvailabilityViewProps {
  categories: Category[];
  bookableServices: BookableService[];
  currency: string;
  onToggleItem: (itemId: string, current: boolean) => void;
  onToggleVariant: (itemId: string, variantId: string, current: boolean) => void;
  onToggleService: (service: BookableService) => void;
}

function AvailabilityView({
  categories,
  bookableServices,
  currency,
  onToggleItem,
  onToggleVariant,
  onToggleService,
}: AvailabilityViewProps) {
  return (
    <div className="space-y-6">
      {bookableServices.length > 0 && (
        <Card className="overflow-hidden border-primary/20">
          <CardHeader className="py-3 px-5 bg-muted/40">
            <CardTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-primary-text" />
              Bookable Services
              <span className="ml-1 text-xs font-normal text-muted-foreground">
                {bookableServices.length} service{bookableServices.length === 1 ? "" : "s"}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 divide-y">
            {bookableServices.map((service) => (
              <div key={service.id} className="px-5 py-3 flex items-center gap-3">
                <p className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-foreground">{service.name}</span>
                  <span className="ml-2 text-xs text-muted-foreground">{formatCurrency(Number(service.price), currency)}</span>
                </p>
                <Switch
                  checked={service.isActive}
                  onCheckedChange={() => onToggleService(service)}
                  aria-label={`Toggle ${service.name}`}
                />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
      {categories.length === 0 && bookableServices.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center text-muted-foreground">
            No categories yet.
          </CardContent>
        </Card>
      ) : (
        categories.map((category) => (
          <Card key={category.id} className="overflow-hidden">
            <CardHeader className="py-3 px-5 bg-muted/40/80">
              <CardTitle className="text-sm font-semibold text-foreground">
                {category.name}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {category.menuItems.length} items
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {category.menuItems.length === 0 ? (
                <p className="py-6 text-center text-muted-foreground text-sm">No items.</p>
              ) : (
                <div className="divide-y">
                  {category.menuItems.map((item) => (
                    <div key={item.id} className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <p className="flex-1 min-w-0">
                          <span className="text-sm font-medium text-foreground">{item.name}</span>
                          {item.isDraft && <Badge className="ml-2" variant="warning">Draft</Badge>}
                          <span className="ml-2 text-xs text-muted-foreground">
                            {item.priceOnRequest ? "Price on request" : formatCurrency(item.price)}
                          </span>
                        </p>
                        <Switch
                          checked={item.isAvailable}
                          onCheckedChange={() => onToggleItem(item.id, item.isAvailable)}
                          aria-label={`Toggle ${item.name}`}
                        />
                      </div>

                      {item.variants && item.variants.length > 0 && (
                        <div className="mt-2 ml-4 space-y-1.5 border-l-2 border-border pl-4">
                          {item.variants.map((variant) => (
                            <div key={variant.id} className="flex items-center gap-3">
                              <p className="flex-1 min-w-0">
                                <span className="text-sm text-foreground">{variant.name}</span>
                                <span className="ml-2 text-xs text-muted-foreground">
                                  {formatCurrency(variant.price)}
                                </span>
                              </p>
                              <Switch
                                checked={variant.isAvailable}
                                onCheckedChange={() =>
                                  onToggleVariant(item.id, variant.id, variant.isAvailable)
                                }
                                aria-label={`Toggle ${item.name} - ${variant.name}`}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
