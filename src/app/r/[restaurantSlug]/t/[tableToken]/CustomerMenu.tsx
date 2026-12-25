"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { formatCurrency } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import MenuItemModal from "@/components/customer/MenuItemModal";
import ReviewPanel from "@/components/reviews/ReviewPanel";
import ShareAppCard from "@/components/reviews/ShareAppCard";
import { useCustomerLanguage, LanguageToggle } from "@/hooks/use-customer-lang";
import { ShoppingCart, BellRing, Loader2, AlertCircle, Receipt, ClipboardList, Phone, Copy, Check, X, CalendarCheck, Wifi, Info } from "lucide-react";
import type { CartItem } from "@/types";
import { loadCart, saveCart } from "@/lib/customer-storage";
import { validBrandColor } from "@/lib/brand";

interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logoUrl: string | null;
  currency: string;
  openingHours: string | null;
  phone?: string | null;
  language?: string;
  bookingsEnabled?: boolean;
  catalogueSectionOrder?: string;
  brandColor?: string;
  wifiName?: string | null;
  wifiPassword?: string | null;
  address?: string | null;
  accountType?: "RESTAURANT" | "RESORT" | string;
}

interface MenuItem {
  id: string;
  name: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  ingredients: string | null;
  catalogueType: string;
  unitLabel: string | null;
  specifications: string | null;
  isFeatured: boolean;
  priceOnRequest: boolean;
  discountPercent: number;
  isAvailable: boolean;
  hasSpicyOption: boolean;
  hasNoteOption: boolean;
  categoryId: string;
  foodType: string | null;
  variants?: { id: string; name: string; price: string }[];
}

interface Category {
  id: string;
  name: string;
  description: string | null;
  menuItems: MenuItem[];
}

interface TableSession {
  id: string;
}

interface CustomerBookableService {
  id: string;
  name: string;
  type: string;
  description: string | null;
  price: string;
  imageUrl: string | null;
  capacity: number;
  slotDurationMinutes: number;
  isBookable: boolean;
  plans?: { id: string; name: string; price: string; isActive: boolean }[];
}

interface Props {
  restaurant: Restaurant;
  table: { id: string; tableNumber: number };
  tableSession: TableSession | null;
  categories: Category[];
  bookableServices?: CustomerBookableService[];
  bookingEnabled?: boolean;
  /** False for view-only plans (resort / pool house): menu can be browsed but not ordered. */
  orderingEnabled?: boolean;
  /** Shows a one-time confirmation after a guest submits a booking. */
  bookingRequested?: boolean;
}

