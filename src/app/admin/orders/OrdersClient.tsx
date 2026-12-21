"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { cn, formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { useToast } from "@/components/ui/toast";
import { computeBill, flattenSessionOrders } from "@/lib/session-math";
import type { SessionBill, SessionOrder } from "@/lib/session-math";
import { downloadCsv, todayStamp } from "@/lib/csv";
import ItemActions from "@/components/admin/ItemActions";
import BillModal from "@/components/admin/BillModal";
import StatusChip from "@/components/admin/StatusChip";
import StatusSteps from "@/components/admin/StatusSteps";
import { Check, Loader2, Users, Receipt, ClipboardList, AlertTriangle, Download, Plus } from "lucide-react";

interface SessionItemData {
  id: string;
  menuItemName: string;
  variantName?: string | null;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  isSpicy: boolean;
  note: string | null;
  status: string;
  servedQuantity: number;
  menuItem?: { requiresPreparation?: boolean | null } | null;
}

interface OrderData {
  id: string;
  orderNumber: number;
  status: string;
  source: string;
  createdAt: string;
  orderItems: SessionItemData[];
}

interface SessionData {
  id: string;
  status: string;
  customerName: string | null;
  applyTax: boolean;
  applyServiceCharge: boolean;
  startedAt: string;
  table: { tableNumber: number };
  orders: OrderData[];
}

interface Restaurant {
  id: string;
  name: string;
  currency: string;
  isTaxEnabled: boolean;
  taxRate: number;
  isServiceChargeEnabled: boolean;
  serviceChargeRate: number;
  language?: string;
}

interface Props {
  sessions: SessionData[];
  restaurant?: Restaurant;
  /** Session to bring into view when the dashboard links to a specific table. */
  focusSessionId?: string;
}

