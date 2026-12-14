"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { t, orderStatusLabel } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  ArrowLeft,
  Loader2,
  Pencil,
  Trash2,
  X,
  CalendarCheck,
  Users,
  Clock,
  BadgeCheck,
  ExternalLink,
  Plus,
  Info,
} from "lucide-react";
import { formatPlanDuration, formatPrice, minutesLabel, planUnitToMinutes, timeValueToMinutes, SERVICE_TYPES, typeIcon, typeLabel } from "../service-utils";

interface BookableServicePlan {
  id: string;
  name: string;
  durationMinutes: number;
  price: string;
  sortOrder: number;
  isActive: boolean;
  _count?: { bookings: number };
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
  plans: BookableServicePlan[];
  _count?: { bookings: number };
}

interface BookingRow {
  id: string;
  contactName: string;
  contactPhone: string;
  bookingDate: string;
  startMinutes: number;
  durationMinutes: number;
  guests: number;
  status: string;
  planName: string | null;
  amount: string | null;
}

interface Props {
  service: BookableService;
  recentBookings: BookingRow[];
  restaurant: { name: string; slug: string; currency: string };
  language: string;
  initialEdit?: boolean;
  /** Root of the booking admin workspace, e.g. /admin/bookings or /bookings-admin. */
  basePath?: string;
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-700",
  ACCEPTED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
  COMPLETED: "bg-blue-100 text-blue-700",
  CANCELLED: "bg-gray-200 text-gray-600",
};

