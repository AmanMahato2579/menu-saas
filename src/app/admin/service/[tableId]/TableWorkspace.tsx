"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { formatDateTimeShort } from "@/lib/utils";
import { computeBill, flattenSessionOrders } from "@/lib/session-math";
import type { BillConfig, SessionOrder } from "@/lib/session-math";
import ItemActions from "@/components/admin/ItemActions";
import AddFoodModal from "@/components/admin/AddFoodModal";
import BillModal from "@/components/admin/BillModal";
import TransferTableModal from "@/components/admin/TransferTableModal";
import { Badge } from "@/components/ui/badge";
import { ArrowRightLeft, ChefHat, ChevronLeft, Loader2, Plus, Receipt, User } from "lucide-react";

interface WorkspaceTable {
  id: string;
  tableNumber: number;
}

interface SessionMeta {
  id: string;
  customerName: string | null;
  status: string;
  applyTax: boolean;
  applyServiceCharge: boolean;
}

interface SessionTransfer {
  id: string;
  type: string;
  reason: string | null;
  createdAt: string;
  fromTable: { tableNumber: number };
  toTable: { tableNumber: number };
}

interface WaiterVariant {
  id: string;
  name: string;
  price: string;
  foodType?: string | null;
}

interface WaiterMenuItem {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  ingredients: string | null;
  discountPercent: number;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  requiresPreparation: boolean;
  variants?: WaiterVariant[];
}

interface WaiterMenuCategory {
  id: string;
  name: string;
  description: string | null;
  menuItems: WaiterMenuItem[];
}

interface Props {
  table: WorkspaceTable;
  initialSession: (SessionMeta & { orders?: SessionOrder[]; transfers?: SessionTransfer[] }) | null;
  initialOrders: SessionOrder[];
  menu: WaiterMenuCategory[];
  currency: string;
  lang: string;
  isTaxEnabled: boolean;
  taxRate: number;
  isServiceChargeEnabled: boolean;
  serviceChargeRate: number;
}