export default function OrdersClient({ sessions, restaurant, focusSessionId }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const lang = restaurant?.language ?? "EN";
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [billFor, setBillFor] = useState<{ session: SessionData; bill: SessionBill } | null>(null);
  const [view, setView] = useState<"running" | "all">("running");
  const [, startTransition] = useTransition();

  // Auto-refresh via router.refresh() so the kitchen always sees the latest item states.
  useEffect(() => {
    const interval = setInterval(() => {
      if (!updatingOrderId) startTransition(() => router.refresh());
    }, 3000);
    return () => clearInterval(interval);
  }, [router, updatingOrderId]);

  const changeOrderStatus = async (orderId: string, status: string) => {
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed");
      toast({
        title:
          status === "ACCEPTED"
            ? t(lang, "Order accepted ✓", "अर्डर स्वीकृत ✓")
            : t(lang, "Order rejected", "अर्डर अस्वीकृत"),
        variant: status === "ACCEPTED" ? "success" : "destructive",
      });
      startTransition(() => router.refresh());
    } catch {
      toast({ title: t(lang, "Error", "त्रुटि"), variant: "destructive", description: t(lang, "Could not update the order.", "अर्डर अपडेट गर्न सकिएन।") });
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const derived = useMemo(() => {
    const visible = sessions.filter((s) => (view === "running" ? s.status === "ACTIVE" : true));
    const withStats = visible.map((s) => {
      const items = flattenSessionOrders(s.orders as unknown as SessionOrder[]);
      const bill = computeBill(items, {
        currency: restaurant?.currency ?? "NPR",
        isTaxEnabled: restaurant?.isTaxEnabled ?? false,
        taxRate: Number(restaurant?.taxRate ?? 0),
        isServiceChargeEnabled: restaurant?.isServiceChargeEnabled ?? false,
        serviceChargeRate: Number(restaurant?.serviceChargeRate ?? 0),
        applyTax: s.applyTax,
        applyServiceCharge: s.applyServiceCharge,
      });
      const pendingOrders = s.orders.filter((o) => o.status === "PENDING").length;
      // Priority is derived from real work: unaccepted orders first, then
      // kitchen waiters, then on-track tables, then closed sessions.
      const priority = pendingOrders > 0
        ? 0
        : s.status === "ACTIVE" && bill.unservedCount > 0
          ? 1
          : s.status === "ACTIVE"
            ? 2
            : 3;
      return { session: s, items, bill, pendingOrders, priority };
    });
    withStats.sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (a.bill.unservedCount !== b.bill.unservedCount) return b.bill.unservedCount - a.bill.unservedCount;
      return new Date(b.session.startedAt).getTime() - new Date(a.session.startedAt).getTime();
    });
    // A dashboard row links to the exact session it describes.
    if (focusSessionId) {
      const index = withStats.findIndex((x) => x.session.id === focusSessionId);
      if (index > 0) withStats.unshift(...withStats.splice(index, 1));
    }
    const totalUnserved = withStats.filter((x) => x.session.status === "ACTIVE").reduce((sum, x) => sum + x.bill.unservedCount, 0);
    return { withStats, totalUnserved, visibleCount: withStats.length };
  }, [sessions, view, restaurant, focusSessionId]);

  const open = derived.withStats;

  useEffect(() => {
    if (!focusSessionId) return;
    const frame = requestAnimationFrame(() => {
      const target = Array.from(document.querySelectorAll<HTMLElement>("[data-session-id]")).find(
        (node) => node.dataset.sessionId === focusSessionId
      );
      target?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusSessionId, view, open.length]);

  const exportOrders = () => {
    const rows: (string | number | null | undefined)[][] = [
      [
        "Table",
        "Session status",
        "Customer",
        "Order #",
        "Order status",
        "Item",
        "Variant",
        "Qty",
        "Unit price",
        "Subtotal",
        "Spicy",
        "Note",
        "Session total",
        "Started at",
      ],
    ];
    for (const { session, items, bill } of derived.withStats) {
      if (items.length === 0) {
        rows.push([
          session.table.tableNumber,
          session.status,
          session.customerName ?? "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          "",
          bill.total,
          session.startedAt,
        ]);
        continue;
      }
      for (const item of items) {
        rows.push([
          session.table.tableNumber,
          session.status,
          session.customerName ?? "",
          item.orderNumber,
          item.orderStatus,
          item.menuItemName,
          item.variantName ?? "",
          item.quantity,
          item.unitPrice,
          item.subtotal,
          item.isSpicy ? "Yes" : "No",
          item.note ?? "",
          bill.total,
          session.startedAt,
        ]);
      }
    }
    downloadCsv(`orders-${view}-${todayStamp()}.csv`, rows);
  };

  const renderPendingCallout = (s: SessionData) => {
    const pendingOrders = s.orders.filter((o) => o.status === "PENDING");
    if (pendingOrders.length === 0) return null;
    return (
      <div className="status-pending rounded-xl p-3 space-y-2">
        <p className="text-xs font-bold text-[#B45309] flex items-center gap-1.5">
          <AlertTriangle className="w-4 h-4" /> {t(lang, "Awaiting acceptance — customer order(s)", "स्वीकारको पर्खाइमा — ग्राहकको अर्डर")}
          <span className="step-pill ml-auto" data-state="current">
            {t(lang, "Needs action", "कार्य आवश्यक")}
          </span>
        </p>
        {pendingOrders.map((order) => (
          <div key={order.id} className="flex items-center justify-between gap-2">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground">#{order.orderNumber}</p>
              <p className="text-xs text-muted-foreground truncate">
                {order.orderItems.map((i) => `${i.menuItemName}×${i.quantity}`).join(", ")}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => changeOrderStatus(order.id, "ACCEPTED")}
                disabled={updatingOrderId === order.id}
                className="h-9 px-4 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-bold flex items-center gap-1 disabled:opacity-50"
              >
                {updatingOrderId === order.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                {t(lang, "Accept", "स्वीकार गर्नुहोस्")}
              </button>
              <button
                onClick={() => {
                  if (window.confirm(t(lang, "Reject this order?", "यो अर्डर अस्वीकार गर्ने हो?"))) changeOrderStatus(order.id, "REJECTED");
                }}
                disabled={updatingOrderId === order.id}
                className="h-9 px-4 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEE2E2] text-xs font-bold disabled:opacity-50"
              >
                {t(lang, "Reject", "अस्वीकार")}
              </button>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderItemSection = (label: string, itemList: typeof derived.withStats[0]["items"], ringClass: string) => {
    if (itemList.length === 0) return null;
    return (
      <div>
        <div className="flex items-center gap-2 mb-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${ringClass}`} />
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-wide">
            {label} ({itemList.length})
          </p>
        </div>
        <div className="space-y-2">
          {itemList.map((item) => (
            <ItemActions key={item.id} item={item} currency={restaurant?.currency ?? "NPR"} lang={lang} onChange={() => startTransition(() => router.refresh())} />
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Filter tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setView("running")}
          className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
            view === "running" ? "bg-primary text-primary-foreground shadow-md" : "bg-muted text-foreground hover:bg-muted"
          }`}
        >
          {t(lang, "Running", "चालू")} {derived.visibleCount > 0 && view === "running" && `(${derived.visibleCount})`}
        </button>
        <button
          onClick={() => setView("all")}
          className={`px-4 py-2 rounded-full text-sm font-semibold transition-all ${
            view === "all" ? "bg-primary text-primary-foreground shadow-md" : "bg-muted text-foreground hover:bg-muted"
          }`}
        >
          {t(lang, "All Sessions (24h)", "सबै सेसनहरू (२४ घण्टा)")} {view === "all" && `(${derived.visibleCount})`}
        </button>
        <button
          onClick={exportOrders}
          className="ml-auto flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold border border-border bg-card text-foreground hover:bg-muted/40"
        >
          <Download className="w-4 h-4" />
          {t(lang, "Export CSV", "CSV निर्यात")}
        </button>
      </div>

      {derived.totalUnserved > 0 && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-2.5 text-sm text-sky-800 font-semibold flex items-center gap-2">
          🏃 {derived.totalUnserved} {t(lang, "item(s) waiting in the preparation queue", "वस्तुहरू तयारी क्युमा पर्खिरहेका छन्")}
        </div>
      )}

      {open.length === 0 ? (
        <div className="text-center py-16 bg-card rounded-2xl border border-dashed border-border">
          <ClipboardList className="h-10 w-10 text-primary-text mx-auto mb-3" />
          <p className="text-base font-semibold text-foreground">
            {view === "running"
              ? t(lang, "No active orders right now", "अहिले कुनै चालू अर्डर छैन")
              : t(lang, "No sessions in the last 24 hours", "पछिल्लो २४ घण्टामा कुनै सेसन छैन")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {t(lang, "Start a session from the service desk when guests are ready to order.", "पाहुनाहरू अर्डर गर्न तयार भएपछि सेवा डेस्कबाट सेसन सुरु गर्नुहोस्।")}
          </p>
          <Link
            href="/admin/service"
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-4 w-4" /> {t(lang, "Take an order", "अर्डर लिनुहोस्")}
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
          {open.map(({ session, items, bill, pendingOrders }) => (
            <div
              key={session.id}
              data-session-id={session.id}
              className={cn(
                "rounded-2xl border bg-card p-4 space-y-3 transition-[border-color,box-shadow] duration-150 hover:border-primary/30 hover:shadow-sm",
                session.id === focusSessionId ? "border-primary/60 ring-2 ring-primary/15" : "border-border"
              )}
            >
              {/* Session header */}
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-lg font-semibold text-foreground font-heading">Table {session.table.tableNumber}</span>
                  <StatusChip
                    status={session.status === "ACTIVE" ? "READY" : "COMPLETED"}
                    label={t(lang, session.status === "ACTIVE" ? "Open" : "Closed", session.status === "ACTIVE" ? "खुला" : "बन्द")}
                  />
                  {session.customerName && (
                    <span className="text-xs text-primary-text bg-muted px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Users className="w-3 h-3" /> {session.customerName}
                    </span>
                  )}
                  <span
                    className="step-pill"
                    data-state={pendingOrders > 0 ? "current" : session.status === "ACTIVE" && bill.unservedCount > 0 ? "todo" : "done"}
                  >
                    {pendingOrders > 0
                      ? t(lang, "Needs action", "कार्य आवश्यक")
                      : session.status === "ACTIVE" && bill.unservedCount > 0
                        ? t(lang, "Waiting", "पर्खिरहेको")
                        : session.status === "ACTIVE"
                          ? t(lang, "On track", "ठीक चलिरहेको")
                          : t(lang, "Done", "सम्पन्न")}
                  </span>
                </div>
                <span className="text-xs text-muted-foreground font-medium">{session.orders.length} {session.orders.length === 1 ? t(lang, "order", "अर्डर") : t(lang, "orders", "अर्डरहरू")}</span>
              </div>

              <StatusSteps
                steps={[
                  { label: t(lang, "Received", "प्राप्त"), state: items.length > 0 ? "done" : "todo" },
                  {
                    label: t(lang, "Preparing", "तयारीमा"),
                    state: bill.preparing.length > 0 ? "current" : bill.served.length > 0 || items.length === 0 ? "done" : "todo",
                  },
                  {
                    label: t(lang, "Served", "सेवा भयो"),
                    state: bill.served.length > 0 && bill.unservedCount === 0 ? "done" : bill.served.length > 0 ? "current" : "todo",
                  },
                ]}
              />

              {/* Pending acceptance */}
              {renderPendingCallout(session)}

              {/* Item sections */}
              {renderItemSection(t(lang, "New", "नयाँ"), items.filter((i) => i.status === "NEW"), "bg-sky-500")}
              {renderItemSection(t(lang, "Preparing", "तयारीमा"), items.filter((i) => i.status === "PREPARING"), "bg-primary")}
              {renderItemSection(t(lang, "Served", "सेवा भयो"), items.filter((i) => i.status === "SERVED"), "bg-[#15803D]")}
              {items.filter((i) => i.status === "CANCELLED").length > 0 &&
                renderItemSection(t(lang, "Cancelled", "रद्द"), items.filter((i) => i.status === "CANCELLED"), "bg-red-400")}

              {items.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4 italic">—</p>
              )}

              {/* Footer: bill */}
              <div className="border-t pt-3 flex items-center justify-between">
                <span className="text-sm font-bold text-foreground">
                  {t(lang, "Total", "कुल")}: {formatCurrency(bill.total, restaurant?.currency)}
                </span>
                <button
                  onClick={() => setBillFor({ session, bill })}
                  className="h-9 px-3.5 rounded-lg bg-[#166534] hover:bg-[#14532d] text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Receipt className="w-4 h-4" /> {t(lang, "Bill", "बिल")}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {billFor && (
        <BillModal
          open
          onClose={() => setBillFor(null)}
          sessionId={billFor.session.id}
          tableNumber={billFor.session.table.tableNumber}
          isClosed={billFor.session.status === "CLOSED"}
          ordersCount={billFor.session.orders.length}
          bill={billFor.bill}
          currency={restaurant?.currency ?? "NPR"}
          lang={lang}
          taxEnabled={restaurant?.isTaxEnabled ?? false}
          taxRate={Number(restaurant?.taxRate ?? 0)}
          serviceChargeEnabled={restaurant?.isServiceChargeEnabled ?? false}
          serviceChargeRate={Number(restaurant?.serviceChargeRate ?? 0)}
          applyTax={billFor.session.applyTax}
          applyServiceCharge={billFor.session.applyServiceCharge}
          onMutated={() => startTransition(() => router.refresh())}
        />
      )}
    </div>
  );
}