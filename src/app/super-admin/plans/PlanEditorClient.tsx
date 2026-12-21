"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { Save, Loader2, BadgeCheck, Plus, Trash2, X } from "lucide-react";
import { NEW_PLAN_FEATURE_KEYS } from "@/lib/plan-catalog";

interface PlanRow {
  id: string;
  name: string;
  description: string | null;
  priceMonthly: string | number | null;
  priceYearly: string | number | null;
  featureKeys: string;
  limitKeys: string;
  sortOrder: number;
  isVisible: boolean;
  isActive: boolean;
  restaurantCount?: number;
}

interface FeatureDef {
  key: string;
  label: string;
  group: "menu" | "ordering" | "operations";
}

interface GroupDef {
  key: FeatureDef["group"];
  label: string;
}

interface LimitDef {
  key: string;
  label: string;
}

interface Props {
  plans: PlanRow[];
  features: FeatureDef[];
  groups: GroupDef[];
  limits: LimitDef[];
}

interface Draft {
  id: string;
  name: string;
  description: string | null;
  priceMonthly: number | null;
  priceYearly: number | null;
  featureKeys: Set<string>;
  limitKeys: Record<string, number>;
  isVisible: boolean;
  isActive: boolean;
}

const ALL = "ALL_CURRENT_FEATURES";

