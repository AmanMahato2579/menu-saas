"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { t } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Plus, Pencil, Trash2, X, CalendarCheck, ChevronRight, QrCode } from "lucide-react";
import { formatPrice, minutesLabel, timeValueToMinutes, SERVICE_TYPES, typeIcon, typeLabel } from "./service-utils";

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
  /** Root of the booking admin workspace, e.g. /admin/bookings or /bookings-admin. */
  basePath?: string;
}

export default function BookingServicesClient({ initialServices, language = "EN", basePath = "/admin/bookings" }: Props) {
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
        <label className="text-xs font-medium text-muted-foreground">{t(language, "Price (Rs.) *", "मूल्य (रु.) *")}</label>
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
        <div className="bg-card rounded-2xl border border-border p-10 text-center text-sm text-muted-foreground">
          {t(language, "No services yet. Add your first bookable service above.", "अहिलेसम्म कुनै सेवा छैन। माथि पहिलो बुक हुने सेवा थप्नुहोस्।")}
        </div>
      ) : (
        <div className="grid gap-3">
          {services.map((s) => {
            const canDelete = !s._count || s._count.bookings === 0;
            const planCount = (s.plans ?? []).filter((p) => p.isActive).length;
            const detailHref = `${basePath}/services/${s.id}`;
            return (
              <div key={s.id} className="bg-card rounded-2xl border border-border p-5 hover:border-orange-300 hover:shadow-sm transition-all">
                <div className="flex items-start gap-4">
                  <Link href={detailHref} className="flex flex-1 min-w-0 items-start gap-4 group">
                    <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary-text flex items-center justify-center shrink-0 overflow-hidden">
                      {s.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.imageUrl} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        React.createElement(typeIcon(s.type), { className: "w-5 h-5" })
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-foreground group-hover:text-primary-text">{s.name}</p>
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-[#DCFCE7] text-[#15803D]">
                          {typeLabel(s.type, language)}
                        </span>
                        {!s.isActive && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{t(language, "hidden", "लुकाइएको")}</span>
                        )}
                        {!s.isBookable && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-700">{t(language, "info only", "जानकारी मात्र")}</span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground mt-0.5">
                        <span className="font-semibold text-foreground">Rs. {formatPrice(s.price).toFixed(2)}</span>
                        {" · "}
                        {s.capacity} {t(language, "guests", "जना")} · {s.venueCount} {t(language, "at a time", "एकै समयमा")} · {Math.round(s.slotDurationMinutes / 60)}h slot
                        {planCount > 0 && <> · {planCount} {t(language, "plans", "योजना")}</>}
                        {(s._count?.bookings ?? 0) > 0 && <> · {s._count!.bookings} {t(language, "bookings", "बुकिङ")}</>}
                      </p>
                      {s.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{s.description}</p>}
                    </div>
                    <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-primary-text mt-3 shrink-0" />
                  </Link>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <Link href={detailHref} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-muted-foreground hover:bg-muted/40">
                      <Pencil className="w-3.5 h-3.5" /> {t(language, "Edit", "सम्पादन")}
                    </Link>
                    {basePath.startsWith("/bookings-admin") && (
                      <Link
                        href={`${basePath}/bookings?tab=qr&service=${s.id}`}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-muted-foreground hover:bg-muted/40"
                      >
                        <QrCode className="w-3.5 h-3.5" /> {t(language, "QR code", "QR कोड")}
                      </Link>
                    )}
                    <button onClick={() => toggleActive(s)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-border text-muted-foreground hover:bg-muted/40">
                      {s.isActive ? t(language, "Hide", "लुकाउनुहोस्") : t(language, "Show", "देखाउनुहोस्")}
                    </button>
                    <button
                      onClick={() => remove(s)}
                      disabled={!canDelete || deletingId === s.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] disabled:opacity-40"
                      title={canDelete ? undefined : t(language, "Deactivate this service instead", "यसको सट्टा सेवा बन्द गर्नुहोस्")}
                    >
                      {deletingId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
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
