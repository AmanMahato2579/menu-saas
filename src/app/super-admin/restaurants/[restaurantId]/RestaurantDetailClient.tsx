"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useToast } from "@/components/ui/toast";
import {
  Building2,
  CalendarCheck,
  CheckCircle,
  Clock3,
  ExternalLink,
  Globe,
  Loader2,
  QrCode,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { FEATURE_CATALOG, planStyleVariant } from "@/lib/plan-catalog";
import { ATTENTION_DAYS, daysUntilExpiry } from "@/lib/super-admin-filters";
import { actionLabel } from "@/lib/activity-labels";
import { formatDateShort, formatDateTimeShort } from "@/lib/utils";
import BackButton from "@/components/super-admin/BackButton";

interface BusinessUser {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
}

interface ActivityRow {
  id: string;
  action: string;
  detail: string | null;
  createdAt: string;
}

interface BusinessDetail {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  openingHours: string | null;
  language: string;
  brandColor: string;
  isActive: boolean;
  plan: string;
  subscriptionStatus: string | null;
  subscriptionStart: string | null;
  subscriptionExpiresAt: string | null;
  neverExpires: boolean;
  autoOff: boolean;
  starNumber: number | null;
  starNote: string | null;
  featureOverrides: string | null;
  tableLimit: number;
  bookingsEnabled: boolean;
  createdAt: string;
  users: BusinessUser[];
  _count: { tables: number; users: number; orders: number; bookings: number };
}

interface Props {
  business: BusinessDetail;
  activity: ActivityRow[];
  features: Record<string, boolean>;
  planBaseline: Record<string, boolean>;
  planName: string | null;
  planActive: boolean | null;
}

function subscriptionInfo(r: BusinessDetail): { label: string; className: string } {
  if (!r.isActive) return { label: "Inactive", className: "bg-red-500/20 text-red-400" };
  if (r.neverExpires) return { label: "Never expires", className: "bg-[#15803D]/20 text-green-400" };
  if (r.subscriptionExpiresAt) {
    const days = daysUntilExpiry(r.subscriptionExpiresAt) ?? 0;
    if (days < 0) {
      return {
        label: `Expired ${Math.abs(days)}d ago · auto-off ${r.autoOff ? "ON" : "OFF"}`,
        className: "bg-red-500/20 text-red-400",
      };
    }
    if (days < ATTENTION_DAYS) {
      return {
        label: `${days}d left · auto-off ${r.autoOff ? "ON" : "OFF"}`,
        className: "bg-amber-500/20 text-amber-300",
      };
    }
    return {
      label: `${days} days left`,
      className: "bg-[#15803D]/20 text-green-400",
    };
  }
  return { label: r.subscriptionStatus ?? "ACTIVE", className: "bg-white/10 text-white/70" };
}

export default function BusinessDetailClient({
  business: r,
  activity,
  features,
  planBaseline,
  planName,
  planActive,
}: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const [, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [subscriptionDays, setSubscriptionDays] = useState(
    r.neverExpires ? "" : String(Math.max(1, daysUntilExpiry(r.subscriptionExpiresAt) ?? 30))
  );
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [togglingFeature, setTogglingFeature] = useState<string | null>(null);

  const planStyle = planStyleVariant(r.plan);
  const sub = subscriptionInfo(r);
  let overrides: Record<string, boolean> = {};
  try {
    const parsed = JSON.parse(r.featureOverrides ?? "{}");
    if (parsed && typeof parsed === "object") {
      overrides = Object.fromEntries(
        Object.entries(parsed).filter(([, value]) => typeof value === "boolean")
      ) as Record<string, boolean>;
    }
  } catch {
    overrides = {};
  }

  const patch = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/super-admin/restaurants/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const err = await res.json();
        toast({ title: "Error", variant: "destructive", description: JSON.stringify(err.error) });
        return false;
      }
      startTransition(() => router.refresh());
      return true;
    } finally {
      setBusy(false);
    }
  };

  const setAutoDeactivate = async () => {
    const days = Number(subscriptionDays);
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      toast({ title: "Enter a valid number of days (1–3650)", variant: "destructive" });
      return;
    }
    const ok = await patch({ subscriptionDays: days });
    if (ok) {
      toast({
        title: `Will auto-deactivate in ${days} day${days === 1 ? "" : "s"}`,
        description: "On expiry the business is deactivated — its data is kept.",
        variant: "success",
      });
    }
  };

  const toggleFeature = async (key: string, label: string, current: boolean) => {
    setTogglingFeature(key);
    const ok = await patch({ featureOverrides: { [key]: !current } });
    setTogglingFeature(null);
    if (ok) {
      toast({ title: `${label} ${!current ? "enabled" : "disabled"}`, variant: "success" });
    }
  };

  const resetFeatureOverride = async (key: string, label: string) => {
    setTogglingFeature(key);
    const ok = await patch({ featureOverrides: { [key]: null } });
    setTogglingFeature(null);
    if (ok) toast({ title: `${label} override reset`, variant: "success" });
  };

  const resetPassword = async () => {
    const password = window.prompt("Set a new temporary password for this business owner (minimum 8 characters):");
    if (!password) return;
    if (password.length < 8) {
      toast({ title: "Password must be at least 8 characters", variant: "destructive" });
      return;
    }
    const res = await fetch(`/api/super-admin/restaurants/${r.id}/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    toast(
      res.ok
        ? { title: "Owner password reset", description: "Existing logins were signed out.", variant: "success" }
        : { title: "Could not reset password", variant: "destructive" }
    );
    startTransition(() => router.refresh());
  };

  const deleteBusiness = async () => {
    setBusy(true);
    const res = await fetch(`/api/super-admin/restaurants/${r.id}`, { method: "DELETE" });
    setBusy(false);
    if (res.ok) {
      toast({ title: "Business deleted", variant: "success" });
      router.push("/super-admin/restaurants");
    } else {
      const err = await res.json();
      toast({ title: "Failed to delete", variant: "destructive", description: err.error });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <BackButton fallbackHref="/super-admin/restaurants" />
        <span className="text-sm text-white/70">{r.name}</span>
      </div>

      {/* Header card */}
      <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/20 flex items-center justify-center shrink-0">
              <Building2 className="w-7 h-7 text-[#A78BFA]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold">{r.name}</h1>
                <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${planStyle.badge}`}>{planStyle.label}</span>
                {r.starNumber != null && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-[#7C3AED]/20 text-[#C4B5FD] border border-purple-500/40">
                    ⭐ Star #{r.starNumber}
                  </span>
                )}
                <span className={`text-xs px-2 py-0.5 rounded-full ${sub.className}`}>{sub.label}</span>
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                /{r.slug} · joined {formatDateShort(r.createdAt)}
              </p>
              {r.description && <p className="text-sm text-white/70 mt-2 max-w-xl">{r.description}</p>}
            </div>
          </div>
          <div className="flex flex-col gap-2 items-end">
            <Link
              target="_blank"
              href={`/r/${r.slug}`}
              className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/20 text-sm text-white/85 hover:bg-white/10"
            >
              <Globe className="w-4 h-4" /> View public menu
            </Link>
            <div className="flex gap-2 flex-wrap justify-end">
              <button
                onClick={() => patch({ isActive: !r.isActive })}
                disabled={busy}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors disabled:opacity-50 ${
                  r.isActive
                    ? "border-red-500/30 text-red-400 hover:bg-red-500/10"
                    : "border-green-500/30 text-green-400 hover:bg-[#15803D]/10"
                }`}
              >
                {r.isActive ? <><XCircle className="w-3.5 h-3.5" /> Deactivate</> : <><CheckCircle className="w-3.5 h-3.5" /> Activate</>}
              </button>
              <button
                onClick={resetPassword}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-[#7C3AED]/30 text-orange-300 hover:bg-primary/10"
              >
                <Users className="w-3.5 h-3.5" /> Reset password
              </button>
              <button
                onClick={() => setConfirmDelete(true)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-red-500/20 text-red-400 hover:bg-red-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        </div>

        {confirmDelete && (
          <div className="mt-4 p-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center justify-between gap-3 flex-wrap">
            <p className="text-red-300 text-sm font-medium">
              ⚠️ Permanently delete <strong>{r.name}</strong> and all its data?
            </p>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={deleteBusiness}
                disabled={busy}
                className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-lg text-xs font-medium flex items-center gap-1"
              >
                {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : null} Yes, Delete
              </button>
              <button
                onClick={() => setConfirmDelete(false)}
                className="px-3 py-1.5 border border-white/20 text-white/70 rounded-lg text-xs"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Feature access — the Business-model equivalent of platform product grants */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
              <h2 className="text-lg font-bold">Feature access</h2>
              <p className="text-xs text-muted-foreground">
                Plan + business override = effective access.
              </p>
            </div>
            <div className="mb-4 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-white/70">
                Plan: {planName ?? planStyle.label}
              </span>
              {planActive === false && (
                <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-amber-300">
                  Plan inactive — fallback access may apply
                </span>
              )}
              {Object.keys(overrides).length > 0 && (
                <span className="rounded-full border border-purple-500/30 bg-purple-500/10 px-3 py-1 text-purple-200">
                  {Object.keys(overrides).length} business override{Object.keys(overrides).length === 1 ? "" : "s"}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {FEATURE_CATALOG.map((f) => {
                const on = features[f.key] === true;
                const planOn = planBaseline[f.key] === true;
                const override = overrides[f.key];
                const hasOverride = typeof override === "boolean";
                return (
                  <div
                    key={f.key}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                      on ? "border-white/20 bg-white/5" : "border-white/10 opacity-60"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${on ? "bg-[#7C3AED]/20 text-[#C4B5FD]" : "bg-white/10 text-muted-foreground"}`}>
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-medium text-sm truncate">{f.label}</p>
                        <p className="text-[10px] text-muted-foreground">
                          Plan {planOn ? "on" : "off"} · {hasOverride ? `Override ${override ? "on" : "off"}` : "Inherited"}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {hasOverride && (
                        <button
                          type="button"
                          onClick={() => resetFeatureOverride(f.key, f.label)}
                          disabled={togglingFeature === f.key || busy}
                          className="text-[10px] text-purple-200 underline underline-offset-2 disabled:opacity-50"
                        >
                          Reset
                        </button>
                      )}
                      <button
                        onClick={() => toggleFeature(f.key, f.label, on)}
                        disabled={togglingFeature === f.key || busy}
                        className={`relative w-12 h-6 rounded-full transition-colors disabled:opacity-50 ${
                          on ? "bg-[#7C3AED]" : "bg-white/15"
                        }`}
                        aria-label={`Toggle ${f.label}`}
                      >
                        <span
                          className={`absolute top-0.5 w-5 h-5 rounded-full bg-card transition-all ${
                            on ? "left-[26px]" : "left-0.5"
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Usage */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-4">Usage</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><QrCode className="w-3 h-3" /> QR tables</p>
                <p className="text-xl font-bold mt-1">{r._count.tables} / {r.tableLimit}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><CheckCircle className="w-3 h-3" /> Orders</p>
                <p className="text-xl font-bold mt-1">{r._count.orders}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-muted-foreground flex items-center gap-1"><CalendarCheck className="w-3 h-3" /> Bookings</p>
                <p className="text-xl font-bold mt-1">{r._count.bookings}</p>
              </div>
            </div>
          </div>

          {/* Recent activity */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-4">Recent platform activity</h2>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No platform actions recorded for this business yet.</p>
            ) : (
              <div className="space-y-2">
                {activity.map((a) => (
                  <div key={a.id} className="flex items-start gap-3 text-sm">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />
                    <div>
                      <span className="text-white/85">{actionLabel(a.action)}</span>
                      {a.detail && <span className="text-muted-foreground"> — {a.detail}</span>}
                      <span className="text-muted-foreground text-xs block">
                        {formatDateTimeShort(a.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          {/* Subscription */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-4">Subscription</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Status</span><span>{r.subscriptionStatus ?? "ACTIVE"}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Never expires</span><span>{r.neverExpires ? "Yes" : "No"}</span></div>
              <div className="flex justify-between gap-3"><span className="text-muted-foreground">Auto-off on expiry</span><span>{r.autoOff ? "On" : "Off"}</span></div>
              {r.subscriptionExpiresAt && (
                <>
                  <div className="flex justify-between gap-3">
                    <span className="text-muted-foreground">Expires</span>
                    <span>{formatDateShort(r.subscriptionExpiresAt)}</span>
                  </div>
                  {!r.neverExpires && (
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">Time left</span>
                      <span>{Math.max(0, daysUntilExpiry(r.subscriptionExpiresAt) ?? 0)} days</span>
                    </div>
                  )}
                </>
              )}
              {r.starNote && <p className="text-xs text-muted-foreground italic mt-2">Star note: {r.starNote}</p>}
            </div>
            <div className="mt-4 rounded-xl border border-purple-500/25 bg-[#7C3AED]/10 p-3 space-y-2">
              <label className="text-sm text-white/80 block">Turn off after (days)</label>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={subscriptionDays}
                  onChange={(e) => setSubscriptionDays(e.target.value)}
                  onWheel={(event) => event.currentTarget.blur()}
                  placeholder="e.g. 30"
                  className="flex-1 min-w-0 bg-white/10 border border-white/20 text-white rounded-lg px-3 py-2 text-sm placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]"
                />
                <button
                  onClick={setAutoDeactivate}
                  disabled={busy}
                  className="px-3 py-2 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-sm font-medium text-white disabled:opacity-50 shrink-0"
                >
                  Set auto-deactivate
                </button>
              </div>
              <p className="text-xs text-purple-200/80">
                When the countdown ends, the business is <strong>deactivated</strong> (switched off), never deleted.
              </p>
            </div>
            <div className="mt-4 space-y-2">
              <button
                onClick={() => patch({ extendDays: 30 })}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-white/20 text-sm text-white/85 hover:bg-white/10 disabled:opacity-50"
              >
                <Clock3 className="w-4 h-4" /> Extend 30 days
              </button>
              <button
                onClick={() => patch({ extendDays: 90 })}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-white/20 text-sm text-white/85 hover:bg-white/10 disabled:opacity-50"
              >
                <Clock3 className="w-4 h-4" /> Extend 90 days
              </button>
              <button
                onClick={() => patch({ neverExpires: true })}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-white/20 text-sm text-white/85 hover:bg-white/10 disabled:opacity-50"
              >
                <Star className="w-4 h-4" /> Make never-expiring
              </button>
              <button
                onClick={() => patch({ autoOff: !r.autoOff })}
                disabled={busy}
                className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-white/20 text-sm text-white/85 hover:bg-white/10 disabled:opacity-50"
              >
                <Clock3 className="w-4 h-4" /> Turn auto-off {r.autoOff ? "off" : "on"}
              </button>
            </div>
          </div>

          {/* Owners & users */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <h2 className="text-lg font-bold mb-4">Owners &amp; users</h2>
            <div className="space-y-3">
              {r.users.map((u) => (
                <div key={u.id} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#7C3AED]/20 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4 text-[#C4B5FD]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{u.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{u.email}</p>
                  </div>
                  <span className="ml-auto text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-white/70">{u.role}</span>
                </div>
              ))}
              {r.users.length === 0 && <p className="text-sm text-muted-foreground">No users yet.</p>}
            </div>
            <Link
              target="_blank"
              href={`/r/${r.slug}`}
              className="mt-4 flex items-center gap-2 text-xs text-[#C4B5FD] hover:text-purple-200"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Public menu live at /r/{r.slug}
            </Link>
          </div>

          {/* Contact */}
          {(r.phone || r.address || r.openingHours) && (
            <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
              <h2 className="text-lg font-bold mb-3">Contact</h2>
              <div className="space-y-1 text-sm text-white/70">
                {r.phone && <p>📞 {r.phone}</p>}
                {r.openingHours && <p>🕒 {r.openingHours}</p>}
                {r.address && <p className="break-words">📍 {r.address}</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
