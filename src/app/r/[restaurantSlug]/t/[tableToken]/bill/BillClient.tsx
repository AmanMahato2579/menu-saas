"use client";

import Link from "next/link";
import { formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { useCustomerLanguage, LanguageToggle } from "@/hooks/use-customer-lang";
import { ArrowLeft, Receipt, CreditCard } from "lucide-react";

interface BillItem {
  id: string;
  menuItemName: string;
  quantity: number;
  unitPrice: string;
  subtotal: string;
  isSpicy: boolean;
  status: string;
}

interface BillOrder {
  id: string;
  orderNumber: number;
  orderItems: BillItem[];
}

interface Props {
  restaurant: {
    id: string;
    name: string;
    logoUrl: string | null;
    currency: string;
    language?: string;
    taxRate?: number | string | null;
    serviceChargeRate?: number | string | null;
  };
  table: { tableNumber: number };
  orders: BillOrder[];
  subtotal: number;
  taxAmount: number;
  serviceChargeAmount: number;
  total: number;
  baseUrl: string;
}

export default function BillClient({ restaurant, table, orders, subtotal, taxAmount, serviceChargeAmount, total, baseUrl }: Props) {
  const [lang, setLang] = useCustomerLanguage(restaurant.id, restaurant.language ?? "EN");

  return (
    <div className="min-h-screen customer-surface pb-10">
      {/* Header */}
      <div className="sticky top-0 z-30 border-b border-border/70 bg-card/80 backdrop-blur-xl">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href={baseUrl}>
            <button className="w-10 h-10 rounded-full border border-border bg-card/80 flex items-center justify-center hover:bg-muted/60 transition-colors shadow-sm">
              <ArrowLeft className="w-4 h-4" />
            </button>
          </Link>
          <div>
            <p className="text-[11px] uppercase tracking-[0.16em] text-muted-foreground font-semibold">{restaurant.name}</p>
            <h1 className="font-bold text-foreground flex items-center gap-2 text-lg leading-tight">
              <Receipt className="w-4 h-4 text-primary-text" /> {t(lang, "Your Bill", "तपाईंको बिल")}
            </h1>
            <p className="text-xs text-muted-foreground">{t(lang, `Table ${table.tableNumber}`, `टेबल ${table.tableNumber}`)}</p>
          </div>
          <div className="ml-auto">
            <LanguageToggle lang={lang} onChange={setLang} variant="light" />
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 pt-6 space-y-4">
        {/* Restaurant Header */}
        <div className="bg-card/95 backdrop-blur rounded-3xl p-6 shadow-sm border border-border text-center relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 menu-hero-gradient" />
          {restaurant.logoUrl ? (
            <img src={restaurant.logoUrl} alt="" className="w-16 h-16 rounded-2xl mx-auto mb-3 object-cover shadow-md ring-1 ring-border" />
          ) : (
            <div className="w-16 h-16 rounded-2xl mx-auto mb-3 bg-primary/10 flex items-center justify-center text-2xl">🍽️</div>
          )}
          <h2 className="font-bold text-foreground text-xl tracking-tight">{restaurant.name}</h2>
          <p className="text-muted-foreground text-sm mt-0.5">{t(lang, `Table ${table.tableNumber}`, `टेबल ${table.tableNumber}`)}</p>
          <div className="w-full border-t border-dashed border-border my-4" />
          <p className="text-xs text-muted-foreground uppercase tracking-[0.2em] font-semibold">{t(lang, "Bill / Receipt", "बिल / रसिद")}</p>
        </div>

        {/* Orders & Items */}
        {orders.length === 0 ? (
          <div className="bg-card rounded-2xl p-8 text-center shadow-sm border">
            <p className="text-muted-foreground">{t(lang, "No orders yet.", "अहिलेसम्म कुनै अर्डर छैन।")}</p>
          </div>
        ) : (
          <div className="bg-card rounded-2xl shadow-sm border overflow-hidden">
            {orders.map((order) => (
              <div key={order.id} className="border-b last:border-b-0">
                <div className="px-4 py-2 bg-muted/40 flex items-center justify-between">
                  <p className="text-xs font-semibold text-muted-foreground">{t(lang, "Order", "अर्डर")} #{order.orderNumber}</p>
                </div>
                {order.orderItems.map((item) => (
                  <div key={item.id} className={`flex items-start justify-between px-4 py-2.5 text-sm ${item.status === "CANCELLED" ? "opacity-50" : ""}`}>
                    <div className="flex-1">
                      <span className={item.status === "CANCELLED" ? "text-muted-foreground line-through" : "text-foreground"}>{item.menuItemName}</span>
                      {item.isSpicy && <span className="text-red-400 ml-1 text-xs">🌶️</span>}
                      <span className="text-muted-foreground ml-1">× {item.quantity}</span>
                      {item.status === "CANCELLED" && (
                        <span className="ml-2 text-xs font-medium text-red-400 uppercase">{t(lang, "Cancelled", "रद्द")}</span>
                      )}
                    </div>
                    <span className={`font-medium ${item.status === "CANCELLED" ? "text-muted-foreground" : "text-foreground"}`}>
                      {formatCurrency(Number(item.subtotal), restaurant.currency)}
                    </span>
                  </div>
                ))}
              </div>
            ))}

            {/* Subtotal & Tax */}
            <div className="px-4 py-3 border-t">
              <div className="flex justify-between text-sm text-muted-foreground mb-1">
                <span>{t(lang, "Subtotal", "जम्मा")}</span>
                <span>{formatCurrency(subtotal, restaurant.currency)}</span>
              </div>
              {taxAmount > 0 && (
                <div className="flex justify-between text-sm text-muted-foreground">
                  <span>{t(lang, "Tax", "कर")} ({restaurant.taxRate?.toString() || 0}%)</span>
                  <span>{formatCurrency(taxAmount, restaurant.currency)}</span>
                </div>
              )}
              {serviceChargeAmount > 0 && <div className="flex justify-between text-sm text-muted-foreground"><span>{t(lang, "Service charge", "सेवा शुल्क")} ({restaurant.serviceChargeRate?.toString() || 0}%)</span><span>{formatCurrency(serviceChargeAmount, restaurant.currency)}</span></div>}
            </div>

            {/* Total */}
            <div className="px-4 py-4 border-t-2 border-dashed flex justify-between items-center">
              <span className="font-bold text-foreground text-lg">{t(lang, "Total", "कुल")}</span>
              <span className="font-extrabold text-2xl text-primary-text">
                {formatCurrency(total, restaurant.currency)}
              </span>
            </div>
          </div>
        )}

        {/* Payment Notice */}
        <div className="bg-[#DCFCE7] border border-[#BBF7D0] rounded-2xl p-5 text-center">
          <div className="w-12 h-12 bg-[#DCFCE7] rounded-2xl flex items-center justify-center mx-auto mb-3">
            <CreditCard className="w-6 h-6 text-[#15803D]" />
          </div>
          <h3 className="font-bold text-[#15803D] text-base">{t(lang, "Pay at the Counter", "काउन्टरमा भुक्तानी गर्नुहोस्")}</h3>
          <p className="text-[#15803D] text-sm mt-1">
            {t(
              lang,
              "Please settle your bill at the restaurant counter. Integrated online payment coming soon.",
              "कृपया तपाईंको बिल काउन्टरमा भुक्तानी गर्नुहोस्। अनलाइन भुक्तानी चाँडै आउँदैछ।"
            )}
          </p>
        </div>

        <Link
          href={baseUrl}
          className="block bg-primary text-primary-foreground rounded-2xl p-4 text-center font-bold hover:bg-primary/90 transition-colors"
        >
          ← {t(lang, "Back to Menu", "मेनुमा फर्कनुहोस्")}
        </Link>
      </div>
    </div>
  );
}