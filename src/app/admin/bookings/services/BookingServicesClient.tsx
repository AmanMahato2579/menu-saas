"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { formatCurrency } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import ServiceThumb from "@/components/admin/ServiceThumb";
import StatusChip from "@/components/admin/StatusChip";
import { Loader2, Plus, Pencil, Trash2, X, CalendarCheck, ChevronRight, QrCode, Sparkles, Eye, EyeOff } from "lucide-react";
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
}

export default function BookingServicesClient({ initialServices, language = "EN", currency = "Rs.", basePath = "/admin/bookings" }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [services, setServices] = React.useState<BookableService[]>(initialServices);
  const [showAdd, setShowAdd] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [deletingId, setDeletingId] = React.useState<string | null>(null);

  const refresh = () => {
    fetch("/api/admin/booking-services")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setServices)
      .catch(() => {});
    router.refresh();
  };

  const submit = async (form: HTMLFormElement) => {
    setSaving(true);
    const body = Object.fromEntries(new FormData(form).entries());
    const openingMinutes = timeValueToMinutes(String(body.openingTime ?? ""));
    const closingMinutes = timeValueToMinutes(String(body.closingTime ?? ""));
    if (closingMinutes <= openingMinutes) {
      setSaving(false);
      toast({
        title: t(language, "Closing time must be after opening time", "बन्द हुने समय खुल्ने समयपछि हुनुपर्छ"),
        variant: "destructive",
      });
      return;
    }
    const payload = {
      name: String(body.name),
      type: String(body.type),
      description: body.description ? String(body.description) : null,
      price: Number(body.price),
      imageUrl: body.imageUrl ? String(body.imageUrl) : null,
      capacity: Number(body.capacity),
      venueCount: Number(body.venueCount),
      slotDurationMinutes: Number(body.slotDuration) * 60,
      openingMinutes,
      closingMinutes,
      isBookable: body.isBookable === "on",
    };
    try {
      const res = await fetch("/api/admin/booking-services", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        toast({ title: typeLabel(payload.type, language) + " added", variant: "success" });
        setShowAdd(false);
        refresh();
      } else {
        const err = await res.json();
        toast({ title: "Could not add service", variant: "destructive", description: typeof err.error === "string" ? err.error : "Invalid data" });
      }
    } catch {
      toast({ title: "Something went wrong", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (s: BookableService) => {
    const res = await fetch(`/api/admin/booking-services/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !s.isActive }),
    });
    if (res.ok) {
      toast({ title: s.isActive ? "Service hidden" : "Service visible to customers", variant: "success" });
      refresh();
    } else {
      toast({ title: "Could not toggle service", variant: "destructive" });
    }
  };

  const remove = async (s: BookableService) => {
    setDeletingId(s.id);
    const res = await fetch(`/api/admin/booking-services/${s.id}`, { method: "DELETE" });
    setDeletingId(null);
    if (res.ok) {
      toast({ title: "Service deleted", variant: "success" });
      refresh();
    } else {
      const err = await res.json();
      toast({ title: "Could not delete service", variant: "destructive", description: err.error });
    }
  };

  const fields = () => (
    <>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Name *", "नाम *")}</label>
        <Input name="name" required placeholder={t(language, "e.g. Deluxe Room", "जस्तै: डिलक्स कोठा")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Type *", "प्रकार *")}</label>
        <select name="type" defaultValue="OTHER" className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
          {SERVICE_TYPES.map((type) => (
            <option key={type} value={type}>{typeLabel(type, language)}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">{t(language, `Price (${currency}) *`, `मूल्य (${currency}) *`)}</label>
        <Input name="price" type="number" min="0" step="0.01" required />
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
        <Input name="openingTime" type="time" step={900} defaultValue={minutesLabel(480)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Available until", "उपलब्ध अन्त्य")}</label>
        <Input name="closingTime" type="time" step={900} defaultValue={minutesLabel(1380)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Image URL (optional)", "छवि लिंक (वैकल्पिक)")}</label>
        <Input name="imageUrl" type="url" placeholder="https://example.com/room.jpg" />
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" name="isBookable" defaultChecked className="w-4 h-4 accent-orange-500" />
          {t(language, "Bookable online (uncheck for information-only listing)", "अनलाइन बुक गर्न मिल्ने (जानकारी मात्रका लागि नहटाउनुहोस्)")}
        </label>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Description", "विवरण")}</label>
        <Textarea name="description" rows={2} />
      </div>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`${basePath}/bookings`}
          className="text-sm font-medium text-muted-foreground hover:text-primary-text"
        >
          ← {t(language, "Back to bookings", "बुकिङहरूमा फर्कनुहोस्")}
        </Link>
        <button
          onClick={() => setShowAdd((v) => !v)}
          className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg text-sm font-medium"
        >
          {showAdd ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {t(language, showAdd ? "Cancel" : "Add service", showAdd ? "रद्द गर्नुहोस्" : "सेवा थप्नुहोस्")}
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(e.currentTarget);
          }}
          className="bg-card rounded-2xl border border-primary/20 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div className="sm:col-span-2 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-primary-text" />
            <h3 className="text-sm font-semibold text-foreground">{t(language, "New bookable service", "नयाँ बुक हुने सेवा")}</h3>
          </div>
          {fields()}
          <div className="sm:col-span-2 flex gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg text-sm font-medium disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              {t(language, "Add service", "सेवा थप्नुहोस्")}
            </button>
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-border text-muted-foreground text-sm">{t(language, "Cancel", "रद्द गर्नुहोस्")}</button>
          </div>
        </form>
      )}

      {services.length === 0 ? (
        <div className="bg-card rounded-2xl border border-dashed border-border p-10 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary-text">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-semibold text-foreground">
            {t(language, "Your service lineup starts here", "तपाईंको सेवा सूची यहाँबाट सुरु हुन्छ")}
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
            {t(
              language,
              "Add a room, pool, hall or experience with a price and capacity. Guests will see it on your booking page right away.",
              "मूल्य र क्षमतासहित कोठा, पोखरी, हल वा अनुभव थप्नुहोस्। ग्राहकहरूले यसलाई बुकिङ पृष्ठमा तुरुन्त देख्नेछन्।"
            )}
          </p>
          <button
            onClick={() => setShowAdd(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> {t(language, "Add your first service", "पहिलो सेवा थप्नुहोस्")}
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {services.map((s) => {
            const canDelete = !s._count || s._count.bookings === 0;
            const planCount = (s.plans ?? []).filter((p) => p.isActive).length;
            const detailHref = `${basePath}/services/${s.id}`;
            const bookingCount = s._count?.bookings ?? 0;
            return (
              <div key={s.id} className="bg-card rounded-2xl border border-border p-4 hover:border-primary/30 hover:shadow-sm transition-[border-color,box-shadow] duration-150">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <Link href={detailHref} className="flex min-w-0 flex-1 items-start gap-4 group">
                    <ServiceThumb name={s.name} type={s.type} imageUrl={s.imageUrl} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-foreground group-hover:text-primary-text">{s.name}</h3>
                        <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary-text">
                          {typeLabel(s.type, language)}
                        </span>
                        <StatusChip
                          status={s.isActive ? "ACCEPTED" : "HIDDEN"}
                          label={t(language, s.isActive ? "Active" : "Hidden", s.isActive ? "सक्रिय" : "लुकाइएको")}
                        />
                        {!s.imageUrl && (
                          <span className="step-pill">{t(language, "No photo yet", "फोटो छैन")}</span>
                        )}
                        {s.isActive && s.isBookable && (
                          <span className="step-pill" data-state="done">{t(language, "Available today", "आज उपलब्ध")}</span>
                        )}
                        {!s.isBookable && (
                          <span className="step-pill">{t(language, "Info only", "जानकारी मात्र")}</span>
                        )}
                        {bookingCount === 0 && (
                          <span className="step-pill" data-state="current">{t(language, "New", "नयाँ")}</span>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-muted-foreground">
                        <span className="text-xl font-semibold text-foreground font-heading">{formatCurrency(Number(s.price), currency)}</span>
                        <span>{s.capacity} {t(language, "guests", "जना")}</span>
                        <span aria-hidden="true">·</span>
                        <span>{Math.round(s.slotDurationMinutes / 60)}h {t(language, "slot", "स्लट")}</span>
                        <span aria-hidden="true">·</span>
                        <span>{s.venueCount} {t(language, "at a time", "एकै समयमा")}</span>
                        {planCount > 0 && <><span aria-hidden="true">·</span><span>{planCount} {t(language, "plans", "योजना")}</span></>}
                        {bookingCount > 0 && <><span aria-hidden="true">·</span><span>{bookingCount} {t(language, "bookings", "बुकिङ")}</span></>}
                      </div>
                      {s.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{s.description}</p>}
                    </div>
                    <ChevronRight className="mt-1 hidden h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary-text sm:block" />
                  </Link>
                  <div className="flex flex-wrap gap-1.5 sm:w-32 sm:flex-col">
                    <Link href={detailHref} className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/40">
                      <Pencil className="h-3.5 w-3.5" /> {t(language, "Edit", "सम्पादन")}
                    </Link>
                    {basePath.startsWith("/bookings-admin") && (
                      <Link
                        href={`${basePath}/bookings?tab=qr&service=${s.id}`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/40"
                      >
                        <QrCode className="h-3.5 w-3.5" /> {t(language, "QR", "QR")}
                      </Link>
                    )}
                    <button
                      onClick={() => toggleActive(s)}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted/40"
                    >
                      {s.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {t(language, s.isActive ? "Hide" : "Show", s.isActive ? "लुकाउनुहोस्" : "देखाउनुहोस्")}
                    </button>
                    <button
                      onClick={() => remove(s)}
                      disabled={!canDelete || deletingId === s.id}
                      className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#FECACA] px-3 py-1.5 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-40"
                      title={canDelete ? undefined : t(language, "Deactivate this service instead", "यसको सट्टा सेवा बन्द गर्नुहोस्")}
                    >
                      {deletingId === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                      {t(language, "Delete", "मेट्नुहोस्")}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
