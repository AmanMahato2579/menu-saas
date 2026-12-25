"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import ServiceThumb from "@/components/admin/ServiceThumb";
import { DragGhost, usePointerReorder, type PointerDragState, type PointerOverState } from "@/hooks/use-pointer-reorder";
import { reorderList } from "@/lib/reorder";
import {
  BOOKING_SERVICES_IMPORT_TEMPLATE,
  parseBookingServicesText,
} from "@/lib/booking-services-import";
import {
  CalendarCheck,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  ExternalLink,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Pencil,
  Plus,
  Power,
  QrCode,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { minutesLabel, timeValueToMinutes, SERVICE_TYPES, typeLabel } from "./service-utils";

interface BookableServicePlan {
  id: string;
  name: string;
  durationMinutes: number;
  price: string;
  sortOrder: number;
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
  sortOrder: number;
  plans?: BookableServicePlan[];
  _count?: { bookings: number };
}

interface Props {
  initialServices: BookableService[];
  language?: string;
  currency?: string;
  /** Root of the booking admin workspace, e.g. /admin/bookings or /bookings-admin. */
  basePath?: string;
  slug?: string;
  initialShowAdd?: boolean;
  catalogueHref?: string;
}

export default function BookingServicesClient({
  initialServices,
  language = "EN",
  currency = "Rs.",
  basePath = "/admin/bookings",
  slug = "",
  initialShowAdd = false,
  catalogueHref,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [services, setServices] = React.useState<BookableService[]>(initialServices);
  const [prevInitial, setPrevInitial] = React.useState(initialServices);
  if (prevInitial !== initialServices) {
    setPrevInitial(initialServices);
    setServices(initialServices);
  }

  const [view, setView] = React.useState<"manage" | "availability">("manage");
  const [showAdd, setShowAdd] = React.useState(initialShowAdd);
  const [showImport, setShowImport] = React.useState(false);
  const [importText, setImportText] = React.useState("");
  const [importing, setImporting] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);
  const [imageUrl, setImageUrl] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [defaultType, setDefaultType] = React.useState("OTHER");
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>(() =>
    Object.fromEntries(SERVICE_TYPES.map((type) => [type, true]))
  );

  const grouped = React.useMemo(() => {
    const groups: { type: string; items: BookableService[] }[] = [];
    for (const type of SERVICE_TYPES) {
      const items = services.filter((s) => s.type === type);
      if (items.length > 0) groups.push({ type, items });
    }
    return groups;
  }, [services]);

  const toggleGroup = (type: string) =>
    setExpanded((prev) => ({ ...prev, [type]: !prev[type] }));

  const openAddFor = (type = "OTHER") => {
    setDefaultType(type);
    setImageUrl("");
    setShowAdd(true);
  };

  const uploadPhoto = async (file: File) => {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({ title: body.error || t(language, "Upload failed", "अपलोड असफल"), variant: "destructive" });
        return;
      }
      setImageUrl(String(body.url ?? ""));
      toast({ title: t(language, "Photo uploaded", "फोटो अपलोड भयो"), variant: "success" });
    } catch {
      toast({ title: t(language, "Upload failed", "अपलोड असफल"), variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const submit = async (form: HTMLFormElement) => {
    setSaving(true);
    const body = Object.fromEntries(new FormData(form).entries());
    const openingMinutes = timeValueToMinutes(String(body.openingTime ?? ""));
    const closingMinutes = timeValueToMinutes(String(body.closingTime ?? ""));
    if (closingMinutes <= openingMinutes) {
      setSaving(false);
      toast({
        title: t(language, "Available until must be after Available from", "उपलब्ध अन्त्य खुल्ने समयपछि हुनुपर्छ"),
        variant: "destructive",
      });
      return;
    }
    const payload = {
      name: String(body.name).trim(),
      type: String(body.type),
      description: body.description ? String(body.description).trim() : null,
      price: Number(body.price),
      imageUrl: imageUrl.trim() || null,
      capacity: Number(body.capacity),
      venueCount: Number(body.venueCount),
      slotDurationMinutes: Number(body.slotDuration) * 60,
      openingMinutes,
      closingMinutes,
      isBookable: body.isBookable === "on",
      isActive: true,
    };
    try {
      const res = await fetch("/api/admin/booking-services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const created: BookableService = await res.json();
        setServices((prev) => [...prev, { ...created, plans: [], _count: { bookings: 0 } }]);
        setExpanded((prev) => ({ ...prev, [created.type]: true }));
        setImageUrl("");
        setShowAdd(false);
        form.reset();
        toast({
          title: t(language, `${created.name} added`, `${created.name} थपियो`),
          description: t(
            language,
            "Now visible in your catalogue and on your public booking page.",
            "अब तपाईंको क्याटलग र सार्वजनिक बुकिङ पृष्ठमा देखिन्छ।"
          ),
          variant: "success",
        });
        router.refresh();
      } else {
        const err = await res.json().catch(() => ({}));
        toast({
          title: t(language, "Could not add service", "सेवा थप्न सकिएन"),
          variant: "destructive",
          description: typeof err.error === "string" ? err.error : t(language, "Invalid data", "अमान्य डेटा"),
        });
      }
    } catch {
      toast({ title: t(language, "Something went wrong", "केही गलत भयो"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const importServices = async () => {
    setImporting(true);
    try {
      const pasted = importText.trim();
      let data: unknown[];

      if (pasted.startsWith("[") || pasted.startsWith("{")) {
        const parsedJson: unknown = JSON.parse(pasted);
        data = Array.isArray(parsedJson)
          ? parsedJson
          : parsedJson && typeof parsedJson === "object" && "services" in parsedJson && Array.isArray((parsedJson as { services?: unknown }).services)
            ? (parsedJson as { services: unknown[] }).services
            : [];
        if (data.length === 0) {
          toast({ title: t(language, "Bulk import expects a JSON array", "बल्ख इम्पोर्ट JSON एरे चाहिन्छ"), variant: "destructive" });
          return;
        }
      } else {
        const parsedText = parseBookingServicesText(pasted);
        if (parsedText.errors.length > 0) {
          toast({
            title: t(language, "Fix pasted service text", "पेस्ट गरिएको सेवा टेक्स्ट सुधार्नुहोस्"),
            description: parsedText.errors.slice(0, 3).join(" "),
            variant: "destructive",
          });
          return;
        }
        data = parsedText.services;
      }

      const res = await fetch("/api/admin/booking-services/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ services: data }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast({
          title: t(language, "Bulk import failed", "बल्ख इम्पोर्ट असफल"),
          description: typeof body.error === "string" ? body.error : t(language, "Invalid data", "मान्य डेटा"),
          variant: "destructive",
        });
        return;
      }
      toast({
        title: t(language, "Services imported", "सेवाहरू इम्पोर्ट भयो"),
        description: `${body.created ?? 0} added; ${body.skipped ?? 0} duplicates skipped.`,
        variant: "success",
      });
      setShowImport(false);
      setImportText("");
      router.refresh();
    } catch (error) {
      toast({
        title: t(language, "Bulk import failed", "बल्ख इम्पोर्ट असफल"),
        description: error instanceof Error ? error.message : t(language, "Invalid JSON", "मान्य JSON"),
        variant: "destructive",
      });
    } finally {
      setImporting(false);
    }
  };

  const toggleActive = async (s: BookableService) => {
    const next = !s.isActive;
    setServices((prev) => prev.map((item) => (item.id === s.id ? { ...item, isActive: next } : item)));
    const res = await fetch(`/api/admin/booking-services/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: next }),
    });
    if (res.ok) {
      toast({
        title: next
          ? t(language, "Service visible to customers", "सेवा ग्राहकलाई देखिन्छ")
          : t(language, "Service hidden from customers", "सेवा ग्राहकबाट लुकाइयो"),
        variant: "success",
      });
      router.refresh();
    } else {
      setServices((prev) => prev.map((item) => (item.id === s.id ? { ...item, isActive: s.isActive } : item)));
      toast({ title: t(language, "Could not update service", "सेवा अद्यावधिक गर्न सकिएन"), variant: "destructive" });
    }
  };

  const remove = async (s: BookableService) => {
    if (!confirm(t(language, `Delete "${s.name}"?`, `"${s.name}" मेट्ने हो?`))) return;
    setDeletingId(s.id);
    const res = await fetch(`/api/admin/booking-services/${s.id}`, { method: "DELETE" });
    setDeletingId(null);
    if (res.ok) {
      setServices((prev) => prev.filter((item) => item.id !== s.id));
      toast({ title: t(language, "Service deleted", "सेवा मेटियो"), variant: "success" });
      router.refresh();
    } else {
      const err = await res.json().catch(() => ({}));
      toast({ title: t(language, "Could not delete service", "सेवा मेट्न सकिएन"), variant: "destructive", description: err.error });
    }
  };

  const persistServiceOrder = async (ordered: BookableService[]) => {
    const res = await fetch("/api/admin/booking-services/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order: ordered.map((s) => s.id) }),
    });
    if (!res.ok) {
      setServices(initialServices);
      toast({ title: t(language, "Could not save service order", "सेवा क्रम सेभ गर्न सकिएन"), variant: "destructive" });
      return;
    }
    toast({ title: t(language, "Service order saved", "सेवा क्रम सेभ भयो"), variant: "success" });
    router.refresh();
  };

  const handleDrop = (current: PointerDragState, drop: PointerOverState) => {
    if (current.kind !== "booking-service") return;
    // Reorder within the same type group, but persist the full list order.
    const groupType = current.parentId;
    const group = services.filter((s) => s.type === groupType);
    const nextGroup = reorderList(group, (s) => s.id, current.id, drop.id, drop.before);
    if (nextGroup === group) return;
    const next = [...services];
    let gi = 0;
    for (let i = 0; i < next.length; i++) {
      if (next[i].type === groupType) next[i] = nextGroup[gi++];
    }
    if (next !== services) {
      setServices(next);
      void persistServiceOrder(next);
    }
  };

  const { drag, over, ghostPos, gripProps } = usePointerReorder(handleDrop);

  const liveHref = slug ? `/r/${slug}/book` : "";
  const bulkPasteHref = basePath.startsWith("/bookings-admin")
    ? "/bookings-admin/services/import"
    : "/admin/bookings/services/import";

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => setView("manage")}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === "manage" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              {t(language, "Manage", "व्यवस्थापन")}
            </button>
            <button
              type="button"
              onClick={() => setView("availability")}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                view === "availability" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
              }`}
            >
              <Power className="inline w-3.5 h-3.5 mr-1" />
              {t(language, "Availability", "उपलब्धता")}
            </button>
          </div>
          {catalogueHref && (
            <Link href={catalogueHref}>
              <Button variant="outline" size="sm">
                <LayoutGrid className="w-3.5 h-3.5 mr-1.5" />
                {t(language, "All catalogue", "सबै क्याटलग")}
              </Button>
            </Link>
          )}
          {liveHref && (
            <Link href={liveHref} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm">
                <ExternalLink className="w-3.5 h-3.5 mr-1.5" />
                {t(language, "Live page", "लाइभ पृष्ठ")}
              </Button>
            </Link>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href={bulkPasteHref}>
            <Button type="button" variant="outline" size="sm">
              <ClipboardPaste className="w-3.5 h-3.5 mr-1.5" />
              {t(language, "Bulk paste services", "सेवाहरू बल्क पेस्ट")}
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowImport(true)}
          >
            <ClipboardPaste className="w-3.5 h-3.5 mr-1.5" />
            {t(language, "Bulk import", "बल्ख इम्पोर्ट")}
          </Button>
          <Button
            type="button"
            onClick={() => (showAdd ? setShowAdd(false) : openAddFor("OTHER"))}
            size="sm"
          >
            {showAdd ? <X className="w-4 h-4 mr-1.5" /> : <Plus className="w-4 h-4 mr-1.5" />}
            {t(language, showAdd ? "Cancel" : "Add service", showAdd ? "रद्द गर्नुहोस्" : "सेवा थप्नुहोस्")}
          </Button>
        </div>
      </div>

      {/* Add service form */}
      {showAdd && (
        <Card className="border-primary/25">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-primary-text" />
              {t(language, "New bookable service", "नयाँ बुक हुने सेवा")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit(e.currentTarget);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Name *", "नाम *")}</label>
                <Input name="name" required placeholder={t(language, "e.g. Deluxe Room, Pool Pass, Private Session", "जस्तै: डिलक्स कोठा, पुल पास")} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Category / Type *", "वर्ग / प्रकार *")}</label>
                <select
                  name="type"
                  key={defaultType}
                  defaultValue={defaultType}
                  className="w-full h-10 rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                >
                  {SERVICE_TYPES.map((type) => (
                    <option key={type} value={type}>{typeLabel(type, language)}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, `Price (${currency}) *`, `मूल्य (${currency}) *`)}</label>
                <Input name="price" type="number" min="0" step="0.01" required placeholder="1500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Capacity (guests)", "क्षमता (जना)")}</label>
                <Input name="capacity" type="number" min="1" max="500" defaultValue={2} />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Concurrent bookings allowed", "एकै समयमा कति बुकिङ")}</label>
                <Input name="venueCount" type="number" min="1" max="100" defaultValue={1} />
                <p className="text-[11px] text-muted-foreground">
                  {t(language, "1 = a booked time slot is blocked for everyone.", "१ = बुक भएपछि त्यो समय सबैका लागि बन्द हुन्छ।")}
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Duration (hours) *", "अवधि (घण्टा) *")}</label>
                <Input name="slotDuration" type="number" min="1" max="24" defaultValue={1} required />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Available from", "उपलब्ध सुरु")}</label>
                <Input name="openingTime" type="time" step={900} defaultValue={minutesLabel(480)} required />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Available until", "उपलब्ध अन्त्य")}</label>
                <Input name="closingTime" type="time" step={900} defaultValue={minutesLabel(1380)} required />
              </div>

              {/* Photo upload + URL */}
              <div className="space-y-2 sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Photo / Image (optional)", "फोटो / छवि (वैकल्पिक)")}</label>
                <div className="flex flex-col sm:flex-row gap-3 items-start">
                  <div className="w-20 h-20 rounded-xl border border-border bg-muted/40 overflow-hidden flex items-center justify-center shrink-0">
                    {imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imageUrl} alt="Service preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-5 h-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex-1 w-full space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadPhoto(file);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={uploading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {uploading ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 mr-1.5" />}
                        {t(language, "Upload photo", "फोटो अपलोड")}
                      </Button>
                      {imageUrl && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => setImageUrl("")}>
                          <X className="w-3.5 h-3.5 mr-1" /> {t(language, "Remove", "हटाउनुहोस्")}
                        </Button>
                      )}
                    </div>
                    <Input
                      name="imageUrl"
                      type="text"
                      value={imageUrl}
                      onChange={(e) => setImageUrl(e.target.value)}
                      placeholder="Or paste image URL (https://... or /uploads/menu/...)"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                  <input type="checkbox" name="isBookable" defaultChecked className="w-4 h-4 accent-primary" />
                  {t(language, "Bookable online (uncheck for information-only listing)", "अनलाइन बुक गर्न मिल्ने (जानकारी मात्रका लागि अनचेक गर्नुहोस्)")}
                </label>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-muted-foreground">{t(language, "Description", "विवरण")}</label>
                <Textarea name="description" rows={2} placeholder={t(language, "Describe what guests receive and any important details.", "अतिथिले के पाउँछन् र मुख्य विवरण लेख्नुहोस्।")} />
              </div>
              <div className="sm:col-span-2 flex gap-2 pt-1">
                <Button type="submit" disabled={saving}>
                  {saving ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <Plus className="w-4 h-4 mr-1.5" />}
                  {t(language, "Publish service", "सेवा प्रकाशित गर्नुहोस्")}
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>
                  {t(language, "Cancel", "रद्द गर्नुहोस्")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {showImport && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ClipboardPaste className="w-4 h-4 text-primary-text" />
              {t(language, "Bulk import bookable services", "बल्ख इम्पोर्ट बुक हुने सेवाहरू")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {t(language, "Paste structured service text or a JSON array, then import.", "संरचित सेवा टेक्स्ट वा JSON एरे पेस्ट गर्नुहोस् र इम्पोर्ट गर्नुहोस्।")}
            </p>
            <Textarea
              value={importText}
              onChange={(event) => setImportText(event.target.value)}
              rows={10}
              placeholder={BOOKING_SERVICES_IMPORT_TEMPLATE}
              className="font-mono text-xs"
              aria-label="Bulk import services text or JSON"
            />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => setImportText(BOOKING_SERVICES_IMPORT_TEMPLATE)}>
                {t(language, "Use template", "टेम्प्लेट प्रयोग गर्नुहोस्")}
              </Button>
              <Button type="button" onClick={importServices} disabled={importing || !importText.trim()}>
                {importing ? <Loader2 className="w-4 h-4 mr-1.5 animate-spin" /> : <ClipboardPaste className="w-4 h-4 mr-1.5" />}
                {t(language, "Import", "इम्पोर्ट")}
              </Button>
              <Button type="button" variant="outline" onClick={() => setShowImport(false)}>
                {t(language, "Cancel", "रद्द गर्नुहोस्")}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Empty state */}
      {services.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-14 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-semibold text-foreground">
              {t(language, "No services in your catalogue yet", "तपाईंको क्याटलगमा अहिलेसम्म कुनै सेवा छैन")}
            </h3>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
              {t(
                language,
                "Add a room, pool, hall, session, or activity with a price and capacity. Guests see it right away.",
                "मूल्य र क्षमतासहित कोठा, पोखरी, हल वा अनुभव थप्नुहोस्। ग्राहकहरूले यसलाई तुरुन्त देख्नेछन्।"
              )}
            </p>
            <Button type="button" onClick={() => openAddFor("OTHER")} className="mt-5">
              <Plus className="h-4 w-4 mr-1.5" /> {t(language, "Add your first service", "पहिलो सेवा थप्नुहोस्")}
            </Button>
          </CardContent>
        </Card>
      ) : view === "availability" ? (
        <div className="space-y-4">
          {grouped.map(({ type, items }) => (
            <Card key={type} className="overflow-hidden">
              <CardHeader className="py-3 px-5 bg-muted/40">
                <CardTitle className="text-sm font-semibold text-foreground">
                  {typeLabel(type, language)}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {items.length} {t(language, items.length === 1 ? "service" : "services", "सेवा")}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0 divide-y">
                {items.map((s) => (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <p className="flex-1 min-w-0">
                      <span className="text-sm font-medium text-foreground">{s.name}</span>
                      <span className="ml-2 text-xs text-muted-foreground">{formatCurrency(Number(s.price), currency)}</span>
                      {!s.isBookable && <Badge className="ml-2" variant="secondary">{t(language, "Info only", "जानकारी")}</Badge>}
                    </p>
                    <Switch
                      checked={s.isActive}
                      onCheckedChange={() => toggleActive(s)}
                      aria-label={`Toggle ${s.name}`}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {grouped.map(({ type, items }) => (
            <Card key={type} className="overflow-hidden">
              <CardHeader
                className="py-3 cursor-pointer hover:bg-muted/40 transition-colors"
                onClick={() => toggleGroup(type)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {expanded[type] ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                    <CardTitle className="text-base">{typeLabel(type, language)}</CardTitle>
                    <span className="text-sm text-muted-foreground">
                      {items.length} {t(language, items.length === 1 ? "service" : "services", "सेवा")}
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="text-xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      openAddFor(type);
                    }}
                  >
                    + {t(language, "Add", "थप्नुहोस्")}
                  </Button>
                </div>
              </CardHeader>

              {expanded[type] && (
                <CardContent className="p-0 border-t divide-y">
                  {items.map((s) => {
                    const canDelete = !s._count || s._count.bookings === 0;
                    const planCount = (s.plans ?? []).filter((p) => p.isActive).length;
                    const detailHref = `${basePath}/services/${s.id}`;
                    const bookingCount = s._count?.bookings ?? 0;
                    const serviceOver = over && drag?.kind === "booking-service" && over.id === s.id ? over : null;
                    return (
                      <div
                        key={s.id}
                        data-row-kind="booking-service"
                        data-row-id={s.id}
                        data-row-parent={s.type}
                        className={`relative flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-4 hover:bg-muted/40 transition-colors sm:flex-nowrap sm:gap-4 sm:px-6 ${
                          serviceOver ? "bg-muted/70" : ""
                        }`}
                      >
                        <span {...gripProps("booking-service", s.id, s.type, s.name)}>
                          <GripVertical className="w-4 h-4" />
                        </span>
                        <Link href={detailHref} className="shrink-0">
                          <ServiceThumb name={s.name} type={s.type} imageUrl={s.imageUrl} />
                        </Link>
                        <Link href={detailHref} className="flex-1 min-w-0 basis-full sm:basis-auto group">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="font-medium text-foreground text-sm group-hover:text-primary-text">{s.name}</p>
                            <Badge variant={s.isBookable ? "secondary" : "outline"} className="text-[10px]">
                              {s.isBookable ? t(language, "Bookable", "बुक हुने") : t(language, "Info only", "जानकारी")}
                            </Badge>
                            {planCount > 0 && (
                              <span className="text-[11px] text-muted-foreground">
                                {planCount} {t(language, "plans", "योजना")}
                              </span>
                            )}
                          </div>
                          {s.description && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5">{s.description}</p>
                          )}
                          <p className="text-[11px] text-muted-foreground mt-1">
                            {s.capacity} {t(language, "guests", "जना")} · {Math.round(s.slotDurationMinutes / 60)}h {t(language, "slot", "स्लट")} · {minutesLabel(s.openingMinutes)}–{minutesLabel(s.closingMinutes)}
                            {bookingCount > 0 ? ` · ${bookingCount} ${t(language, "bookings", "बुकिङ")}` : ""}
                          </p>
                        </Link>

                        <p className="font-semibold text-foreground text-sm shrink-0">
                          {formatCurrency(Number(s.price), currency)}
                        </p>

                        <button
                          type="button"
                          onClick={() => toggleActive(s)}
                          className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors shrink-0 ${
                            s.isActive
                              ? "bg-[#DCFCE7] text-[#166534] hover:bg-[#BBF7D0] dark:bg-[#0F3320] dark:text-[#4ADE80]"
                              : "bg-muted text-muted-foreground hover:bg-muted/80"
                          }`}
                        >
                          {s.isActive ? t(language, "Available", "उपलब्ध") : t(language, "Hidden", "लुकाइएको")}
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <Link
                            href={`${basePath.startsWith("/bookings-admin") ? "/bookings-admin/bookings" : "/admin/bookings"}?tab=qr&service=${s.id}`}
                            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            title={t(language, "QR code", "QR कोड")}
                          >
                            <QrCode className="w-4 h-4" />
                          </Link>
                          <Link
                            href={detailHref}
                            className="p-1.5 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                            title={t(language, "Edit service", "सेवा सम्पादन")}
                          >
                            <Pencil className="w-4 h-4" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => remove(s)}
                            disabled={!canDelete || deletingId === s.id}
                            className="p-1.5 rounded-md hover:bg-[#FEE2E2] text-muted-foreground hover:text-[#DC2626] transition-colors disabled:opacity-40"
                            title={canDelete ? t(language, "Delete service", "सेवा मेट्नुहोस्") : t(language, "Has bookings — hide instead", "बुकिङ इतिहास छ — लुकाउनुहोस्")}
                          >
                            {deletingId === s.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              )}
            </Card>
          ))}
        </div>
      )}
      <DragGhost drag={drag} ghostPos={ghostPos} />
    </div>
  );
}