export default function ServiceDetailClient({ service: initialService, recentBookings, restaurant, language, initialEdit = false, basePath = "/admin/bookings" }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [service, setService] = React.useState<BookableService>(initialService);
  const [editing, setEditing] = React.useState(initialEdit);
  const [saving, setSaving] = React.useState(false);
  const [deletingService, setDeletingService] = React.useState(false);
  const [busyPlanId, setBusyPlanId] = React.useState<string | null>(null);
  const [editingHours, setEditingHours] = React.useState(false);
  const [savingHours, setSavingHours] = React.useState(false);

  const tr = (en: string, nep: string) => t(language, en, nep);
  const currency = restaurant.currency;

  const loadService = async () => {
    try {
      const res = await fetch(`/api/admin/booking-services/${service.id}`, { cache: "no-store" });
      if (res.ok) setService(await res.json());
    } catch {
      // Keep the current data; the toast from the mutation already explains.
    }
  };

  const saveDetails = async (form: HTMLFormElement) => {
    setSaving(true);
    const body = Object.fromEntries(new FormData(form).entries());
    const openingMinutes = timeValueToMinutes(String(body.openingTime ?? ""));
    const closingMinutes = timeValueToMinutes(String(body.closingTime ?? ""));
    if (closingMinutes <= openingMinutes) {
      setSaving(false);
      toast({
        title: tr("Closing time must be after opening time", "बन्द हुने समय खुल्ने समयपछि हुनुपर्छ"),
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
      isActive: body.isActive === "on",
    };
    try {
      const res = await fetch(`/api/admin/booking-services/${service.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const updated = await res.json();
        setService((prev) => ({ ...prev, ...updated }));
        setEditing(false);
        toast({ title: tr("Service updated", "सेवा अद्यावधिक भयो"), variant: "success" });
        router.refresh();
      } else {
        const err = await res.json();
        toast({ title: tr("Could not update service", "सेवा अद्यावधिक गर्न सकिएन"), variant: "destructive", description: typeof err.error === "string" ? err.error : tr("Invalid data", "अमान्य डेटा") });
      }
    } catch {
      toast({ title: tr("Something went wrong", "केही गलत भयो"), variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const saveHours = async (form: HTMLFormElement) => {
    const body = Object.fromEntries(new FormData(form).entries());
    const openingMinutes = timeValueToMinutes(String(body.openingTime ?? ""));
    const closingMinutes = timeValueToMinutes(String(body.closingTime ?? ""));
    if (closingMinutes <= openingMinutes) {
      toast({
        title: tr("Closing time must be after opening time", "बन्द हुने समय खुल्ने समयपछि हुनुपर्छ"),
        variant: "destructive",
      });
      return;
    }
    setSavingHours(true);
    try {
      const res = await fetch(`/api/admin/booking-services/${service.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openingMinutes, closingMinutes }),
      });
      if (res.ok) {
        const updated = await res.json();
        setService((prev) => ({ ...prev, ...updated }));
        setEditingHours(false);
        toast({
          title: tr("Available hours updated", "उपलब्ध समय अद्यावधिक भयो"),
          description: tr(
            "Guests now see slots inside these hours.",
            "ग्राहकहरूले अब यी समयभित्रका स्लट देख्नेछन्।"
          ),
          variant: "success",
        });
        router.refresh();
      } else {
        const err = await res.json();
        toast({
          title: tr("Could not update hours", "समय अद्यावधिक गर्न सकिएन"),
          variant: "destructive",
          description: typeof err.error === "string" ? err.error : tr("Invalid data", "अमान्य डेटा"),
        });
      }
    } catch {
      toast({ title: tr("Something went wrong", "केही गलत भयो"), variant: "destructive" });
    } finally {
      setSavingHours(false);
    }
  };

  const toggleActive = async () => {
    const res = await fetch(`/api/admin/booking-services/${service.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !service.isActive }),
    });
    if (res.ok) {
      setService((prev) => ({ ...prev, isActive: !prev.isActive }));
      toast({
        title: service.isActive ? tr("Service hidden", "सेवा लुकाइयो") : tr("Service visible to customers", "सेवा ग्राहकलाई देखिन्छ"),
        variant: "success",
      });
      router.refresh();
    } else {
      toast({ title: tr("Could not toggle service", "सेवा परिवर्तन गर्न सकिएन"), variant: "destructive" });
    }
  };

  const deleteService = async () => {
    if (!confirm(tr("Delete this service? This cannot be undone.", "यो सेवा मेट्ने हो? यो फिर्ता गर्न सकिँदैन।"))) return;
    setDeletingService(true);
    const res = await fetch(`/api/admin/booking-services/${service.id}`, { method: "DELETE" });
    setDeletingService(false);
    if (res.ok) {
      toast({ title: tr("Service deleted", "सेवा मेटियो"), variant: "success" });
      router.push(`${basePath}/services`);
      router.refresh();
    } else {
      const err = await res.json();
      toast({ title: tr("Could not delete service", "सेवा मेट्न सकिएन"), variant: "destructive", description: err.error });
    }
  };

  const addPlan = async (form: HTMLFormElement) => {
    const body = Object.fromEntries(new FormData(form).entries());
    const payload = {
      name: String(body.planName ?? "").trim(),
      durationMinutes: planUnitToMinutes(String(body.planDuration ?? "1"), String(body.planUnit ?? "hours")),
      price: Number(body.planPrice ?? 0),
    };
    if (!payload.name) {
      toast({ title: tr("Plan name is required", "योजना नाम आवश्यक छ"), variant: "destructive" });
      return;
    }
    const res = await fetch(`/api/admin/booking-services/${service.id}/plans`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast({ title: `${payload.name} ${tr("plan added", "योजना थपियो")}`, variant: "success" });
      form.reset();
      await loadService();
      router.refresh();
    } else {
      const err = await res.json();
      toast({ title: tr("Could not add plan", "योजना थप्न सकिएन"), variant: "destructive", description: typeof err.error === "string" ? err.error : tr("Invalid data", "अमान्य डेटा") });
    }
  };

  const togglePlan = async (plan: BookableServicePlan) => {
    setBusyPlanId(plan.id);
    const res = await fetch(`/api/admin/booking-services/${service.id}/plans/${plan.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !plan.isActive }),
    });
    setBusyPlanId(null);
    if (res.ok) {
      toast({ title: plan.isActive ? tr("Plan hidden", "योजना लुकाइयो") : tr("Plan active", "योजना सक्रिय भयो"), variant: "success" });
      await loadService();
      router.refresh();
    } else {
      toast({ title: tr("Could not update plan", "योजना अद्यावधिक गर्न सकिएन"), variant: "destructive" });
    }
  };

  const removePlan = async (plan: BookableServicePlan) => {
    if (!confirm(tr(`Delete the "${plan.name}" plan?`, `"${plan.name}" योजना मेट्ने हो?`))) return;
    setBusyPlanId(plan.id);
    const res = await fetch(`/api/admin/booking-services/${service.id}/plans/${plan.id}`, { method: "DELETE" });
    setBusyPlanId(null);
    if (res.ok) {
      toast({ title: tr("Plan deleted", "योजना मेटियो"), variant: "success" });
      await loadService();
      router.refresh();
    } else {
      const err = await res.json();
      toast({ title: tr("Could not delete plan", "योजना मेट्न सकिएन"), variant: "destructive", description: err.error });
    }
  };

  const detailFields = (
    <>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Name *", "नाम *")}</label>
        <Input name="name" defaultValue={service.name} required placeholder={tr("e.g. Deluxe Room", "जस्तै: डिलक्स कोठा")} />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Type *", "प्रकार *")}</label>
        <select name="type" defaultValue={service.type} className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500">
          {SERVICE_TYPES.map((type) => (
            <option key={type} value={type}>{typeLabel(type, language)}</option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Price (Rs.) *", "मूल्य (रु.) *")}</label>
        <Input name="price" type="number" min="0" step="0.01" defaultValue={formatPrice(service.price)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Capacity (guests)", "क्षमता (जना)")}</label>
        <Input name="capacity" type="number" min="1" max="500" defaultValue={service.capacity} />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Concurrent bookings allowed", "एकै समयमा कति बुकिङ")}</label>
        <Input name="venueCount" type="number" min="1" max="100" defaultValue={service.venueCount} />
        <p className="text-[11px] text-gray-400">
          {tr("1 = a booked time slot is blocked for everyone.", "१ = बुक भएपछि त्यो समय सबैका लागि बन्द हुन्छ।")}
        </p>
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Duration (hours) *", "अवधि (घण्टा) *")}</label>
        <Input name="slotDuration" type="number" min="1" max="24" defaultValue={Math.round(service.slotDurationMinutes / 60)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Available from", "उपलब्ध सुरु")}</label>
        <Input name="openingTime" type="time" step={900} defaultValue={minutesLabel(service.openingMinutes)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Available until", "उपलब्ध अन्त्य")}</label>
        <Input name="closingTime" type="time" step={900} defaultValue={minutesLabel(service.closingMinutes)} required />
      </div>
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-500">{tr("Image URL (optional)", "छवि लिंक (वैकल्पिक)")}</label>
        <Input name="imageUrl" type="url" defaultValue={service.imageUrl ?? ""} placeholder="https://example.com/room.jpg" />
      </div>
      <div className="space-y-1.5 sm:col-span-2 flex flex-col gap-2">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" name="isBookable" defaultChecked={service.isBookable} className="w-4 h-4 accent-orange-500" />
          {tr("Bookable online (uncheck for information-only listing)", "अनलाइन बुक गर्न मिल्ने (जानकारी मात्रका लागि नहटाउनुहोस्)")}
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" name="isActive" defaultChecked={service.isActive} className="w-4 h-4 accent-orange-500" />
          {tr("Visible to customers", "ग्राहकलाई देखिने")}
        </label>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <label className="text-xs font-medium text-gray-500">{tr("Description", "विवरण")}</label>
        <Textarea name="description" rows={3} defaultValue={service.description ?? ""} />
      </div>
    </>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <Link href={`${basePath}/services`} className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-orange-600">
        <ArrowLeft className="w-4 h-4" /> {tr("All services", "सबै सेवाहरू")}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0 overflow-hidden">
            {service.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={service.imageUrl} alt={service.name} className="w-full h-full object-cover" />
            ) : (
              React.createElement(typeIcon(service.type), { className: "w-6 h-6" })
            )}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-gray-900">{service.name}</h1>
              <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-green-100 text-green-700">{typeLabel(service.type, language)}</span>
              {!service.isActive && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-200 text-gray-600">{tr("hidden", "लुकाइएको")}</span>}
              {!service.isBookable && <span className="text-xs px-2 py-0.5 rounded-full bg-teal-100 text-teal-700">{tr("info only", "जानकारी मात्र")}</span>}
            </div>
            <p className="text-sm text-gray-500 mt-1">
              {currency} {formatPrice(service.price).toFixed(2)}
              {" · "}
              {tr("Service details and settings", "सेवा विवरण र सेटिङहरू")}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/r/${restaurant.slug}/book`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
          >
            <ExternalLink className="w-4 h-4" /> {tr("Preview booking page", "बुकिङ पृष्ठ हेर्नुहोस्")}
          </Link>
          <button
            onClick={() => setEditing((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium"
          >
            {editing ? <X className="w-4 h-4" /> : <Pencil className="w-4 h-4" />}
            {editing ? tr("Cancel", "रद्द गर्नुहोस्") : tr("Edit details", "विवरण सम्पादन")}
          </button>
        </div>
      </div>

      {/* Details or edit form */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        {editing ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveDetails(e.currentTarget);
            }}
            className="grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div className="sm:col-span-2">
              <h2 className="text-sm font-semibold text-gray-800">{tr("Edit service details", "सेवा विवरण सम्पादन")}</h2>
            </div>
            {detailFields}
            <div className="sm:col-span-2 flex gap-2 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />}
                {tr("Save changes", "परिवर्तन सुरक्षित गर्नुहोस्")}
              </button>
              <button type="button" onClick={() => setEditing(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm">
                {tr("Cancel", "रद्द गर्नुहोस्")}
              </button>
            </div>
          </form>
        ) : (
          <>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
                <Info className="w-4 h-4 text-orange-500" /> {tr("Overview", "विवरण")}
              </h2>
              <button onClick={toggleActive} className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50">
                {service.isActive ? tr("Hide from customers", "ग्राहकबाट लुकाउनुहोस्") : tr("Show to customers", "ग्राहकलाई देखाउनुहोस्")}
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Price", "मूल्य")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5">{currency} {formatPrice(service.price).toFixed(2)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Capacity", "क्षमता")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5"><Users className="w-3.5 h-3.5 text-gray-400" /> {service.capacity} {tr("guests", "जना")}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Concurrent bookings", "एकै समयमा बुकिङ")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5">
                  {service.venueCount}
                  {service.venueCount === 1 && (
                    <span className="ml-1 text-[11px] font-medium text-green-600">{tr("exclusive", "एकल")}</span>
                  )}
                </p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Slot duration", "स्लट अवधि")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5 flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-gray-400" /> {Math.round(service.slotDurationMinutes / 60)}h</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Open hours", "खुल्ने समय")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5">{minutesLabel(service.openingMinutes)}–{minutesLabel(service.closingMinutes)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Bookings", "बुकिङ")}</p>
                <p className="text-sm font-semibold text-gray-900 mt-0.5">{service._count?.bookings ?? 0}</p>
              </div>
            </div>
            {service.description && (
              <p className="text-sm text-gray-600 mt-4 whitespace-pre-line">{service.description}</p>
            )}
            {service.venueCount > 1 && (
              <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-800 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  {tr(
                    `Guests can book the same time slot up to ${service.venueCount} times at once. Set "Concurrent bookings allowed" to 1 if a booked slot should be blocked for everyone.`,
                    `ग्राहकहरूले एउटै समयमा ${service.venueCount} पटकसम्म बुक गर्न सक्छन्। बुक भएपछि त्यो समय सबैका लागि बन्द गर्न "एकै समयमा कति बुकिङ" १ राख्नुहोस्।`
                  )}
                </span>
              </div>
            )}
            {service.isBookable ? (
              <div className="mt-4 rounded-xl bg-green-50 border border-green-200 p-3 text-xs text-green-800 flex items-start gap-2">
                <CalendarCheck className="w-4 h-4 shrink-0 mt-0.5" />
                {tr("Customers can request bookings online.", "ग्राहकहरूले अनलाइन बुकिङ अनुरोध गर्न सक्छन्।")}
              </div>
            ) : (
              <div className="mt-4 rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs text-teal-800 flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                {tr("Information-only listing. Customers can see it but cannot book online.", "जानकारी मात्र। ग्राहकले हेर्न सक्छन् तर अनलाइन बुक गर्न सक्दैनन्।")}
              </div>
            )}
          </>
        )}
      </div>

      {/* Available booking hours */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <Clock className="w-4 h-4 text-orange-500" /> {tr("Available booking hours", "उपलब्ध बुकिङ समय")}
            </h2>
            <p className="text-xs text-gray-500 mt-1">
              {tr(
                "The time slots guests see are generated from these hours and the slot duration. Booked slots disappear automatically — these hours stay the same.",
                "ग्राहकले देख्ने समय स्लट यी समय र स्लट अवधिबाट बन्छन्। बुक भएका स्लट आफै हट्छन् — यी समय भने यथावत् रहन्छन्।"
              )}
            </p>
          </div>
          {!editingHours && (
            <button
              type="button"
              onClick={() => setEditingHours(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              <Pencil className="w-4 h-4" /> {tr("Change hours", "समय परिवर्तन")}
            </button>
          )}
        </div>

        {editingHours ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveHours(e.currentTarget);
            }}
            className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4"
          >
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">{tr("Available from", "उपलब्ध सुरु")}</label>
              <Input name="openingTime" type="time" step={900} defaultValue={minutesLabel(service.openingMinutes)} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500">{tr("Available until", "उपलब्ध अन्त्य")}</label>
              <Input name="closingTime" type="time" step={900} defaultValue={minutesLabel(service.closingMinutes)} required />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <button
                type="submit"
                disabled={savingHours}
                className="flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
              >
                {savingHours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
                {tr("Save hours", "समय सुरक्षित गर्नुहोस्")}
              </button>
              <button
                type="button"
                onClick={() => setEditingHours(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm"
              >
                {tr("Cancel", "रद्द गर्नुहोस्")}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-orange-50 border border-orange-100 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-orange-500">{tr("Open for bookings", "बुकिङका लागि खुला")}</p>
              <p className="text-lg font-bold text-gray-900">
                {minutesLabel(service.openingMinutes)} <span className="text-gray-400">–</span> {minutesLabel(service.closingMinutes)}
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 px-4 py-3">
              <p className="text-[11px] uppercase tracking-wide text-gray-400">{tr("Each slot", "प्रत्येक स्लट")}</p>
              <p className="text-lg font-bold text-gray-900">{Math.round(service.slotDurationMinutes / 60)}h</p>
            </div>
          </div>
        )}
      </div>

      {/* Pricing plans */}
      {service.type !== "ROOM" && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <BadgeCheck className="w-4 h-4 text-orange-500" /> {tr("Pricing plans", "मूल्य योजनाहरू")}
            </h2>
            <span className="text-xs text-gray-400">{tr("Hourly, monthly, 6 months…", "घण्टा, मासिक, ६ महिना…")}</span>
          </div>
          {service.plans.length === 0 ? (
            <p className="text-xs text-gray-500">{tr("No plans yet. The standard service price is used.", "अहिले कुनै योजना छैन। सामान्य सेवा मूल्य प्रयोग हुन्छ।")}</p>
          ) : (
            <div className="space-y-2">
              {service.plans.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-lg border border-gray-200 px-3 py-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800">
                      {p.name}
                      <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full ${p.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                        {p.isActive ? tr("active", "सक्रिय") : tr("hidden", "लुकाइएको")}
                      </span>
                    </p>
                    <p className="text-xs text-gray-500">
                      {formatPlanDuration(p.durationMinutes)} · {currency} {formatPrice(p.price).toFixed(2)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyPlanId === p.id}
                    onClick={() => togglePlan(p)}
                    className="px-2.5 py-1 rounded-md border border-gray-200 text-xs text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                  >
                    {p.isActive ? tr("Hide", "लुकाउनुहोस्") : tr("Show", "देखाउनुहोस्")}
                  </button>
                  <button
                    type="button"
                    disabled={busyPlanId === p.id}
                    onClick={() => removePlan(p)}
                    className="px-2.5 py-1 rounded-md border border-red-200 text-xs text-red-500 hover:bg-red-50 disabled:opacity-50"
                  >
                    {busyPlanId === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : tr("Delete", "मेट्नुहोस्")}
                  </button>
                </div>
              ))}
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addPlan(e.currentTarget);
            }}
            className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end border-t border-gray-100 pt-3"
          >
            <div className="space-y-1 sm:col-span-2">
              <label className="text-xs text-gray-500">{tr("Plan name", "योजना नाम")}</label>
              <Input name="planName" placeholder={tr("Monthly", "मासिक")} required />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-500">{tr("Duration", "अवधि")}</label>
              <Input name="planDuration" type="number" min="1" defaultValue="1" required />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-500">{tr("Unit", "इकाई")}</label>
              <select name="planUnit" defaultValue="hours" className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm">
                <option value="hours">{tr("Hours", "घण्टा")}</option>
                <option value="days">{tr("Days", "दिन")}</option>
                <option value="months">{tr("Months", "महिना")}</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs text-gray-500">{tr("Price", "मूल्य")}</label>
              <Input name="planPrice" type="number" min="0" step="0.01" defaultValue="0" required />
            </div>
            <button type="submit" className="flex items-center justify-center gap-1.5 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-medium">
              <Plus className="w-4 h-4" /> {tr("Add", "थप्नुहोस्")}
            </button>
          </form>
        </div>
      )}

      {/* Recent bookings */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-2">
            <CalendarCheck className="w-4 h-4 text-orange-500" /> {tr("Recent bookings", "हालका बुकिङहरू")}
          </h2>
          <Link href={`${basePath}/bookings`} className="text-xs font-medium text-orange-600 hover:underline">
            {tr("View all bookings", "सबै बुकिङ हेर्नुहोस्")} →
          </Link>
        </div>
        {recentBookings.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-4">{tr("No bookings for this service yet.", "यो सेवाको कुनै बुकिङ छैन।")}</p>
        ) : (
          <div className="divide-y divide-gray-100">
            {recentBookings.map((b) => (
              <div key={b.id} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-800 truncate">{b.contactName}</p>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${STATUS_STYLES[b.status] ?? "bg-gray-100 text-gray-600"}`}>
                      {orderStatusLabel(b.status, language)}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {b.bookingDate} · {minutesLabel(b.startMinutes)}–{minutesLabel(b.startMinutes + b.durationMinutes)}
                    {" · "}{b.guests} {tr("guests", "जना")}
                    {b.planName && <> · {b.planName}</>}
                    {b.amount != null && <> · {currency} {Number(b.amount).toFixed(2)}</>}
                  </p>
                  <p className="text-xs text-gray-400">{b.contactPhone}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Danger zone */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="text-sm font-semibold text-gray-800">{tr("Danger zone", "खतरा क्षेत्र")}</h2>
        <p className="text-xs text-gray-500 mt-1">
          {tr(
            "Deleting a service also removes its pricing plans. Services with booking history cannot be deleted — hide them instead.",
            "सेवा मेट्दा यसका मूल्य योजनाहरू पनि मेटिन्छन्। बुकिङ इतिहास भएका सेवा मेट्न सकिँदैन — लुकाउनुहोस्।"
          )}
        </p>
        <button
          onClick={deleteService}
          disabled={deletingService || (service._count?.bookings ?? 0) > 0}
          className="mt-3 flex items-center gap-2 px-3 py-2 rounded-lg border border-red-200 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
          title={(service._count?.bookings ?? 0) > 0 ? tr("This service has booking history", "यो सेवामा बुकिङ इतिहास छ") : undefined}
        >
          {deletingService ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
          {tr("Delete this service", "यो सेवा मेट्नुहोस्")}
        </button>
      </div>
    </div>
  );
}
