"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import type { Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useToast } from "@/components/ui/toast";
import Link from "next/link";
import { Plus, Building2, Users, QrCode, CheckCircle, XCircle, Loader2, Trash2, Pencil, CalendarCheck, Star, Clock3, ExternalLink } from "lucide-react";
import { slugify, formatDateShort } from "@/lib/utils";
import { planStyleVariant } from "@/lib/plan-catalog";
import { BRAND_PALETTES } from "@/lib/brand";
import { ATTENTION_DAYS, daysUntilExpiry } from "@/lib/super-admin-filters";

const businessSchema = z.object({
  name: z.string().min(2, "Name too short"),
  ownerName: z.string().min(1, "Required"),
  ownerEmail: z.string().email("Invalid email"),
  tempPassword: z.string().min(6, "Min 6 chars"),
  tableCount: z.coerce.number().int().min(0).max(200),
  phone: z.string().optional(),
  address: z.string().optional(),
  description: z.string().max(1000).optional(),
  plan: z.string().max(64).optional(),
  accountType: z.enum(["RESTAURANT", "RESORT", "BEAUTY_STUDIO", "GAME_PARLOUR", "POOL_HOUSE", "FITNESS_CLUB", "HANDICRAFT", "INFORMATION"]).default("RESTAURANT"),
  durationDays: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().min(1).max(3650).optional()),
  starNumber: z.coerce.number().int().min(1).max(10).optional().nullable(),
});

type BusinessForm = z.infer<typeof businessSchema>;

interface Business {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  tableLimit: number;
  isActive: boolean;
  plan: string;
  accountType: "RESTAURANT" | "RESORT" | "BEAUTY_STUDIO" | "GAME_PARLOUR" | "POOL_HOUSE" | "FITNESS_CLUB" | "HANDICRAFT" | "INFORMATION";
  planName?: string | null;
  bookingsEnabled: boolean;
  brandColor: string;
  subscriptionStatus: string | null;
  subscriptionExpiresAt: string | null;
  neverExpires: boolean;
  autoOff: boolean;
  starNumber: number | null;
  starNote: string | null;
  description: string | null;
  createdAt: string;
  ownerName?: string | null;
  ownerEmail?: string | null;
  _count: { tables: number; users: number; orders?: number; bookings?: number };
}

interface PlanOption {
  id: string;
  name: string;
  isVisible: boolean;
  isActive: boolean;
}

interface Props {
  businesses: Business[];
  plans: PlanOption[];
  /** True when the list is narrowed by a stat-card filter on the overview. */
  filtered?: boolean;
  emptyState?: { title: string; message: string };
}

const inputCls = "w-full bg-white/10 border border-white/20 text-white rounded-lg px-3 py-2 text-sm placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]";

function subscriptionInfo(r: Business): { label: string; className: string } {
  if (!r.isActive) return { label: "Inactive", className: "bg-red-500/20 text-red-400" };
  if (r.neverExpires) return { label: "Never expires", className: "bg-[#15803D]/20 text-green-400" };
  if (r.subscriptionExpiresAt) {
    const days = daysUntilExpiry(r.subscriptionExpiresAt);
    if (days == null) return { label: r.subscriptionStatus ?? "ACTIVE", className: "bg-white/10 text-white/70" };
    if (days < 0) return { label: `Expired ${Math.abs(days)}d ago · auto-off ${r.autoOff ? "ON" : "OFF"}`, className: "bg-red-500/20 text-red-400" };
    if (days < ATTENTION_DAYS) return { label: `${days}d left · auto-off ${r.autoOff ? "ON" : "OFF"}`, className: "bg-amber-500/20 text-amber-300" };
    return { label: `${days} days left`, className: "bg-[#15803D]/20 text-green-400" };
  }
  return { label: r.subscriptionStatus ?? "ACTIVE", className: "bg-white/10 text-white/70" };
}

