"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { formatCurrency, formatDate, getOrderStatusColor } from "@/lib/utils";
import { t, orderStatusLabel } from "@/lib/i18n";
import { useCustomerLanguage, LanguageToggle } from "@/hooks/use-customer-lang";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, CheckCircle2, Clock, ChefHat, XCircle, Loader2 } from "lucide-react";

const ITEM_ICON: Record<string, React.ReactNode> = {
  NEW: <Clock className="w-4 h-4" />,
  PREPARING: <ChefHat className="w-4 h-4" />,
  SERVED: <CheckCircle2 className="w-4 h-4" />,
  CANCELLED: <XCircle className="w-4 h-4" />,
};

interface OrderItem {
  id: string;
  menuItemName: string;
  variantName: string | null;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  isSpicy: boolean;
  note: string | null;
  status: string;
  servedQuantity: number;
}

interface Order {
  id: string;
  orderNumber: number;
  status: string;
  total: string;
  createdAt: string;
  orderItems: OrderItem[];
}

interface Props {
  restaurant: { id: string; name: string; currency: string; language?: string };
  table: { tableNumber: number };
  orders: Order[];
  tableSession: { id: string };
}

export default function OrdersPageClient({ restaurant, table, orders: initialOrders, tableSession }: Props) {
  const params = useParams();
  const [lang, setLang] = useCustomerLanguage(restaurant.id, restaurant.language ?? "EN");
  const router = useRouter();
  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [movedTo, setMovedTo] = useState<{ tableNumber: number; redirectPath: string } | null>(null);
  const prevOrdersRef = useRef<Order[]>(initialOrders);
  const baseUrl = `/r/${params.restaurantSlug}/t/${params.tableToken}`;

  // Rejected orders are hidden from the customer.
  const visibleOrders = orders.filter((order) => order.status !== "REJECTED");

  const refreshOrders = useCallback(async () => {
    if (movedTo) return;
    try {
      const res = await fetch(`/api/customer/sessions/${tableSession.id}/orders?token=${encodeURIComponent(String(params.tableToken))}`, { cache: "no-store" });
      if (res.status === 409) {
        const data = await res.json().catch(() => null);
        if (data?.code === "SESSION_MOVED" && data.moved?.redirectPath) {
          setMovedTo(data.moved);
        }
        return;
      }
      if (res.ok) {
        const data = await res.json();
        const previouslyRejected = new Set(
          prevOrdersRef.current.filter((o) => o.status === "REJECTED").map((o) => o.id)
        );
        const newlyRejected = data.find(
          (o: Order) => o.status === "REJECTED" && !previouslyRejected.has(o.id)
        );
        prevOrdersRef.current = data;
        if (newlyRejected) {
          router.push(baseUrl);
          return;
        }
        setOrders(data);
      }
    } catch {}
  }, [tableSession.id, router, baseUrl, params.tableToken, movedTo]);

  useEffect(() => {
    const interval = setInterval(refreshOrders, 3000);
    return () => clearInterval(interval);
  }, [refreshOrders]);

  const allItems = visibleOrders.flatMap((o) => o.orderItems);
  const awaiting = allItems.filter((i) => i.status === "NEW").length;
  const preparing = allItems.filter((i) => i.status === "PREPARING").length;

  return (
    <div className="min-h-screen customer-surface pb-10">
      <div className="sticky top-0 z-30 border-b border-border/70 bg-card/80 backdrop-blur-xl">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href={baseUrl}>
            <button className="w-10 h-10 rounded-full border border-border bg-card/80 flex items-center justify-center hover:bg-muted/60 transition-colors shadow-sm">
              <ArrowLeft className="w-4 h-4" />
            </button>
          </Link>
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground font-semibold">{restaurant.name}</p>
            <h1 className="font-bold text-foreground text-lg leading-tight">{t(lang, "My Orders", "मेरा अर्डरहरू")}</h1>
            <p className="text-xs text-muted-foreground">{t(lang, `Table ${table.tableNumber}`, `टेबल ${table.tableNumber}`)}</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <LanguageToggle lang={lang} onChange={setLang} variant="light" />
            <span className="flex items-center gap-1.5 text-xs text-[#15803D] bg-[#DCFCE7] border border-[#BBF7D0] px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 bg-[#15803D] rounded-full animate-pulse" />
              {t(lang, "Live", "प्रत्यक्ष")}
            </span>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 pt-6 space-y-4">
        {movedTo && (
          <Link
            href={`${movedTo.redirectPath}/orders`}
            className="block rounded-2xl border border-primary/20 bg-primary/10 px-4 py-3 text-sm font-semibold text-primary-text hover:bg-primary/10"
          >
            {t(
              lang,
              `You were moved to Table ${movedTo.tableNumber}. Tap to continue.`,
              `तपाईंलाई टेबल ${movedTo.tableNumber} मा सारियो। जारी राख्न थिच्नुहोस्।`
            )}
          </Link>
        )}
        {/* Live summary */}
        {visibleOrders.length > 0 && (
          <div className="bg-card/90 backdrop-blur rounded-2xl border border-border shadow-sm p-5 flex items-center justify-between">
            <div className="text-center flex-1">
              <p className="text-3xl font-black text-sky-600">{awaiting}</p>
              <p className="text-[11px] text-muted-foreground font-medium mt-1">{t(lang, "Not started", "सुरु नभएको")}</p>
            </div>
            <div className="text-center flex-1 border-x border-border">
              <p className="text-3xl font-black text-primary-text">{preparing}</p>
              <p className="text-[11px] text-muted-foreground font-medium mt-1">{t(lang, "In the kitchen", "किचनमा")}</p>
            </div>
            <div className="text-center flex-1">
              <p className="text-3xl font-black text-[#15803D]">
                {allItems.filter((i) => i.status === "SERVED").length}
              </p>
              <p className="text-[11px] text-muted-foreground font-medium mt-1">{t(lang, "Served", "सेवा गरियो")}</p>
            </div>
          </div>
        )}

        {visibleOrders.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground">
            <Loader2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="font-medium text-muted-foreground">{t(lang, "No orders yet", "अहिलेसम्म कुनै अर्डर छैन")}</p>
            <p className="text-sm mt-1">{t(lang, "Your orders will appear here once placed", "अर्डर गरेपछि यहाँ देखिनेछ")}</p>
            <Link href={baseUrl} className="inline-block mt-4 text-primary-text font-medium hover:underline">
              {t(lang, "Browse Menu →", "मेनु हेर्नुहोस् →")}
            </Link>
          </div>
        ) : (
          visibleOrders.map((order) => {
            const servedItems = order.orderItems.filter((i) => i.status === "SERVED").length;

            return (
              <div key={order.id} className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
                {/* Order header */}
                <div className="p-4 border-b flex items-start justify-between">
                  <div>
                    <p className="font-bold text-foreground text-lg">{t(lang, "Order", "अर्डर")} #{order.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {order.status === "PENDING" && (
                      <Badge className="status-pending border text-xs">
                        {t(lang, "Awaiting confirmation", "पुष्टि कुरिरहेको")}
                      </Badge>
                    )}
                    {order.status === "ACCEPTED" && (
                      <Badge className="bg-primary/10 text-primary-text border-primary/20 border text-xs">
                        {t(lang, "In progress", "प्रगतिमा")}
                      </Badge>
                    )}
                    <span className="text-[11px] text-muted-foreground font-medium">
                      {servedItems}/{order.orderItems.length} {t(lang, "items served", "वस्तुहरू सेवा भयो")}
                    </span>
                  </div>
                </div>

                {/* Items with per-item status */}
                <div className="p-4 space-y-2.5">
                  {order.orderItems.map((item) => {
                    const served = item.servedQuantity ?? 0;
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm text-foreground font-medium">
                              {item.menuItemName}
                              {item.variantName && <span className="text-muted-foreground font-normal"> ({item.variantName})</span>}
                              <span className="text-muted-foreground font-normal"> × {item.quantity}</span>
                            </span>
                            <Badge className={`${getOrderStatusColor(item.status)} border text-[10px] px-2 py-0.5`}>
                              {ITEM_ICON[item.status]}
                              {orderStatusLabel(item.status, lang)}
                            </Badge>
                          </div>
                          {item.isSpicy && <span className="text-[#DC2626] text-xs">🌶️ {t(lang, "Spicy", "पिरो")}</span>}
                          {served > 0 && served < item.quantity && (
                            <span className="text-[11px] text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-full border border-[#BBF7D0] ml-1">
                              {t(lang, "Served", "सेवा गरियो")} {served} {t(lang, "of", "मध्ये")} {item.quantity}
                            </span>
                          )}
                          {item.note && <p className="text-xs text-muted-foreground italic mt-0.5">&quot;{item.note}&quot;</p>}
                        </div>
                        <span className="text-sm font-medium text-foreground shrink-0">
                          {formatCurrency(item.subtotal, restaurant.currency)}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex justify-between font-bold text-foreground pt-2 border-t">
                    <span>{t(lang, "Total", "कुल")}</span>
                    <span className="text-primary-text">{formatCurrency(order.total, restaurant.currency)}</span>
                  </div>
                </div>
              </div>
            );
          })
        )}

        {visibleOrders.length > 0 && (
          <>
            <Link
              href={baseUrl}
              className="block border-2 border-orange-500 text-primary-text rounded-2xl p-4 text-center font-bold hover:bg-muted transition-colors"
            >
              {t(lang, "Add more food", "अझै खाना थप्नुहोस्")}
            </Link>
            <Link
              href={`${baseUrl}/bill`}
              className="block bg-primary text-primary-foreground rounded-2xl p-4 text-center font-bold hover:bg-primary/90 transition-colors shadow-lg  mt-4"
            >
              {t(lang, "View Full Bill →", "पूरा बिल हेर्नुहोस् →")}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}