export default function TableWorkspace({
  table,
  initialSession,
  initialOrders,
  menu,
  currency,
  lang,
  isTaxEnabled,
  taxRate,
  isServiceChargeEnabled,
  serviceChargeRate,
}: Props) {
  const router = useRouter();
  const [sessionMeta, setSessionMeta] = useState<SessionMeta | null>(() =>
    initialSession
      ? {
          id: initialSession.id,
          customerName: initialSession.customerName,
          status: initialSession.status,
          applyTax: initialSession.applyTax,
          applyServiceCharge: initialSession.applyServiceCharge,
        }
      : null
  );
  const [orders, setOrders] = useState<SessionOrder[]>(initialOrders);
  const [transfers, setTransfers] = useState<SessionTransfer[]>(initialSession?.transfers ?? []);
  const [addOpen, setAddOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [pollFailed, setPollFailed] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadSession = useCallback(async () => {
    if (!sessionMeta) return;
    try {
      const res = await fetch(`/api/admin/sessions/${sessionMeta.id}/overview`, { cache: "no-store" });
      if (res.status === 404) {
        setSessionMeta(null);
        setOrders([]);
        setTransfers([]);
        return;
      }
      if (!res.ok) {
        setPollFailed(true);
        return;
      }
      const data = await res.json();
      setPollFailed(false);
      setSessionMeta({
        id: data.id,
        customerName: data.customerName,
        status: data.status,
        applyTax: data.applyTax,
        applyServiceCharge: data.applyServiceCharge,
      });
      setOrders(data.orders ?? []);
      setTransfers(data.transfers ?? []);
    } catch {
      setPollFailed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionMeta?.id]);

  useEffect(() => {
    if (!sessionMeta) return;
    const initial = setTimeout(loadSession, 0);
    pollRef.current = setInterval(loadSession, 3000);
    return () => {
      clearTimeout(initial);
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionMeta?.id]);

  const billCfg: BillConfig = useMemo(
    () => ({
      currency,
      isTaxEnabled,
      taxRate,
      isServiceChargeEnabled,
      serviceChargeRate,
      applyTax: sessionMeta?.applyTax ?? false,
      applyServiceCharge: sessionMeta?.applyServiceCharge ?? false,
    }),
    [currency, isTaxEnabled, taxRate, isServiceChargeEnabled, serviceChargeRate, sessionMeta]
  );

  const items = useMemo(() => flattenSessionOrders(orders), [orders]);
  const bill = useMemo(() => computeBill(items, billCfg), [items, billCfg]);

  const newItems = items.filter((i) => i.status === "NEW");
  const preparing = items.filter((i) => i.status === "PREPARING");
  const served = items.filter((i) => i.status === "SERVED");
  const cancelled = items.filter((i) => i.status === "CANCELLED");

  const isClosed = sessionMeta?.status === "CLOSED";

  const section = (label: string, itemList: typeof items, className: string, icon?: React.ReactNode) =>
    itemList.length > 0 && (
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className={`h-2.5 w-2.5 rounded-full ${className}`} />
          <h3 className="text-sm font-bold text-foreground">
            {label}{" "}
            <span className="text-muted-foreground font-medium">({itemList.length})</span>
          </h3>
          {icon}
        </div>
        <div className="space-y-2.5">
          {itemList.map((item) => (
            <ItemActions key={item.id} item={item} currency={currency} lang={lang} onChange={loadSession} />
          ))}
        </div>
      </div>
    );

  const handleAdded = (sessionId?: string) => {
    router.refresh();
    if (!sessionId) return;
    setSessionMeta({
      id: sessionId,
      customerName: null,
      status: "ACTIVE",
      applyTax: true,
      applyServiceCharge: true,
    });
    setTransfers([]);
    setTimeout(loadSession, 0);
  };

  return (
    <div className="min-h-screen bg-muted/40">
      {/* Header */}
      <div className="bg-card border-b sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/admin/service"
                className="w-9 h-9 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:bg-muted/40 shrink-0"
              >
                <ChevronLeft className="w-5 h-5" />
              </Link>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black text-foreground">Table {table.tableNumber}</h1>
                  {sessionMeta && (
                    <Badge
                      className={`${
                        isClosed
                          ? "bg-muted text-muted-foreground border-border"
                          : "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]"
                      } border`}
                    >
                      {isClosed ? t(lang, "Closed", "बन्द") : t(lang, "Open", "खुला")}
                    </Badge>
                  )}
                </div>
                {sessionMeta?.customerName && (
                  <p className="text-xs text-muted-foreground flex items-center gap-1 truncate">
                    <User className="w-3 h-3" /> {sessionMeta.customerName}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => setAddOpen(true)}
                className={`h-11 px-4 rounded-xl text-sm font-bold text-white flex items-center gap-1.5 shadow-lg transition-transform active:scale-95 ${
                  isClosed ? "bg-gray-400" : "bg-primary hover:bg-primary/90 "
                }`}
              >
                <Plus className="w-4 h-4" /> {lang === "NEP" ? "थप्नुहोस्" : "Add Food"}
              </button>
              {sessionMeta && !isClosed && (
                <button
                  onClick={() => setTransferOpen(true)}
                  className="h-11 px-3 rounded-xl text-sm font-bold text-foreground bg-muted hover:bg-muted flex items-center gap-1.5 transition-colors"
                  title={t(lang, "Move or merge table", "टेबल सार्नुहोस् वा मिलाउनुहोस्")}
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span className="hidden sm:inline">{t(lang, "Move", "सार्नु")}</span>
                </button>
              )}
              {sessionMeta && !isClosed && (
                <button
                  onClick={() => setBillOpen(true)}
                  className="h-11 px-4 rounded-xl text-sm font-bold text-white bg-[#166534] hover:bg-[#14532d] flex items-center gap-1.5 shadow-lg shadow-green-600/30 transition-transform active:scale-95"
                >
                  <Receipt className="w-4 h-4" /> {lang === "NEP" ? "बिल" : "Bill"}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-5 space-y-6">
        {pollFailed && (
          <div className="bg-red-50 border border-[#FECACA] text-[#DC2626] text-xs rounded-xl px-3 py-2">
            Connection lost — retrying…
          </div>
        )}

        {transfers.length > 0 && (
          <div className="bg-card rounded-2xl border border-border p-4">
            <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <ArrowRightLeft className="w-3.5 h-3.5" /> {t(lang, "Table history", "टेबल इतिहास")}
            </p>
            <ul className="space-y-1.5">
              {transfers.map((transfer) => (
                <li key={transfer.id} className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-2">
                  <span className="font-semibold text-foreground">
                    {transfer.type === "MERGE"
                      ? t(lang, "Bill merged", "बिल मिलाइयो")
                      : transfer.type === "SWAP"
                        ? t(lang, "Swapped", "साटियो")
                        : t(lang, "Moved", "सारियो")}
                  </span>
                  <span>
                    {t(lang, "Table", "टेबल")} {transfer.fromTable.tableNumber} → {t(lang, "Table", "टेबल")}{" "}
                    {transfer.toTable.tableNumber}
                  </span>
                  <span className="text-muted-foreground">{formatDateTimeShort(transfer.createdAt)}</span>
                  {transfer.reason && <span className="text-muted-foreground italic">· {transfer.reason}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {!sessionMeta ? (
          /* No active session */
          <div className="bg-card rounded-3xl border-2 border-dashed border-border p-10 text-center">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-muted flex items-center justify-center text-3xl mb-4">
              <ChefHat className="w-8 h-8 text-primary-text" />
            </div>
            <h2 className="text-lg font-bold text-foreground">
              Table {table.tableNumber} — {lang === "NEP" ? "खाली छ" : "no active session"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1 mb-6">
              {lang === "NEP"
                ? "पाहुनाले QR स्क्यान गर्दा वा तलको बटनबाट सेसन सुरु हुन्छ।"
                : "Start one now, or let a customer scan the QR on this table."}
            </p>
            <button
              onClick={() => setAddOpen(true)}
              className="mx-auto h-12 px-6 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-sm shadow-lg flex items-center gap-2"
            >
              <Plus className="w-5 h-5" /> {lang === "NEP" ? "अर्डर सुरु गर्नुहोस्" : "Start Order"}
            </button>
          </div>
        ) : isClosed ? (
          <div className="bg-card rounded-3xl border border-border p-10 text-center">
            <p className="text-4xl mb-3">🧾</p>
            <h2 className="text-lg font-bold text-foreground">
              {lang === "NEP" ? "सेसन बन्द भयो" : "Session closed"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {lang === "NEP"
                ? "यो टेबल अर्को पाहुनाका लागि तयार छ।"
                : "This table is ready for its next guests."}
            </p>
            <button
              onClick={() => setAddOpen(true)}
              className="mt-6 h-11 px-5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-bold"
            >
              <Plus className="w-4 h-4 inline-block mr-1 -mt-0.5" />
              {lang === "NEP" ? "नयाँ सेसन सुरु गर्नुहोस्" : "Start New Session"}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="bg-card rounded-3xl border-2 border-dashed border-primary/20 p-10 text-center">
            <p className="text-4xl mb-3">🍽️</p>
            <h2 className="text-lg font-bold text-foreground">
              {lang === "NEP" ? "केही अर्डर भएको छैन" : "Nothing ordered yet"}
            </h2>
            <p className="text-sm text-muted-foreground mt-1 mb-6">
              {lang === "NEP"
                ? "टेबल {0} मा खाना थप्नुहोस्".replace("{0}", String(table.tableNumber))
                : `Add food to Table ${table.tableNumber}`}
            </p>
            <button
              onClick={() => setAddOpen(true)}
              className="mx-auto h-12 px-6 rounded-2xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-sm shadow-lg flex items-center gap-2"
            >
              <Plus className="w-5 h-5" /> {lang === "NEP" ? "खाना थप्नुहोस्" : "Add Food"}
            </button>
          </div>
        ) : (
          <>
            {section(
              lang === "NEP" ? "नयाँ" : "New",
              newItems,
              "bg-sky-500",
              newItems.length > 0 && (
                <span className="text-[11px] text-white bg-sky-500 rounded-full px-2 py-0.5 animate-pulse">
                  {lang === "NEP" ? "पूरा गर्न बाँकी" : "to complete"}
                </span>
              )
            )}
            {section(lang === "NEP" ? "तयारीमा" : "Preparing", preparing, "bg-primary")}
            {section(lang === "NEP" ? "सेवा भयो" : "Served", served, "bg-[#15803D]")}
            {cancelled.length > 0 && (
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                  <h3 className="text-sm font-bold text-muted-foreground line-through">
                    {lang === "NEP" ? "रद्द" : "Cancelled"} ({cancelled.length})
                  </h3>
                </div>
                <div className="space-y-2">
                  {cancelled.map((item) => (
                    <ItemActions key={item.id} item={item} currency={currency} lang={lang} onChange={loadSession} />
                  ))}
                </div>
              </div>
            )}

            {/* Loader while session reconnects / ends */}
            {pollFailed && (
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> {lang === "NEP" ? "जडान भइरहेको" : "Reconnecting…"}
              </div>
            )}
          </>
        )}
      </div>

      {sessionMeta && (
        <BillModal
          open={billOpen}
          onClose={() => setBillOpen(false)}
          sessionId={sessionMeta.id}
          tableNumber={table.tableNumber}
          isClosed={isClosed}
          ordersCount={orders.length}
          bill={bill}
          currency={currency}
          lang={lang}
          taxEnabled={isTaxEnabled}
          taxRate={taxRate}
          serviceChargeEnabled={isServiceChargeEnabled}
          serviceChargeRate={serviceChargeRate}
          applyTax={sessionMeta.applyTax}
          applyServiceCharge={sessionMeta.applyServiceCharge}
          onMutated={() => {
            setSessionMeta(null);
            setOrders([]);
            router.refresh();
          }}
        />
      )}

      {sessionMeta && (
        <TransferTableModal
          open={transferOpen}
          onClose={() => setTransferOpen(false)}
          sessionId={sessionMeta.id}
          currentTableId={table.id}
          currentTableNumber={table.tableNumber}
          lang={lang}
          onDone={(result) => {
            setTransferOpen(false);
            router.push(`/admin/service/${result.targetTableId}`);
            router.refresh();
          }}
        />
      )}

      <AddFoodModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        tableId={table.id}
        tableNumber={table.tableNumber}
        currency={currency}
        lang={lang}
        menu={menu}
        onAdded={handleAdded}
      />
    </div>
  );
}