export default function SuperAdminClient({ businesses, plans, filtered = false, emptyState }: Props) {
  const router = useRouter();
  const selectablePlans = plans.filter((p) => p.isVisible && p.isActive);
  const defaultPlanId = selectablePlans[0]?.id ?? "";
  const { toast } = useToast();
  const [, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [editing, setEditing] = useState<Business | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [neverExpiresDraft, setNeverExpiresDraft] = useState(false);
  const [subscriptionDaysDraft, setSubscriptionDaysDraft] = useState("30");

  const { register, handleSubmit, reset, watch, formState: { errors, isSubmitting } } =
    useForm<BusinessForm>({
      resolver: zodResolver(businessSchema) as unknown as Resolver<BusinessForm>,
      defaultValues: { tableCount: 0, plan: defaultPlanId, starNumber: null, accountType: "RESTAURANT" },
    });

  const name = watch("name");

  const usedStarNumbers = new Set(
    businesses.map((r) => r.starNumber).filter((n): n is number => n != null)
  );
  const freeStarNumbers = Array.from({ length: 10 }, (_, i) => i + 1).filter((n) => !usedStarNumbers.has(n));

  const patch = async (id: string, body: Record<string, unknown>) => {
    setBusyId(id);
    try {
      const res = await fetch(`/api/super-admin/restaurants/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return res;
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (id: string, current: boolean) => {
    const res = await patch(id, { isActive: !current });
    if (res.ok) {
      toast({ title: current ? "Business deactivated" : "Business activated", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json();
      toast({ title: "Error updating status", variant: "destructive", description: JSON.stringify(err.error) });
    }
  };

  const toggleBookings = async (id: string, current: boolean) => {
    const res = await patch(id, { bookingsEnabled: !current });
    if (res.ok) {
      toast({ title: `Bookings ${!current ? "enabled" : "disabled"}`, variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json();
      toast({ title: "Error updating bookings", variant: "destructive", description: JSON.stringify(err.error) });
    }
  };

  const extendDays = async (id: string, days: number) => {
    const res = await patch(id, { extendDays: days });
    toast(
      res.ok
        ? { title: `Subscription extended by ${days} days`, variant: "success" }
        : { title: "Could not extend subscription", variant: "destructive" }
    );
    if (res.ok) startTransition(() => router.refresh());
  };

  const assignNextStar = async (r: Business) => {
    const used = usedStarNumbers;
    for (let n = 1; n <= 10; n++) {
      if (!used.has(n)) {
        const res = await patch(r.id, { starNumber: n });
        toast(
          res.ok
            ? { title: `${r.name} is now Star #${n}`, variant: "success" }
            : { title: "Could not assign star", variant: "destructive" }
        );
        if (res.ok) startTransition(() => router.refresh());
        return;
      }
    }
    toast({ title: "All 10 star numbers are taken", variant: "destructive", description: "Remove a star first." });
  };

  const removeStar = async (r: Business) => {
    const res = await patch(r.id, { starNumber: null });
    toast(res.ok ? { title: `Star #${r.starNumber} removed`, variant: "success" } : { title: "Could not remove star", variant: "destructive" });
    if (res.ok) startTransition(() => router.refresh());
  };

  const deleteBusiness = async (id: string) => {
    setDeletingId(id);
    const res = await fetch(`/api/super-admin/restaurants/${id}`, { method: "DELETE" });
    setDeletingId(null);
    setConfirmDelete(null);
    if (res.ok) {
      toast({ title: "Business deleted", variant: "success" });
      startTransition(() => router.refresh());
    } else {
      const err = await res.json();
      toast({ title: "Failed to delete", variant: "destructive", description: err.error });
    }
  };

  const resetPassword = async (id: string) => {
    const password = window.prompt("Set a new temporary password for this business owner (minimum 8 characters):");
    if (!password) return;
    if (password.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    const res = await fetch(`/api/super-admin/restaurants/${id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    toast(res.ok ? { title: "Owner password reset", variant: "success" } : { title: "Could not reset password", variant: "destructive" });
  };

  const editBusiness = async (event: React.FormEvent<HTMLFormElement>, r: Business) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const neverExpires = form.get("neverExpires") === "on";
    const daysRaw = String(form.get("subscriptionDays") ?? "").trim();
    const body: Record<string, unknown> = {
      name: form.get("name"),
      phone: form.get("phone") || null,
      address: form.get("address") || null,
      tableLimit: Number(form.get("tableLimit")),
      plan: form.get("plan"),
      accountType: form.get("accountType"),
      bookingsEnabled: form.get("bookingsEnabled") === "on",
      brandColor: form.get("brandColor") || "orange",
      starNote: String(form.get("starNote") ?? "") || null,
    };
    const starRaw = String(form.get("starNumber") ?? "");
    body.starNumber = starRaw === "" ? null : Number(starRaw);

    if (neverExpires) {
      body.neverExpires = true;
    } else {
      const days = Number(daysRaw);
      if (daysRaw === "" || !Number.isInteger(days) || days < 1 || days > 3650) {
        toast({ title: "Enter how many days until auto-deactivation (1–3650)", variant: "destructive" });
        return;
      }
      body.subscriptionDays = days;
    }

    setEditSaving(true);
    const res = await fetch(`/api/super-admin/restaurants/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setEditSaving(false);
    if (res.ok) {
      toast({
        title: "Business updated",
        variant: "success",
        description: body.subscriptionDays
          ? `Will automatically deactivate in ${body.subscriptionDays} day${body.subscriptionDays === 1 ? "" : "s"} (data is kept).`
          : undefined,
      });
      startTransition(() => router.refresh());
      setEditing(null);
    } else {
      const err = await res.json();
      toast({ title: "Could not update business", variant: "destructive", description: JSON.stringify(err.error) });
    }
  };

  const onSubmit = async (data: BusinessForm) => {
    const res = await fetch("/api/super-admin/restaurants", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (res.ok) {
      toast({
        title: `${data.name} created!`,
        variant: "success",
        description: data.starNumber
          ? `Owner: ${data.ownerEmail} · Star #${data.starNumber}`
          : `Owner: ${data.ownerEmail} · ${data.plan || "no plan yet"}${data.durationDays ? ` · ${data.durationDays} days` : ""}`,
      });
      reset({ tableCount: 0, plan: defaultPlanId, starNumber: null, accountType: "RESTAURANT" });
      setShowForm(false);
      startTransition(() => router.refresh());
    } else {
      const err = await res.json();
      toast({ title: "Error", variant: "destructive", description: err.error ?? JSON.stringify(err) });
    }
  };

  return (
    <div className="space-y-6">
      {/* Plain-language help for every button on this page. */}
      <div className="rounded-2xl border border-purple-500/20 bg-[#7C3AED]/5 p-5">
        <ul className="grid gap-2 text-sm text-white/70 sm:grid-cols-2">
          <li><span className="text-white font-medium">Create business:</span> adds a new business, its owner login and its QR tables.</li>
          <li><span className="text-white font-medium">Edit details:</span> opens the form to change the name, plan, tables and set the subscription in days.</li>
          <li><span className="text-white font-medium">Activate / Deactivate:</span> turns the business&apos;s public menu on or off without deleting data.</li>
          <li><span className="text-white font-medium">Enable / Disable bookings:</span> lets guests book services, or hides booking.</li>
          <li><span className="text-white font-medium">Extend 30 days:</span> adds 30 days to the subscription end date.</li>
          <li><span className="text-white font-medium">Auto-deactivate in days:</span> sets how many days until the business is switched off automatically — its data is kept.</li>
          <li><span className="text-white font-medium">Give Star / Remove Star:</span> marks a founding customer or removes the mark.</li>
          <li><span className="text-white font-medium">Reset password:</span> sets a new login password for the owner.</li>
          <li><span className="text-white font-medium">Delete:</span> permanently removes the business and all its data.</li>
        </ul>
      </div>

      {/* Create Form */}
      {showForm ? (
        <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
          <h2 className="text-lg font-bold mb-5">Create New Business</h2>
          <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-1">
              <label className="text-sm text-white/70">Business Name *</label>
              <input {...register("name")} placeholder="Demo Momo House" className={inputCls} />
              {name && <p className="text-xs text-white/60">Slug: {slugify(name)}</p>}
              {errors.name && <p className="text-red-400 text-xs">{errors.name.message}</p>}
            </div>
            <div className="col-span-2 space-y-1">
              <label className="text-sm text-white/70">Short description</label>
              <input {...register("description")} placeholder="Authentic Nepali momo & fast food" className={inputCls} />
              {errors.description && <p className="text-red-400 text-xs">{errors.description.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Owner Name *</label>
              <input {...register("ownerName")} placeholder="Ram Bahadur" className={inputCls} />
              {errors.ownerName && <p className="text-red-400 text-xs">{errors.ownerName.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Owner Email *</label>
              <input type="email" {...register("ownerEmail")} placeholder="owner@business.com" className={inputCls} />
              {errors.ownerEmail && <p className="text-red-400 text-xs">{errors.ownerEmail.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Temporary Password *</label>
              <input type="text" {...register("tempPassword")} placeholder="TempPass123" className={inputCls} />
              {errors.tempPassword && <p className="text-red-400 text-xs">{errors.tempPassword.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Number of Tables</label>
              <input type="number" {...register("tableCount")} min={0} onWheel={(event) => event.currentTarget.blur()} className={inputCls} />
              {errors.tableCount && <p className="text-red-400 text-xs">{errors.tableCount.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Business type</label>
              <select {...register("accountType")} className={inputCls}>
                <option value="RESTAURANT">Restaurant / Cafe</option>
                <option value="HANDICRAFT">Handicrafts / Retail</option>
                <option value="BEAUTY_STUDIO">Beauty studio</option>
                <option value="RESORT">Resort / Accommodation</option>
                <option value="GAME_PARLOUR">Game parlour</option>
                <option value="POOL_HOUSE">Pool house</option>
                <option value="FITNESS_CLUB">Fitness club</option>
                <option value="INFORMATION">Information / Digital presence</option>
              </select>
              <p className="text-xs text-white/60">Controls catalogue labels and which restaurant-only fields are shown.</p>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Plan</label>
              <select {...register("plan")} className={inputCls} disabled={selectablePlans.length === 0}>
                {selectablePlans.length === 0 && <option value="">No plans yet — create one in Plans &amp; Pricing</option>}
                {selectablePlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>{plan.name}</option>
                ))}
              </select>
              <p className="text-xs text-white/60">
                Plans control what this business can do. Create or rename them in Plans &amp; Pricing.
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Subscription length (days, optional)</label>
              <input type="number" min={1} max={3650} {...register("durationDays")} onWheel={(event) => event.currentTarget.blur()} placeholder="auto (365 days)" className={inputCls} />
              {errors.durationDays && <p className="text-red-400 text-xs">{errors.durationDays.message}</p>}
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Star number (1–10, founding only)</label>
              <select {...register("starNumber")} className={inputCls}>
                <option value="">Not a founding customer</option>
                {freeStarNumbers.length === 0 ? (
                  <option value="" disabled>No star numbers free</option>
                ) : (
                  freeStarNumbers.map((n) => <option key={n} value={n}>Star # {n}</option>)
                )}
              </select>
              <p className="text-xs text-white/60">
                {freeStarNumbers.length > 0
                  ? `Free now: ${freeStarNumbers.map((n) => `#${n}`).join(", ")}`
                  : "All 10 star numbers are taken — remove one first."}
              </p>
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Phone</label>
              <input type="text" {...register("phone")} placeholder="98xxxxxxxx" className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-sm text-white/70">Location (Google Maps Link)</label>
              <input type="text" {...register("address")} placeholder="https://maps.google.com/..." className={inputCls} />
            </div>
            <div className="col-span-2 flex gap-3 pt-2">
              <button type="submit" disabled={isSubmitting}
                className="flex items-center gap-2 px-6 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg font-medium text-sm transition-colors disabled:opacity-50">
                {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Create business
              </button>
              <button type="button" onClick={() => { setShowForm(false); reset({ tableCount: 0, plan: defaultPlanId, starNumber: null }); }}
                className="px-6 py-2.5 border border-white/20 text-white/70 rounded-lg text-sm hover:border-white/40 transition-colors">
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-white/60">
            {businesses.length} business{businesses.length === 1 ? "" : "s"}
            {filtered ? " match this filter" : " on the platform"}
          </p>
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-xl font-medium text-sm transition-colors">
            <Plus className="w-4 h-4" />
            Create business
          </button>
        </div>
      )}

      {/* Businesses list */}
      {businesses.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/15 bg-white/5 px-6 py-14 text-center">
          <div className="w-12 h-12 mx-auto rounded-xl bg-[#7C3AED]/20 flex items-center justify-center">
            <Building2 className="w-6 h-6 text-[#C4B5FD]" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-white">
            {emptyState?.title ?? "No businesses yet"}
          </h2>
          <p className="mt-1 text-sm text-white/60 max-w-md mx-auto">
            {emptyState?.message ?? "Create your first business to get started."}
          </p>
        </div>
      ) : (
      <div className="space-y-3">
        {businesses.map((r) => {
          const planStyle = planStyleVariant(r.plan, r.planName);
          const sub = subscriptionInfo(r);
          return (
            <div key={r.id} className="bg-white/5 border border-white/10 rounded-xl p-5">
              {editing?.id === r.id && (
                <form onSubmit={(event) => editBusiness(event, r)} className="mb-4 grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-purple-500/30 bg-[#7C3AED]/10 p-4">
                  <p className="md:col-span-2 text-sm font-semibold text-purple-200">Edit business details &amp; subscription</p>
                  <input name="name" defaultValue={r.name} required className={inputCls} placeholder="Business name" />
                  <input name="phone" defaultValue={r.phone ?? ""} className={inputCls} placeholder="Phone" />
                  <input name="address" defaultValue={r.address ?? ""} className={inputCls} placeholder="Address" />
                  <input name="tableLimit" type="number" min="1" max="200" defaultValue={r.tableLimit} onWheel={(event) => event.currentTarget.blur()} required className={inputCls} placeholder="QR table limit" />
                  <select name="accountType" defaultValue={r.accountType} className={inputCls}>
                    <option value="RESTAURANT">Restaurant / Cafe</option>
                    <option value="HANDICRAFT">Handicrafts / Retail</option>
                    <option value="BEAUTY_STUDIO">Beauty studio</option>
                    <option value="RESORT">Resort / Accommodation</option>
                    <option value="GAME_PARLOUR">Game parlour</option>
                    <option value="POOL_HOUSE">Pool house</option>
                    <option value="FITNESS_CLUB">Fitness club</option>
                    <option value="INFORMATION">Information / Digital presence</option>
                  </select>
                  <select name="plan" defaultValue={r.plan || ""} className={inputCls}>
                    <option value="">No plan</option>
                    {selectablePlans.map((plan) => (
                      <option key={plan.id} value={plan.id}>{plan.name}</option>
                    ))}
                    {r.plan && !selectablePlans.some((p) => p.id === r.plan) && (
                      <option value={r.plan}>Keep current ({r.planName || r.plan})</option>
                    )}
                  </select>
                  <select name="brandColor" defaultValue={r.brandColor || "orange"} className={inputCls}>
                    {BRAND_PALETTES.map((palette) => (
                      <option key={palette.key} value={palette.key}>{palette.label}</option>
                    ))}
                  </select>
                  <select name="starNumber" defaultValue={r.starNumber ?? ""} className={inputCls}>
                    <option value="">Not a star (first-10 off)</option>
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n} disabled={r.starNumber !== n && usedStarNumbers.has(n)}>
                        Star # {n}{r.starNumber === n ? " (current)" : usedStarNumbers.has(n) ? " — taken" : ""}
                      </option>
                    ))}
                  </select>
                  <input name="starNote" defaultValue={r.starNote ?? ""} className={inputCls} placeholder="Star note (optional)" />
                  <div className="space-y-1">
                    <label className="text-sm text-white/70">Turn off after (days)</label>
                    <input
                      name="subscriptionDays"
                      type="number"
                      min="1"
                      max="3650"
                      value={subscriptionDaysDraft}
                      disabled={neverExpiresDraft}
                      onChange={(event) => setSubscriptionDaysDraft(event.target.value)}
                      placeholder="e.g. 30"
                      onWheel={(event) => event.currentTarget.blur()}
                      className={`${inputCls} disabled:cursor-not-allowed disabled:opacity-50`}
                    />
                  </div>
                  <div className="flex items-center gap-4 text-sm text-purple-100 flex-wrap">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        name="neverExpires"
                        checked={neverExpiresDraft}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setNeverExpiresDraft(checked);
                          if (!checked && !subscriptionDaysDraft) setSubscriptionDaysDraft("30");
                        }}
                        className="w-4 h-4 accent-purple-500"
                      />
                      Never expires
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" name="bookingsEnabled" defaultChecked={r.bookingsEnabled} className="w-4 h-4 accent-purple-500" />
                      Enable bookings
                    </label>
                  </div>
                  <p className="md:col-span-2 text-xs text-purple-200/80">
                    Set the number of days until this business is automatically <strong>deactivated</strong> (its data is never deleted).
                    Check &ldquo;Never expires&rdquo; to keep it on indefinitely. The limit controls the maximum number of QR tables
                    the business can create. Assigning a star number puts the business on the STAR plan with an active, never-expiring subscription.
                  </p>
                  <div className="md:col-span-2 flex gap-2">
                    <button disabled={editSaving} className="px-4 py-2 rounded-lg bg-[#7C3AED] text-sm font-medium text-white disabled:opacity-50">
                      {editSaving ? <Loader2 className="w-4 h-4 inline animate-spin mr-1" /> : null}Save changes
                    </button>
                    <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-white/20 text-sm">Cancel</button>
                  </div>
                </form>
              )}
              {/* Confirm delete overlay */}
              {confirmDelete === r.id && (
                <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center justify-between gap-3">
                  <p className="text-red-300 text-sm font-medium">⚠️ Permanently delete <strong>{r.name}</strong> and all its data?</p>
                  <div className="flex gap-2 shrink-0">
                    <button
                      onClick={() => deleteBusiness(r.id)}
                      disabled={deletingId === r.id}
                      className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-lg text-xs font-medium flex items-center gap-1"
                    >
                      {deletingId === r.id ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                      Yes, Delete
                    </button>
                    <button onClick={() => setConfirmDelete(null)} className="px-3 py-1.5 border border-white/20 text-white/70 rounded-lg text-xs">Cancel</button>
                  </div>
                </div>
              )}
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-[#7C3AED]/20 flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6 text-[#A78BFA]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link href={`/super-admin/restaurants/${r.id}`} className="font-semibold text-white hover:text-[#C4B5FD] transition-colors">
                      {r.name}
                    </Link>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${r.isActive ? "bg-[#15803D]/20 text-green-400" : "bg-red-500/20 text-red-400"}`}>
                      {r.isActive ? "Active" : "Inactive"}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${planStyle.badge}`}>{planStyle.label}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/75">{r.accountType.replaceAll("_", " ").toLowerCase()}</span>
                    {r.starNumber != null && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#7C3AED]/20 text-[#C4B5FD] border border-purple-500/40">
                        ⭐ Star #{r.starNumber}
                      </span>
                    )}
                    <span className={`text-xs px-2 py-0.5 rounded-full ${sub.className}`}>{sub.label}</span>
                  </div>
                  <p className="text-xs text-white/60">
                    /{r.slug} · joined {formatDateShort(r.createdAt)}
                  </p>
                  {(r.ownerName || r.ownerEmail) && (
                    <p className="text-xs text-white/70 truncate">
                      <span className="inline-flex items-center gap-1 font-medium text-[#C4B5FD]"><Users className="w-3 h-3" /> {r.ownerName || "Owner"}</span>
                      <span className="text-white/60"> · <a href={`mailto:${r.ownerEmail ?? ""}`} className="text-white/70 hover:text-white">{r.ownerEmail ?? "—"}</a></span>
                    </p>
                  )}
                  {r.description && <p className="text-xs text-white/60 truncate">{r.description}</p>}
                  {r.starNote && <p className="text-xs text-white/60 italic">Star note: {r.starNote}</p>}
                  <div className="flex items-center gap-3 mt-1 text-xs text-white/60 flex-wrap">
                    <span className="flex items-center gap-1"><QrCode className="w-3 h-3" /> {r._count.tables} / {r.tableLimit} QR tables</span>
                    <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {r._count.users} users</span>
                    {r._count.orders !== undefined && <span className="flex items-center gap-1">{r._count.orders} orders</span>}
                    {r.bookingsEnabled && <span className="flex items-center gap-1"><CalendarCheck className="w-3 h-3" /> Bookings on</span>}
                    {!r.neverExpires && (
                      <span className={`flex items-center gap-1 ${r.autoOff ? "text-amber-300/80" : "text-white/60"}`}>
                        <Clock3 className="w-3 h-3" /> auto-off {r.autoOff ? "on" : "off"}
                      </span>
                    )}
                    {r.phone && <span>📞 {r.phone}</span>}
                  </div>
                </div>
                <div className="flex flex-col gap-2 shrink-0">
                  <Link href={`/super-admin/restaurants/${r.id}`} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-purple-500/40 text-[#C4B5FD] hover:bg-[#7C3AED]/10"><ExternalLink className="w-3.5 h-3.5" /> Manage</Link>
                  <button
                    onClick={() => {
                      setEditing(r);
                      setNeverExpiresDraft(r.neverExpires);
                      setSubscriptionDaysDraft(r.neverExpires ? "30" : String(Math.max(1, daysUntilExpiry(r.subscriptionExpiresAt) ?? 30)));
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/20 text-white/85 hover:bg-white/10"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit details
                  </button>
                  <button
                    onClick={() => (r.starNumber != null ? removeStar(r) : assignNextStar(r))}
                    disabled={busyId === r.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-purple-500/30 text-[#C4B5FD] hover:bg-[#7C3AED]/10 disabled:opacity-50"
                  >
                    <Star className="w-3.5 h-3.5" /> {r.starNumber != null ? `Remove Star #${r.starNumber}` : "Give Star"}
                  </button>
                  <button
                    onClick={() => extendDays(r.id, 30)}
                    disabled={busyId === r.id}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-white/20 text-white/85 hover:bg-white/10 disabled:opacity-50"
                  >
                    <Clock3 className="w-3.5 h-3.5" /> Extend 30 days
                  </button>
                  <button onClick={() => toggleBookings(r.id, r.bookingsEnabled)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      r.bookingsEnabled ? "border border-purple-500/30 text-[#C4B5FD] hover:bg-[#7C3AED]/10" : "border border-white/20 text-white/85 hover:bg-white/10"
                    }`}>
                    <CalendarCheck className="w-3.5 h-3.5" /> {r.bookingsEnabled ? "Disable bookings" : "Enable bookings"}
                  </button>
                  <button onClick={() => toggleActive(r.id, r.isActive)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      r.isActive ? "border border-red-500/30 text-red-400 hover:bg-red-500/10" : "border border-green-500/30 text-green-400 hover:bg-[#15803D]/10"
                    }`}>
                    {r.isActive ? <><XCircle className="w-3.5 h-3.5" />Deactivate</> : <><CheckCircle className="w-3.5 h-3.5" />Activate</>}
                  </button>
                  <button onClick={() => resetPassword(r.id)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#7C3AED]/30 text-orange-300 hover:bg-[#7C3AED]/10"><Users className="w-3.5 h-3.5" /> Reset password</button>
                  <button onClick={() => setConfirmDelete(confirmDelete === r.id ? null : r.id)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-red-500/20 text-red-400 hover:bg-red-500/10 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" /> Delete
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