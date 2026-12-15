"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRightLeft, Loader2, Table2, Users, X } from "lucide-react";
import { t } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";

interface Occupancy {
  id: string;
  tableNumber: number;
  isActive: boolean;
  session: {
    id: string;
    customerName: string | null;
    _count: { orders: number };
  } | null;
}

export interface TransferResult {
  action: "MOVE" | "SWAP" | "MERGE";
  targetTableId: string;
  targetTableNumber: number;
  fromTableNumber: number;
  movedOrders?: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  currentTableId: string;
  currentTableNumber: number;
  lang?: string;
  onDone: (result: TransferResult) => void;
}

export default function TransferTableModal({
  open,
  onClose,
  sessionId,
  currentTableId,
  currentTableNumber,
  lang = "EN",
  onDone,
}: Props) {
  const { toast } = useToast();
  const [tables, setTables] = useState<Occupancy[] | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const loading = tables === null && !error;

  const reset = () => {
    setTables(null);
    setError(null);
    setReason("");
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    fetch("/api/admin/tables/occupancy", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Could not load tables"))))
      .then((data: Occupancy[]) => {
        if (!cancelled) setTables(data);
      })
      .catch(() => {
        if (!cancelled) {
          setError(t(lang, "Could not load tables. Please retry.", "टेबलहरू लोड गर्न सकिएन।"));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, lang]);

  if (!open) return null;

  const others = (tables ?? []).filter((table) => table.id !== currentTableId);
  const free = others.filter((table) => !table.session && table.isActive);
  const occupied = others.filter((table) => table.session);

  const submit = async (
    action: "move" | "swap" | "merge",
    target: { tableId?: string; sessionId?: string },
    key: string
  ) => {
    if (action === "merge") {
      const ok = window.confirm(
        t(
          lang,
          "Merge this bill into the other table's bill? All orders will move to the other table and this session will close.",
          "यो बिल अर्को टेबलको बिलमा मिलाउने हो? सबै अर्डर अर्को टेबलमा जानेछन् र यो सेसन बन्द हुनेछ।"
        )
      );
      if (!ok) return;
    }

    setPending(key);
    setError(null);
    try {
      const res = await fetch(`/api/admin/sessions/${sessionId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "move" ? { toTableId: target.tableId } : { toSessionId: target.sessionId }),
          reason: reason.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? t(lang, "Could not complete the transfer.", "स्थानान्तरण गर्न सकिएन।"));
        return;
      }

      const result = data as TransferResult;
      toast({
        title:
          action === "merge"
            ? t(lang, `Bill merged into Table ${result.targetTableNumber}`, `बिल टेबल ${result.targetTableNumber} मा मिलाइयो`)
            : action === "swap"
              ? t(lang, `Tables ${result.fromTableNumber} ↔ ${result.targetTableNumber} swapped`, `टेबल ${result.fromTableNumber} ↔ ${result.targetTableNumber} साटियो`)
              : t(lang, `Table ${result.fromTableNumber} moved to Table ${result.targetTableNumber}`, `टेबल ${result.fromTableNumber} बाट टेबल ${result.targetTableNumber} मा सारियो`),
        variant: "success",
      });
      setReason("");
      setTables(null);
      onDone(result);
    } catch {
      setError(t(lang, "Network error. Please retry.", "नेटवर्क त्रुटि। फेरि प्रयास गर्नुहोस्।"));
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-card rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
            <ArrowRightLeft className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h2 className="text-lg font-black text-foreground">
              {t(lang, "Move / merge table", "टेबल सार्नुहोस् / मिलाउनुहोस्")}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {t(
                lang,
                `Table ${currentTableNumber}'s orders and bill stay together.`,
                `टेबल ${currentTableNumber} का अर्डर र बिल सँगै रहन्छन्।`
              )}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="w-8 h-8 rounded-full bg-muted hover:bg-muted flex items-center justify-center text-muted-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div>
            <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
              {t(lang, "Reason (optional)", "कारण (वैकल्पिक)")}
            </label>
            <input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={300}
              placeholder={t(lang, "e.g. guests requested a window table", "जस्तै: पाहुनाले झ्यालको टेबल मागे")}
              className="mt-1.5 w-full h-10 rounded-xl border border-border px-3 text-sm outline-none focus:border-orange-400"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-[#FECACA] text-[#DC2626] text-sm px-3 py-2.5">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin mr-2" /> {t(lang, "Loading tables…", "टेबलहरू लोड हुँदै…")}
            </div>
          ) : (
            <>
              <section className="space-y-2">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Table2 className="w-3.5 h-3.5" /> {t(lang, "Free tables — move here", "खाली टेबल — यहाँ सार्नुहोस्")}
                </h3>
                {free.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t(lang, "No free tables right now.", "अहिले कुनै खाली टेबल छैन।")}
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {free.map((table) => (
                      <button
                        key={table.id}
                        onClick={() => submit("move", { tableId: table.id }, `move-${table.id}`)}
                        disabled={!!pending}
                        className="rounded-xl border border-[#BBF7D0] bg-[#DCFCE7] hover:bg-[#DCFCE7] px-3 py-2.5 text-sm font-bold text-[#15803D] flex items-center justify-between disabled:opacity-60"
                      >
                        <span>{t(lang, "Table", "टेबल")} {table.tableNumber}</span>
                        {pending === `move-${table.id}` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <ArrowRightLeft className="w-4 h-4" />
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" /> {t(lang, "Occupied tables — swap or merge", "भरिएका टेबल — साट्नुहोस् वा मिलाउनुहोस्")}
                </h3>
                {occupied.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t(lang, "No other occupied tables.", "अरू कुनै भरिएको टेबल छैन।")}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {occupied.map((table) => (
                      <div key={table.id} className="rounded-xl border border-border p-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-foreground">
                              {t(lang, "Table", "टेबल")} {table.tableNumber}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {table.session?.customerName || t(lang, "Guest", "पाहुना")} ·{" "}
                              {table.session?._count.orders ?? 0} {t(lang, "orders", "अर्डर")}
                            </p>
                          </div>
                          <div className="flex gap-2 shrink-0">
                            <button
                              onClick={() => submit("swap", { sessionId: table.session!.id }, `swap-${table.id}`)}
                              disabled={!!pending}
                              className="h-9 px-3 rounded-lg border border-primary/20 bg-primary/10 text-foreground text-xs font-bold hover:bg-primary/10 disabled:opacity-60 flex items-center gap-1"
                            >
                              {pending === `swap-${table.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              {t(lang, "Swap", "साट्नु")}
                            </button>
                            <button
                              onClick={() => submit("merge", { sessionId: table.session!.id }, `merge-${table.id}`)}
                              disabled={!!pending}
                              className="h-9 px-3 rounded-lg border border-primary/20 bg-muted text-primary-text text-xs font-bold hover:bg-primary/10 disabled:opacity-60 flex items-center gap-1"
                            >
                              {pending === `merge-${table.id}` && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              {t(lang, "Merge bill", "बिल मिलाउनु")}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