function parseFeatures(json: string): Set<string> {
  try {
    const arr = JSON.parse(json);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

function parseLimits(json: string): Record<string, number> {
  try {
    const obj = JSON.parse(json);
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function toDraft(plan: PlanRow): Draft {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    priceMonthly: plan.priceMonthly == null ? null : Number(plan.priceMonthly),
    priceYearly: plan.priceYearly == null ? null : Number(plan.priceYearly),
    featureKeys: parseFeatures(plan.featureKeys),
    limitKeys: parseLimits(plan.limitKeys),
    isVisible: plan.isVisible,
    isActive: plan.isActive,
  };
}

const cardCls = "bg-white/5 border border-white/10 rounded-2xl p-5";
const inputCls = "w-full bg-white/10 border border-white/20 text-white rounded-lg px-3 py-2 text-sm placeholder:text-white/50 focus:outline-none focus:ring-1 focus:ring-[#7C3AED]";

export default function PlanEditorClient({ plans, features, groups }: Props) {
  const router = useRouter();
  const { toast } = useToast();

  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(plans.map((p) => [p.id, toDraft(p)]))
  );
  const [order, setOrder] = useState<string[]>(() => plans.map((p) => p.id));
  const [counts, setCounts] = useState<Record<string, number>>(() =>
    Object.fromEntries(plans.map((p) => [p.id, p.restaurantCount ?? 0]))
  );
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // "Create plan" form state.
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newMonthly, setNewMonthly] = useState("");
  const [newYearly, setNewYearly] = useState("");
  const [newQrTables, setNewQrTables] = useState("10");
  const [newGrantAll, setNewGrantAll] = useState(false);

  const setDraft = (id: string, patch: Partial<Draft>) =>
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const toggleFeature = (draft: Draft, key: string) => {
    const next = new Set(draft.featureKeys);
    if (next.has(ALL)) {
      next.clear();
      features.forEach((f) => f.key !== key && next.add(f.key));
    } else if (next.has(key)) {
      next.delete(key);
      if (next.size === 0) next.add(ALL);
    } else {
      next.add(key);
    }
    setDraft(draft.id, { featureKeys: next });
  };

  const toggleAll = (draft: Draft, enabled: boolean) => {
    const next = new Set(draft.featureKeys);
    if (enabled) {
      next.clear();
      next.add(ALL);
    } else {
      next.delete(ALL);
    }
    setDraft(draft.id, { featureKeys: next });
  };

  const save = async (draft: Draft) => {
    if (!draft.name.trim()) {
      toast({ title: "Please give the plan a name", variant: "destructive" });
      return;
    }
    setSavingId(draft.id);
    try {
      const featuresArr = draft.featureKeys.has(ALL) ? [ALL] : [...draft.featureKeys];
      const res = await fetch("/api/super-admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: draft.id,
          name: draft.name.trim(),
          description: draft.description,
          priceMonthly: draft.priceMonthly,
          priceYearly: draft.priceYearly,
          featureKeys: featuresArr.length === 0 ? ALL : featuresArr,
          limitKeys: draft.limitKeys,
          isVisible: draft.isVisible,
          isActive: draft.isActive,
        }),
      });
      if (res.ok) {
        toast({ title: `${draft.name.trim()} saved`, variant: "success" });
        router.refresh();
      } else {
        const err = await res.json();
        toast({ title: "Could not save plan", variant: "destructive", description: String(err.error ?? JSON.stringify(err)) });
      }
    } finally {
      setSavingId(null);
    }
  };

  const remove = async (draft: Draft) => {
    if (!window.confirm(`Delete the plan "${draft.name}"? This cannot be undone.`)) return;
    setDeletingId(draft.id);
    try {
      const res = await fetch(`/api/super-admin/plans?id=${encodeURIComponent(draft.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast({ title: `${draft.name} deleted`, variant: "success" });
        setOrder((prev) => prev.filter((id) => id !== draft.id));
        setDrafts((prev) => {
          const next = { ...prev };
          delete next[draft.id];
          return next;
        });
        setCounts((prev) => {
          const next = { ...prev };
          delete next[draft.id];
          return next;
        });
        router.refresh();
      } else {
        const err = await res.json();
        toast({ title: "Could not delete plan", variant: "destructive", description: String(err.error ?? "Unknown error") });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const create = async () => {
    if (!newName.trim()) {
      toast({ title: "Please give the new plan a name", variant: "destructive" });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/super-admin/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          description: newDescription.trim() || null,
          priceMonthly: newMonthly === "" ? null : Number(newMonthly),
          priceYearly: newYearly === "" ? null : Number(newYearly),
          featureKeys: newGrantAll ? [ALL] : NEW_PLAN_FEATURE_KEYS,
          limitKeys: { qrTables: Number(newQrTables) > 0 ? Math.floor(Number(newQrTables)) : 10 },
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        toast({ title: "Could not create plan", variant: "destructive", description: String(body.error ?? "Unknown error") });
        return;
      }
      setDrafts((prev) => ({ ...prev, [body.id]: toDraft(body) }));
      setOrder((prev) => [...prev, body.id]);
      setCounts((prev) => ({ ...prev, [body.id]: 0 }));
      setNewName("");
      setNewDescription("");
      setNewMonthly("");
      setNewYearly("");
      setNewQrTables("10");
      setNewGrantAll(false);
      setCreateOpen(false);
      toast({ title: `Plan "${body.name}" created`, variant: "success", description: "Now choose what it unlocks and save it." });
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Plain-language help for every control on this page. */}
      <div className="rounded-2xl border border-purple-500/20 bg-[#7C3AED]/5 p-5">
        <ul className="grid gap-2 text-sm text-white/70 sm:grid-cols-2">
          <li><span className="text-white font-medium">Create plan:</span> makes a brand-new empty plan. You choose its name, price and features.</li>
          <li><span className="text-white font-medium">Save changes:</span> stores the name, price and features you picked for that plan.</li>
          <li><span className="text-white font-medium">Delete plan:</span> removes a plan for good. It only works when no restaurant is using it.</li>
          <li><span className="text-white font-medium">Visible:</span> shows the plan in the plan list when you add a restaurant.</li>
          <li><span className="text-white font-medium">Active:</span> makes the plan&apos;s rules actually apply to the restaurants on it.</li>
          <li><span className="text-white font-medium">Grant everything:</span> gives the plan every feature now and any feature added later.</li>
        </ul>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Your plans</h2>
          <p className="text-sm text-muted-foreground">
            You start with no plans. Create exactly what you need and name it yourself.
          </p>
        </div>
        <button
          onClick={() => setCreateOpen((v) => !v)}
          className="flex items-center gap-2 px-4 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg font-medium text-sm transition-colors"
        >
          {createOpen ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          {createOpen ? "Cancel" : "Create plan"}
        </button>
      </div>

      {createOpen && (
        <div className={cardCls}>
          <h3 className="font-semibold mb-1">Create a new plan</h3>
          <p className="text-xs text-muted-foreground mb-4">
            Give it any name you like. It starts as a view-only menu, then tick the features you want.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Plan name (you choose)</label>
              <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Weekend Pass" className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Short description (optional)</label>
              <input value={newDescription} onChange={(e) => setNewDescription(e.target.value)} placeholder="What this plan is for" className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Monthly price (Rs., optional)</label>
              <input type="number" min={0} step="0.01" value={newMonthly} onChange={(e) => setNewMonthly(e.target.value)} onWheel={(event) => event.currentTarget.blur()} className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Yearly price (Rs., optional)</label>
              <input type="number" min={0} step="0.01" value={newYearly} onChange={(e) => setNewYearly(e.target.value)} onWheel={(event) => event.currentTarget.blur()} className={inputCls} />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Maximum QR tables</label>
              <input type="number" min={1} max={500} value={newQrTables} onChange={(e) => setNewQrTables(e.target.value)} onWheel={(event) => event.currentTarget.blur()} className={inputCls} />
            </div>
            <label className="flex items-center gap-2 text-sm text-white/85 self-end pb-2 cursor-pointer">
              <input type="checkbox" checked={newGrantAll} onChange={(e) => setNewGrantAll(e.target.checked)} className="w-4 h-4 accent-purple-500" />
              Give it every feature (you can change this later)
            </label>
          </div>
          <div className="flex justify-end mt-4">
            <button
              onClick={create}
              disabled={creating}
              className="flex items-center gap-2 px-5 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg font-medium text-sm disabled:opacity-50 transition-colors"
            >
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              Create plan
            </button>
          </div>
        </div>
      )}

      {order.length === 0 && !createOpen && (
        <div className={`${cardCls} text-center py-10`}>
          <BadgeCheck className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-white/70 font-medium">No plans yet</p>
          <p className="text-sm text-muted-foreground mt-1">Click <span className="text-white">Create plan</span> above to make your first one.</p>
        </div>
      )}

      {order.map((id) => {
        const draft = drafts[id];
        if (!draft) return null;
        const allOn = draft.featureKeys.has(ALL);
        const usedBy = counts[id] ?? 0;
        return (
          <div key={id} className={`${cardCls} ${!draft.isActive ? "opacity-60" : ""}`}>
            <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
              <div className="flex items-center gap-3 flex-1 min-w-[240px]">
                <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/20 flex items-center justify-center shrink-0">
                  <BadgeCheck className="w-5 h-5 text-[#C4B5FD]" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-white/70 border border-white/10">{draft.id}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground">
                      Used by {usedBy} restaurant{usedBy === 1 ? "" : "s"}
                    </span>
                    {draft.isVisible ? (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[#15803D]/20 text-green-400">Listed</span>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground">Hidden</span>
                    )}
                  </div>
                  <label className="block text-xs text-muted-foreground mt-2">Plan name (you choose)</label>
                  <input
                    value={draft.name}
                    onChange={(e) => setDraft(draft.id, { name: e.target.value })}
                    placeholder="Plan name"
                    className={`${inputCls} mt-1 font-semibold`}
                  />
                  <input
                    value={draft.description ?? ""}
                    onChange={(e) => setDraft(draft.id, { description: e.target.value })}
                    placeholder="Short description (optional)"
                    className={`${inputCls} mt-2 text-xs`}
                  />
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <label className="flex items-center gap-1.5 text-white/70 cursor-pointer" title="Show this plan in the plan list when adding a restaurant.">
                  <input type="checkbox" checked={draft.isVisible} onChange={(e) => setDraft(draft.id, { isVisible: e.target.checked })} className="w-4 h-4 accent-purple-500" />
                  Visible
                </label>
                <label className="flex items-center gap-1.5 text-white/70 cursor-pointer" title="Apply this plan's rules to the restaurants using it.">
                  <input type="checkbox" checked={draft.isActive} onChange={(e) => setDraft(draft.id, { isActive: e.target.checked })} className="w-4 h-4 accent-purple-500" />
                  Active
                </label>
                <button
                  onClick={() => remove(draft)}
                  disabled={deletingId === draft.id || usedBy > 0}
                  title={usedBy > 0 ? `Move the ${usedBy} restaurant(s) on this plan to another plan before deleting.` : "Delete this plan for good."}
                  className="flex items-center gap-1.5 text-red-400 hover:text-red-300 disabled:opacity-40 disabled:cursor-not-allowed text-sm"
                >
                  {deletingId === draft.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                  Delete
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Monthly price (Rs.)</label>
                <input
                  type="number" min={0} step="0.01"
                  value={draft.priceMonthly ?? ""}
                  onChange={(e) => setDraft(draft.id, { priceMonthly: e.target.value === "" ? null : Number(e.target.value) })}
                  onWheel={(event) => event.currentTarget.blur()}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Yearly price (Rs.)</label>
                <input
                  type="number" min={0} step="0.01"
                  value={draft.priceYearly ?? ""}
                  onChange={(e) => setDraft(draft.id, { priceYearly: e.target.value === "" ? null : Number(e.target.value) })}
                  onWheel={(event) => event.currentTarget.blur()}
                  className={inputCls}
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-muted-foreground">Maximum QR tables</label>
                <input
                  type="number" min={1} max={500}
                  value={draft.limitKeys.qrTables ?? 0}
                  onChange={(e) => {
                    const value = Number(e.target.value);
                    if (Number.isFinite(value)) setDraft(draft.id, { limitKeys: { ...draft.limitKeys, qrTables: value } });
                  }}
                  onWheel={(event) => event.currentTarget.blur()}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="mb-4 flex items-center justify-between">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">Features in this plan</p>
              {!allOn && (
                <button onClick={() => toggleAll(draft, true)} className="text-xs text-[#C4B5FD] hover:text-purple-200 underline underline-offset-2">
                  Grant everything
                </button>
              )}
              {allOn && (
                <button onClick={() => toggleAll(draft, false)} className="text-xs text-muted-foreground hover:text-white/70 underline underline-offset-2">
                  Choose features one by one
                </button>
              )}
            </div>

            {allOn ? (
              <div className="rounded-xl border border-purple-500/30 bg-[#7C3AED]/10 px-4 py-3 text-sm text-purple-200">
                This plan gets every current and future feature automatically.
              </div>
            ) : (
              <div className="space-y-4">
                {groups.map((group) => (
                  <div key={group.key}>
                    <p className="text-xs font-medium text-white/70 mb-2">{group.label}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {features.filter((f) => f.group === group.key).map((feature) => (
                        <label key={feature.key} className="flex items-center gap-2 text-sm text-white/85 cursor-pointer rounded-lg border border-white/10 bg-white/5 px-3 py-2 hover:bg-white/10 transition-colors">
                          <input
                            type="checkbox"
                            checked={draft.featureKeys.has(feature.key)}
                            onChange={() => toggleFeature(draft, feature.key)}
                            className="w-4 h-4 accent-purple-500"
                          />
                          {feature.label}
                          <span className="ml-auto text-[10px] text-muted-foreground">{feature.key}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 mt-5">
              <span className="text-xs text-muted-foreground mr-auto">Save stores your changes. Delete only works when no restaurant uses this plan.</span>
              <button
                onClick={() => save(draft)}
                disabled={savingId === draft.id}
                className="flex items-center gap-2 px-5 py-2 bg-[#7C3AED] hover:bg-[#6D28D9] text-white rounded-lg font-medium text-sm disabled:opacity-50 transition-colors"
              >
                {savingId === draft.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save changes
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