export default function CustomerMenu({
  restaurant,
  table,
  tableSession,
  categories,
  bookableServices = [],
  bookingEnabled = false,
  orderingEnabled = true,
  bookingRequested = false,
}: Props) {
  const params = useParams();
  const [lang, setLang] = useCustomerLanguage(restaurant.id, restaurant.language ?? "EN");
  const [customerName, setCustomerName] = useState("");
  const [starting, setStarting] = useState(false);
  const [calling, setCalling] = useState(false);
  const [foodFilter, setFoodFilter] = useState<"ALL" | "VEG" | "NON_VEG">("ALL");
  const [cart, setCart] = useState<CartItem[]>(() => (tableSession ? loadCart(tableSession.id) : []));
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>(categories[0]?.id ?? "");
  const [sessionEnded, setSessionEnded] = useState(false);
  const [movedTo, setMovedTo] = useState<{ tableNumber: number; redirectPath: string } | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [copiedWifi, setCopiedWifi] = useState(false);
  const [showBookingNotice, setShowBookingNotice] = useState(bookingRequested);
  const categoryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const categoryBarRef = useRef<HTMLDivElement | null>(null);
  const categoryButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});


  // Poll for session status — detect when owner ends session mid-browse
  const checkSession = useCallback(async () => {
    if (!tableSession) return;
    try {
      const res = await fetch(`/api/customer/sessions/${tableSession.id}/orders?token=${encodeURIComponent(String(params.tableToken))}`, { cache: "no-store" });
      if (res.status === 404 || res.status === 410) {
        setSessionEnded(true);
      } else if (res.status === 409) {
        const data = await res.json().catch(() => null);
        if (data?.code === "SESSION_MOVED" && data.moved?.redirectPath) {
          setMovedTo(data.moved);
        }
      }
    } catch { /* network errors are non-fatal */ }
  }, [tableSession, params.tableToken]);

  useEffect(() => {
    if (!tableSession) return;
    const id = setInterval(checkSession, 20_000); // every 20 seconds
    return () => clearInterval(id);
  }, [tableSession, checkSession]);

  // (cart is initialized from localStorage in the state initializer)

  const addToCart = (item: CartItem) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (c) =>
          c.menuItemId === item.menuItemId &&
          c.variantId === item.variantId &&
          c.isSpicy === item.isSpicy &&
          c.note === item.note
      );
      let newCart: CartItem[];
      if (idx >= 0) {
        newCart = [...prev];
        newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity + item.quantity };
      } else {
        newCart = [...prev, item];
      }
      if (tableSession) saveCart(tableSession.id, newCart);
      return newCart;
    });
    setSelectedItem(null);
  };

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const scrollCategoryBarTo = (categoryId: string) => {
    const btn = categoryButtonRefs.current[categoryId];
    const container = categoryBarRef.current;
    if (!btn || !container) return;
    const left = btn.offsetLeft - container.clientWidth / 2 + btn.clientWidth / 2;
    container.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  };

  const scrollToCategory = (categoryId: string) => {
    setActiveCategory(categoryId);
    categoryRefs.current[categoryId]?.scrollIntoView({ behavior: "smooth", block: "start" });
    scrollCategoryBarTo(categoryId);
  };

  // Observe which category is in view
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id.replace("cat-", "");
            setActiveCategory(id);
          }
        });
      },
      { threshold: 0.3, rootMargin: "-10% 0px -60% 0px" }
    );
    const els = [
      ...(bookingEnabled && bookableServices.length > 0 ? [document.getElementById("bookable-services")] : []),
      ...Object.values(categoryRefs.current),
    ].filter(Boolean) as Element[];
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [categories, bookingEnabled, bookableServices.length]);

  useEffect(() => {
    scrollCategoryBarTo(activeCategory);
  }, [activeCategory]);

  const baseUrl = `/r/${params.restaurantSlug}/t/${params.tableToken}`;

  // Helper: safely resolve food type (null/undefined/unknown → NONE so no
  // misleading Veg/Non-Veg indicator is shown for drinks & other products)
  const resolveType = (item: MenuItem): "VEG" | "NON_VEG" | "NONE" =>
    item.foodType === "VEG" || item.foodType === "NON_VEG" ? item.foodType : "NONE";

  // Filtered categories based on food type selection
  const filteredCategories = categories.map((cat) => ({
    ...cat,
    menuItems: cat.menuItems.filter((item) => {
      if (foodFilter === "ALL") return true;
      if (foodFilter === "NON_VEG") return resolveType(item) === "NON_VEG";
      return resolveType(item) === "VEG";
    }),
  })).filter((cat) => cat.menuItems.length > 0);

  const startSession = async () => {
    setStarting(true);
    try {
      const res = await fetch(`/api/customer/tables/${params.tableToken}/session`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ customerName }) });
      if (!res.ok) throw new Error();
      window.location.reload();
    } finally { setStarting(false); }
  };
  const callForHelp = async () => {
    if (!tableSession || calling) return;
    setCalling(true);
    try {
      const res = await fetch(`/api/customer/sessions/${tableSession.id}/assist`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: String(params.tableToken) }),
      });
      if (res.ok) alert(t(lang, "Your server has been notified.", "तपाईंको सूचना कर्मचारीलाई पठाइयो।"));
      else if (res.status === 409) {
        const data = await res.json().catch(() => null);
        if (data?.code === "SESSION_MOVED" && data.moved?.redirectPath) setMovedTo(data.moved);
      }
    } finally { setCalling(false); }
  };

  const copyPhone = async () => {
    if (!restaurant.phone) return;
    try {
      await navigator.clipboard.writeText(restaurant.phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 2000);
    } catch {
      alert(t(lang, "Could not copy the number.", "नम्बर कपी गर्न सकिएन।"));
    }
  };

  const wifiName = restaurant.wifiName?.trim() ?? "";
  const wifiPassword = restaurant.wifiPassword?.trim() ?? "";
  const hasRealWifi = Boolean(wifiName || wifiPassword);
  const hasFoodItems = categories.some((category) =>
    category.menuItems.some((item) => item.foodType === "VEG" || item.foodType === "NON_VEG")
  );
  const showFoodFilters = restaurant.accountType === "RESTAURANT" && hasFoodItems;
  const copyWifiPassword = async () => {
    try {
      await navigator.clipboard.writeText(wifiPassword);
      setCopiedWifi(true);
      setTimeout(() => setCopiedWifi(false), 2000);
    } catch {
      alert(t(lang, "Could not copy WiFi password.", "WiFi पासवर्ड कपी गर्न सकिएन।"));
    }
  };

  // Allow browsing the menu before starting an order session. Ordering actions
  // require an active session; we prompt inline instead of blocking menu entry.

  if (movedTo) return (
    <div data-brand={validBrandColor(restaurant.brandColor)} className="min-h-screen customer-surface flex items-center justify-center p-5">
      <div className="max-w-sm w-full bg-card rounded-3xl shadow-xl p-7 text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Receipt className="w-8 h-8 text-muted-foreground" />
        </div>
        <h1 className="text-xl font-bold text-foreground">{t(lang, "Your table has moved", "तपाईंको टेबल सारियो")}</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {t(
            lang,
            `You are now at Table ${movedTo.tableNumber}. Your cart and bill are safe — tap below to continue.`,
            `तपाईं अब टेबल ${movedTo.tableNumber} मा हुनुहुन्छ। तपाईंको कार्ट र बिल सुरक्षित छ — जारी राख्न तल थिच्नुहोस्।`
          )}
        </p>
        <Link
          href={movedTo.redirectPath}
          className="mt-5 inline-flex items-center justify-center rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-bold px-5 py-3"
        >
          {t(lang, `Continue at Table ${movedTo.tableNumber}`, `टेबल ${movedTo.tableNumber} मा जारी राख्नुहोस्`)}
        </Link>
      </div>
    </div>
  );

  if (sessionEnded) return (
    <div data-brand={validBrandColor(restaurant.brandColor)} className="min-h-screen customer-surface flex items-center justify-center p-5">
      <div className="max-w-sm w-full bg-card rounded-3xl shadow-xl p-7 text-center">
        <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-primary-text" />
        </div>
        <h1 className="text-xl font-bold text-foreground">{t(lang, "Session Ended", "सेसन समाप्त")}</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          {t(
            lang,
            "The restaurant has closed this table session. Thank you for dining with us! If you wish to start a new session, please ask the staff.",
            "रेस्टुरेन्टले यो टेबल सेसन बन्द गरेको छ। हामीसँग खाना खानु भएकोमा धन्यवाद! नयाँ सेसन सुरु गर्न चाहनुहुन्छ भने कृपया कर्मचारीलाई भन्नुहोस्।"
          )}
        </p>
      </div>
    </div>
  );

  if (orderingEnabled && !tableSession) return (
    <div data-brand={validBrandColor(restaurant.brandColor)} className="min-h-screen customer-surface flex flex-col">
      <div className="menu-hero-gradient text-white px-4 pt-10 pb-10 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20" style={{backgroundImage:"radial-gradient(circle at 15% 20%, white 0, transparent 35%), radial-gradient(circle at 85% 10%, white 0, transparent 28%)"}} />
        <div className="max-w-lg mx-auto relative">
          <div className="flex items-start justify-between gap-3 mb-6">
            <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-white/20">
              <span className="w-2 h-2 bg-[#4ADE80] rounded-full animate-pulse shadow-[0_0_0_3px_rgba(74,222,128,0.2)]" />
              {t(lang, `Table ${table.tableNumber}`, `टेबल ${table.tableNumber}`)}
            </div>
            <LanguageToggle lang={lang} onChange={setLang} />
          </div>
          <div className="flex items-center gap-4">
            {restaurant.logoUrl ? (
              <img src={restaurant.logoUrl} alt={restaurant.name} className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shadow-2xl ring-2 ring-white/20" />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center text-3xl sm:text-4xl shadow-xl ring-1 ring-white/20">
                {restaurant.accountType === "RESTAURANT" ? "🍽️" : "🏢"}
              </div>
            )}
            <div>
              <p className="text-white/70 text-[11px] font-semibold tracking-[0.18em] uppercase mb-1">{t(lang, "Welcome to", "स्वागत छ")}</p>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">{restaurant.name}</h1>
              {restaurant.description && <p className="text-white/80 text-sm mt-1.5 max-w-2xl">{restaurant.description}</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-start justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-lg rounded-3xl border border-primary/20 bg-card p-6 sm:p-7 shadow-xl">
          <p className="text-xs font-semibold tracking-[0.16em] uppercase text-primary-text mb-2">{t(lang, "Table", "टेबल")} {table.tableNumber}</p>
          <h2 className="text-2xl font-bold text-foreground">{t(lang, "Ready to order?", "अर्डर गर्न तयार हुनुहुन्छ?")}</h2>
          <p className="text-sm text-muted-foreground mt-2">
            {t(
              lang,
              "Start your ordering session to browse the menu and place your order. Our team will be notified that you're here.",
              "मेनु हेर्न र अर्डर गर्न आफ्नो अर्डर सेसन सुरु गर्नुहोस्। तपाईं यहाँ हुनुहुन्छ भनेर हाम्रो टोलीलाई जानकारी हुनेछ।"
            )}
          </p>
          <div className="mt-5 space-y-3">
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={80}
              placeholder={t(lang, "Your name (optional)", "तपाईंको नाम (ऐच्छिक)")}
              className="w-full rounded-xl border border-border bg-background px-3 py-3 text-sm"
            />
            <Button onClick={startSession} disabled={starting} className="w-full h-12 bg-primary text-primary-foreground hover:bg-primary/90 font-bold text-base">
              {starting ? <Loader2 className="animate-spin w-4 h-4" /> : t(lang, "Start ordering", "अर्डर सुरु गर्नुहोस्")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-4 text-center">
            {t(lang, "The menu will open after you start your session.", "सेसन सुरु गरेपछि मेनु खुल्नेछ।")}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div data-brand={validBrandColor(restaurant.brandColor)} className="min-h-screen customer-surface pb-32">
      {/* Hero Header */}
      <div className="menu-hero-gradient text-white px-4 pt-10 pb-8 relative overflow-hidden">
        <div className="absolute inset-0 opacity-20" style={{backgroundImage:"radial-gradient(circle at 15% 20%, white 0, transparent 35%), radial-gradient(circle at 85% 10%, white 0, transparent 28%)"}} />
        <div className="max-w-5xl mx-auto relative">
          <div className="flex items-start justify-between gap-3 mb-5">
            <div className="inline-flex items-center gap-2 bg-white/15 backdrop-blur-sm rounded-full px-3.5 py-1.5 text-sm font-medium ring-1 ring-white/20">
              <span className="w-2 h-2 bg-[#4ADE80] rounded-full animate-pulse shadow-[0_0_0_3px_rgba(74,222,128,0.2)]" />
              {t(lang, `Table ${table.tableNumber}`, `टेबल ${table.tableNumber}`)}
            </div>
            <LanguageToggle lang={lang} onChange={setLang} />
          </div>
          <div className="flex items-center gap-4">
            {restaurant.logoUrl ? (
              <img
                src={restaurant.logoUrl}
                alt={restaurant.name}
                className="w-18 h-18 sm:w-20 sm:h-20 rounded-2xl object-cover shadow-2xl ring-2 ring-white/20"
              />
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center text-3xl sm:text-4xl shadow-xl ring-1 ring-white/20">
                {restaurant.accountType === "RESTAURANT" ? "🍽️" : "🏢"}
              </div>
            )}
            <div>
              <p className="text-white/70 text-[11px] font-semibold tracking-[0.18em] uppercase mb-1">{t(lang, "Welcome to", "स्वागत छ")}</p>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">{restaurant.name}</h1>
              {restaurant.description && (
                <p className="text-white/80 text-sm mt-1.5 max-w-2xl">{restaurant.description}</p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto">

        {/* Restaurant info / WiFi (read-only for customers) */}
        <div className="px-4 sm:px-6 pt-5">
          <div className="bg-card/90 backdrop-blur rounded-2xl border border-border shadow-sm p-5">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <Info className="w-5 h-5 text-primary-text" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground">{restaurant.name}</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {restaurant.address?.trim() || t(lang, "Welcome! Scan, browse and order from your table.", "स्वागत छ! स्क्यान गरेर मेनु हेर्नुहोस् र अर्डर गर्नुहोस्।")}
                </p>
                {restaurant.openingHours && (
                  <p className="text-xs text-muted-foreground mt-1">{t(lang, "Open:", "खुल्ने समय:")} {restaurant.openingHours}</p>
                )}
              </div>
            </div>
            {hasRealWifi && (
              <div className="mt-3 pt-3 border-t border-border flex items-center justify-between gap-3">
                <div className="flex items-start gap-2 min-w-0">
                  <Wifi className="w-4 h-4 text-primary-text mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    {wifiName && <p className="text-xs font-medium text-foreground">{t(lang, "WiFi", "WiFi")}: <span className="font-normal">{wifiName}</span></p>}
                    {wifiPassword && <p className="text-xs text-muted-foreground truncate">{t(lang, "Password", "पासवर्ड")}: <span className="font-mono text-foreground">{wifiPassword}</span></p>}
                  </div>
                </div>
                {wifiPassword && (
                  <button
                    type="button"
                    onClick={copyWifiPassword}
                    className="shrink-0 inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted/40"
                  >
                    {copiedWifi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedWifi ? t(lang, "Copied", "कपी भयो") : t(lang, "Copy", "कपी")}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {showBookingNotice && (
          <div className="px-4 sm:px-6 pt-4">
            <div className="rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] p-4 flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                <Check className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-[#15803D]">
                  {t(lang, "Booking requested!", "बुकिङ अनुरोध भयो!")}
                </p>
                <p className="text-sm text-[#15803D] mt-0.5">
                  {t(
                    lang,
                    "We will call you shortly to confirm your booking.",
                    "तपाईंको बुकिङ पुष्टि गर्न हामी चाँडै फोन गर्नेछौं।"
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBookingNotice(false)}
                className="text-[#15803D]/70 hover:text-[#15803D] shrink-0"
                aria-label={t(lang, "Dismiss", "बन्द गर्नुहोस्")}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!orderingEnabled && (
          <div className="px-4 sm:px-6 pt-4">
            <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-800">
              <p className="font-semibold">{t(lang, "View-only menu", "केवल हेर्ने मेनु")}</p>
              <p className="mt-0.5 text-teal-700">
                {t(lang, "Please ask our team to place an order.", "अर्डरका लागि कृपया हाम्रो टोलीलाई भन्नुहोस्।")}
              </p>
            </div>
          </div>
        )}


        {/* Category Nav */}
        {(categories.length > 1 || (bookingEnabled && bookableServices.length > 0)) && (
          <div className="sticky top-0 z-30 bg-background/70 backdrop-blur-xl px-4 sm:px-6 pt-4 pb-2 border-b border-border/40">
            <div ref={categoryBarRef} className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 scroll-smooth">
              {bookingEnabled && bookableServices.length > 0 && (
                <button
                  ref={(el) => { categoryButtonRefs.current["bookable-services"] = el; }}
                  onClick={() => {
                    setActiveCategory("bookable-services");
                    document.getElementById("bookable-services")?.scrollIntoView({ behavior: "smooth", block: "start" });
                    scrollCategoryBarTo("bookable-services");
                  }}
                  className={`shrink-0 inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    activeCategory === "bookable-services"
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-card text-muted-foreground border hover:border-primary/30"
                  }`}
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  {t(lang, "Services", "सेवाहरू")}
                </button>
              )}
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  ref={(el) => { categoryButtonRefs.current[cat.id] = el; }}
                  onClick={() => scrollToCategory(cat.id)}
                  className={`shrink-0 px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    activeCategory === cat.id
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-card text-muted-foreground border hover:border-primary/30"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col">
        {/* Bookable Services shown directly in the same catalogue UI */}
        {bookingEnabled && bookableServices.length > 0 && (
          <div
            id="bookable-services"
            className={`${restaurant.catalogueSectionOrder === "CATALOGUE,BOOKABLE_SERVICES" ? "order-2" : "order-1"} px-4 sm:px-6 pt-6 scroll-mt-16`}
          >
            <div className="flex items-end justify-between gap-4 mb-4">
              <h2 className="text-2xl font-bold text-foreground tracking-tight">{t(lang, "Bookable Services", "बुक हुने सेवाहरू")}</h2>
              <span className="text-xs text-muted-foreground bg-card border border-border rounded-full px-3 py-1">
                {bookableServices.length} {t(lang, "services", "सेवाहरू")}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {bookableServices.map((service) => {
                const activePlans = (service.plans ?? []).filter((p) => p.isActive);
                const lowestPlan = activePlans.length
                  ? Math.min(...activePlans.map((p) => Number(p.price)))
                  : null;
                const displayPrice = lowestPlan ?? Number(service.price);
                return (
                  <Link
                    key={service.id}
                    href={`${baseUrl}/book?service=${service.id}`}
                    className="bg-card/95 backdrop-blur rounded-2xl shadow-sm border border-border flex overflow-hidden menu-card-hover"
                  >
                    {service.imageUrl ? (
                      <img
                        src={service.imageUrl}
                        alt={service.name}
                        className="w-28 sm:w-32 min-h-[132px] object-cover shrink-0"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-24 sm:w-28 min-h-[132px] shrink-0 bg-gradient-to-br from-primary/15 via-primary/8 to-muted flex items-center justify-center">
                        <CalendarCheck className="w-8 h-8 text-primary-text" strokeWidth={1.6} />
                      </div>
                    )}
                    <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-0.5">
                          <p className="font-semibold text-foreground">{service.name}</p>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary-text">
                            {service.isBookable ? t(lang, "Bookable", "बुक हुने") : t(lang, "Info only", "जानकारी")}
                          </span>
                        </div>
                        {service.description && (
                          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{service.description}</p>
                        )}
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {service.capacity} {t(lang, "guests", "जना")} · {Math.round(service.slotDurationMinutes / 60)}h
                          {activePlans.length > 0 ? ` · ${activePlans.length} ${t(lang, "plans", "योजना")}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-2">
                        <p className="font-bold text-primary-text">
                          {lowestPlan != null && <span className="text-[11px] font-normal text-muted-foreground mr-1">{t(lang, "From", "देखि")}</span>}
                          {formatCurrency(displayPrice, restaurant.currency)}
                        </p>
                        <span className="text-xs font-semibold text-foreground">{t(lang, "Book", "बुक")} →</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        <div className={`${restaurant.catalogueSectionOrder === "CATALOGUE,BOOKABLE_SERVICES" ? "order-1" : "order-2"}`}>
        {/* Food Type Filter — only for restaurant food catalogues */}
        {showFoodFilters && (
          <div className="px-4 sm:px-6 pt-4">
            <div className="flex gap-2">
              {(["ALL", "VEG", "NON_VEG"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setFoodFilter(f)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-all ${
                    foodFilter === f
                      ? f === "NON_VEG"
                        ? "bg-red-500 text-white border-red-500"
                        : f === "VEG"
                        ? "bg-[#15803D] text-white border-green-500"
                        : "bg-primary text-primary-foreground border-orange-500"
                      : "bg-card text-muted-foreground border-border hover:border-primary/30"
                  }`}
                >
                  {f === "ALL" ? t(lang, "All", "सबै") : f === "VEG" ? t(lang, "🟢 Veg", "🟢 शाकाहारी") : t(lang, "🔴 Non-Veg", "🔴 मासु")}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Menu Categories */}
        {filteredCategories.length === 0 ? (
          bookingEnabled && bookableServices.length > 0 && foodFilter === "ALL" ? null : (
            <div className="text-center py-24 px-4 text-muted-foreground bg-card/60 mx-4 mt-6 rounded-3xl border border-dashed border-border">
              <p className="text-4xl mb-3">{restaurant.accountType === "RESTAURANT" ? "🍽️" : "📦"}</p>
              <p className="font-medium text-lg">
                {foodFilter === "ALL"
                  ? t(lang, "No catalogue items available yet", "अहिलेसम्म कुनै क्याटलग वस्तु छैन")
                  : t(lang, `No ${foodFilter === "VEG" ? "veg" : "non-veg"} items available`, `कुनै ${foodFilter === "VEG" ? "शाकाहारी" : "मासु"} परिकार छैन`)}
              </p>
            </div>
          )
        ) : (
          <div className="px-4 sm:px-6 pt-6 space-y-10">
            {filteredCategories.map((category) => (
              <div
                key={category.id}
                id={`cat-${category.id}`}
                ref={(el) => { categoryRefs.current[category.id] = el; }}
              >
                <div className="flex items-end justify-between gap-4 mb-4">
                  <h2 className="text-2xl font-bold text-foreground tracking-tight">{category.name}</h2>
                  <span className="text-xs text-muted-foreground bg-card border border-border rounded-full px-3 py-1">{category.menuItems.length} {t(lang, "items", "वस्तुहरू")}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {category.menuItems.map((item) => (
                    <div
                      key={item.id}
                      className="bg-card/95 backdrop-blur rounded-2xl shadow-sm border border-border flex overflow-hidden menu-card-hover"
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-28 sm:w-32 min-h-[132px] object-cover shrink-0"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-24 sm:w-28 min-h-[132px] shrink-0 bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center text-2xl">{restaurant.accountType === "RESTAURANT" ? "🍽️" : "📦"}</div>
                      )}
                      <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            {restaurant.accountType === "RESTAURANT" && (
                              resolveType(item) === "NONE" ? (
                                <span className="w-3 h-3 rounded-sm border-2 border-border flex-shrink-0" title="Other" />
                              ) : (
                                <span className={`w-3 h-3 rounded-sm border-2 flex-shrink-0 ${resolveType(item) === "NON_VEG" ? "border-red-500" : "border-green-500"}`} title={resolveType(item) === "NON_VEG" ? "Non-Veg" : "Veg"} />
                              )
                            )}
                            <p className="font-semibold text-foreground">{item.name}</p>
                          </div>
                          {item.description && (
                            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{item.description}</p>
                          )}
                          {item.specifications && (
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                              {item.specifications.split(/\r?\n/).map((detail) => detail.trim()).filter(Boolean).slice(0, 2).join(" · ")}
                            </p>
                          )}
                          {item.ingredients && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {item.ingredients.split(',').map((ing, i) => (
                                <span key={i} className="text-[10px] px-1.5 py-0.5 bg-muted text-muted-foreground rounded-sm uppercase tracking-wider font-medium">
                                  {ing.trim()}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-2">
                          <div className="flex flex-col">
                            {item.discountPercent > 0 && (
                              <span className="text-xs text-muted-foreground line-through">
                                {formatCurrency(item.price, restaurant.currency)}
                              </span>
                            )}
                            <p className="font-bold text-primary-text">
                              {item.priceOnRequest
                                ? t(lang, "Contact for price", "मूल्यका लागि सम्पर्क गर्नुहोस्")
                                : formatCurrency(
                                    item.discountPercent > 0
                                      ? parseFloat(item.price) - (parseFloat(item.price) * item.discountPercent / 100)
                                      : item.price,
                                    restaurant.currency
                                  )}
                              {!item.priceOnRequest && item.unitLabel && <span className="ml-1 text-xs font-normal text-muted-foreground">{item.unitLabel}</span>}
                            </p>
                          </div>
                          {orderingEnabled && !item.priceOnRequest && (
                            <button
                              onClick={() => {
                                if (!tableSession) {
                                  alert(t(lang, "Please start a session first to place an order.", "अर्डर गर्न पहिले सेसन सुरु गर्नुहोस्।"));
                                  window.scrollTo({ top: 0, behavior: "smooth" });
                                  return;
                                }
                                setSelectedItem(item);
                              }}
                              className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-lg hover:bg-primary/90 transition-colors shadow-sm"
                              aria-label={`Add ${item.name}`}
                            >
                              +
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        </div>
        </div>

        {/* My Orders / View Bill (moved below menu, before assistance) */}
        {orderingEnabled && tableSession && (
          <div className="px-4 sm:px-6 mt-8 grid gap-3 grid-cols-2">
            <Link
              href={`${baseUrl}/orders`}
              className="flex items-center justify-center gap-2 p-3.5 bg-card rounded-2xl border shadow-sm hover:shadow-md transition-shadow"
            >
              <ClipboardList className="w-4 h-4 text-primary-text" />
              <span className="font-semibold text-foreground">{t(lang, "My Orders", "मेरा अर्डरहरू")}</span>
            </Link>
            <Link
              href={`${baseUrl}/bill`}
              className="flex items-center justify-center gap-2 p-3.5 bg-card rounded-2xl border shadow-sm hover:shadow-md transition-shadow"
            >
              <Receipt className="w-4 h-4 text-[#15803D]" />
              <span className="font-semibold text-foreground">{t(lang, "View Bill", "बिल हेर्नुहोस्")}</span>
            </Link>
          </div>
        )}

        {/* Call for assistance — bottom (requires an active table session) */}
        {orderingEnabled && tableSession && <div className="px-4 sm:px-6 mt-4 space-y-2">
          {restaurant.phone && (
            <div className="bg-card rounded-2xl border border-border shadow-sm p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5 text-[#15803D]" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-muted-foreground">{t(lang, "Call the restaurant", "रेस्टुरेन्टलाई कल गर्नुहोस्")}</p>
                <a href={`tel:${restaurant.phone.replace(/[^+\d]/g, "")}`} className="font-bold text-foreground block truncate">{restaurant.phone}</a>
              </div>
              <button
                onClick={copyPhone}
                className="h-9 px-3 rounded-xl border border-border text-muted-foreground hover:bg-muted/40 flex items-center gap-1.5 text-xs font-medium shrink-0"
              >
                {copiedPhone ? (
                  <><Check className="w-3.5 h-3.5 text-[#15803D]" /> {t(lang, "Copied", "कपी भयो")}</>
                ) : (
                  <><Copy className="w-3.5 h-3.5" /> {t(lang, "Copy", "कपी गर्नुहोस्")}</>
                )}
              </button>
            </div>
          )}
          <button onClick={callForHelp} disabled={calling} className="w-full flex items-center justify-between p-4 bg-muted text-primary-text rounded-2xl border border-primary/20 font-medium">
            <span className="flex items-center gap-2"><BellRing className="w-5 h-5" /> {t(lang, "Call for assistance", "सहायता माग्नुहोस्")}</span><span className="text-xs">{calling ? t(lang, "Sending…", "पठाउँदै…") : t(lang, "Always available", "सधैं उपलब्ध")}</span>
          </button>
        </div>}

        {/* Book + feedback/referral (separated from menu) */}
        <div className="px-4 sm:px-6 mt-10 pt-6 border-t border-border/60 space-y-4">
          {restaurant.bookingsEnabled && (
            <Link
              href={`${baseUrl}/book`}
              className="flex items-center justify-between gap-3 p-4 bg-card rounded-2xl border border-primary/20 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-5 h-5 text-primary-text" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">{t(lang, "Book a service", "सेवा बुक गर्नुहोस्")}</p>
                  <p className="text-xs text-muted-foreground">{t(lang, "Reserve a table, room or service", "टेबल, कोठा वा सेवा आरक्षण गर्नुहोस्")}</p>
                </div>
              </div>
              <span className="text-sm font-semibold text-primary-text">{t(lang, "Book", "बुकिङ")} →</span>
            </Link>
          )}
          <div className="pt-1">
            <p className="text-xs font-semibold tracking-[0.12em] uppercase text-muted-foreground mb-3">{t(lang, "Feedback & sharing", "प्रतिक्रिया र सेयर")}</p>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <ReviewPanel variant="compact" source="CUSTOMER" language={lang} />
              <ShareAppCard variant="compact" language={lang} />
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Cart Button */}
      {orderingEnabled && cartCount > 0 && (
        <div className="sticky-cart">
          <div className="max-w-lg mx-auto">
            <Link href={`${baseUrl}/cart`}>
              <Button className="w-full bg-primary text-primary-foreground hover:bg-primary/90 h-14 rounded-2xl text-base font-bold shadow-xl  flex items-center justify-between px-6">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="w-5 h-5" />
                  <span className="w-6 h-6 bg-white/20 rounded-full flex items-center justify-center text-sm">
                    {cartCount}
                  </span>
                </div>
                <span>{t(lang, "View Cart", "कार्ट हेर्नुहोस्")}</span>
                <span>{formatCurrency(cartTotal, restaurant.currency)}</span>
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Item Modal */}
      {orderingEnabled && selectedItem && (
        <MenuItemModal
          item={selectedItem}
          currency={restaurant.currency}
          lang={lang}
          accountType={restaurant.accountType}
          onClose={() => setSelectedItem(null)}
          onAddToCart={addToCart}
        />
      )}
    </div>
  );
}
