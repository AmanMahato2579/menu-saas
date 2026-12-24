import { notFound } from "next/navigation";
import Link from "next/link";
import { getRestaurantBySlug, getPublicMenu, getBookableServices } from "@/lib/db";
import type { Metadata } from "next";
import { formatCurrency } from "@/lib/utils";
import { loadOperationalRestaurant, getEffectiveAccess, canOrder, canBook } from "@/lib/plans";
import { t } from "@/lib/i18n";
import { QrCode, Utensils, Languages, CalendarCheck, CheckCircle2, MapPin, Phone } from "lucide-react";

interface Props {
  params: Promise<{ restaurantSlug: string }>;
  searchParams: Promise<{ lang?: string; booked?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { restaurantSlug } = await params;
  const restaurant = await getRestaurantBySlug(restaurantSlug);
  const surfaceName = restaurant?.accountType === "RESTAURANT"
    ? "Menu"
    : restaurant?.accountType === "BEAUTY_STUDIO"
      ? "Services"
      : "Catalogue";
  return {
    title: restaurant ? `${restaurant.name} | ${surfaceName}` : "Page Not Found",
    description: restaurant?.description ?? undefined,
  };
}

export const dynamic = "force-dynamic";

function foodTypeBadge(type: string | null | undefined) {
  if (type === "VEG") {
    return <span className="w-3 h-3 rounded-sm border-2 border-green-600 flex-shrink-0" title="Veg" />;
  }
  if (type === "NON_VEG") {
    return <span className="w-3 h-3 rounded-sm border-2 border-red-600 flex-shrink-0" title="Non-Veg" />;
  }
  return <span className="w-3 h-3 rounded-sm border-2 border-border flex-shrink-0" title="Other" />;
}

export default async function SlugMenuPage({ params, searchParams }: Props) {
  const { restaurantSlug } = await params;
  const { lang: langParam, booked } = await searchParams;
  const lang = langParam === "NEP" ? "NEP" : "EN";
  const toggleHref = lang === "NEP" ? `/r/${restaurantSlug}` : `/r/${restaurantSlug}?lang=NEP`;

  const restaurant = await getRestaurantBySlug(restaurantSlug);
  if (!restaurant) notFound();

  if (!restaurant.isActive) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-muted">
        <div className="text-5xl mb-4">🔒</div>
        <h1 className="text-2xl font-bold text-foreground mb-2">{t(lang, "Page Unavailable", "पेज उपलब्ध छैन")}</h1>
        <p className="text-muted-foreground text-center max-w-sm">
          {t(lang, "This business page is currently unavailable. Please contact the business directly.", "यो व्यवसायको पेज अहिले उपलब्ध छैन। कृपया व्यवसायमा सीधै सम्पर्क गर्नुहोस्।")}
        </p>
      </div>
    );
  }

  // Subscription gating: BRONZE = view-only menu; ordering needs the `ordering` feature.
  const op = await loadOperationalRestaurant(restaurant.id);
  const access = op ? await getEffectiveAccess(op) : null;
  const orderingEnabled = access ? canOrder(access, restaurant.accountType) : false;
  const bookingEnabled = access && op ? canBook(access, op.bookingsEnabled) : false;

  const categories = await getPublicMenu(restaurant.id);
  const totalItems = categories.reduce((n, c) => n + c.menuItems.length, 0);
  const bookableServices = bookingEnabled ? await getBookableServices(restaurant.id) : [];
  const hasBookableServices = bookableServices.length > 0;
  const showMenu = totalItems > 0;
  const showBooking = bookingEnabled && hasBookableServices;
  const bookingOnly = showBooking && !showMenu;
  const catalogueFirst = restaurant.catalogueSectionOrder === "CATALOGUE,BOOKABLE_SERVICES";
  const isRestaurant = restaurant.accountType === "RESTAURANT";
  const hasRealWifi = Boolean(restaurant.wifiName?.trim() || restaurant.wifiPassword?.trim());
  const surfaceLabel =
    bookingOnly
      ? t(lang, "Bookings", "बुकिङ")
      : isRestaurant
        ? t(lang, "Digital Menu", "डिजिटल मेनु")
        : restaurant.accountType === "BEAUTY_STUDIO"
          ? t(lang, "Services", "सेवाहरू")
          : restaurant.accountType === "HANDICRAFT"
            ? t(lang, "Products", "उत्पादन")
            : restaurant.accountType === "RESORT" || restaurant.accountType === "POOL_HOUSE"
              ? t(lang, "Packages & facilities", "प्याकेज र सुविधाहरू")
              : t(lang, "Business Catalogue", "व्यवसायिक क्याटलग");
  const surfaceIcon = bookingOnly ? "📅" : isRestaurant ? "🍽️" : "📦";
  const catalogueItemIcon =
    isRestaurant
      ? "🍽️"
      : restaurant.accountType === "BEAUTY_STUDIO"
        ? "✂️"
        : restaurant.accountType === "HANDICRAFT"
          ? "🧵"
            : restaurant.accountType === "POOL_HOUSE"
              ? "🍽️"
            : restaurant.accountType === "RESORT"
              ? "🏨"
            : "📦";

  return (
    <div className="min-h-screen customer-surface pb-[calc(4rem+env(safe-area-inset-bottom))]">
      {/* Hero */}
      <div className="text-foreground px-4 pt-8 pb-8 sm:pt-10 sm:pb-10 relative menu-hero-gradient overflow-hidden border-b border-border/70">
        <div className="absolute inset-y-0 right-0 w-1/2 opacity-30 pointer-events-none" style={{backgroundImage:"radial-gradient(circle at 70% 30%, var(--color-primary) 0, transparent 42%)"}} />
        <div className="max-w-6xl mx-auto relative">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
            <div className="flex items-center gap-4">
              {restaurant.logoUrl ? (
                <img
                  src={restaurant.logoUrl}
                  alt={restaurant.name}
                  className="w-20 h-20 rounded-2xl object-cover shadow-2xl ring-2 ring-white/20"
                />
              ) : (
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-primary/10 border border-primary/15 flex items-center justify-center text-4xl">
                  {surfaceIcon}
                </div>
              )}
              <div>
                <p className="text-primary-text text-xs font-semibold tracking-[0.18em] uppercase mb-1">
                  {surfaceLabel}
                </p>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-foreground">{restaurant.name}</h1>
                {restaurant.description && (
                  <p className="text-muted-foreground text-sm mt-2 max-w-2xl">{restaurant.description}</p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href={toggleHref}
                className="inline-flex items-center gap-2 text-sm px-4 py-2 rounded-full border border-border bg-card text-foreground hover:bg-muted transition-colors"
              >
                <Languages className="w-4 h-4" />
                {lang === "EN" ? "नेपाली" : "English"}
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6">

        {/* Business introduction */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className={`${hasRealWifi ? "lg:col-span-2" : "lg:col-span-3"} bg-card/90 backdrop-blur rounded-2xl border border-border shadow-sm p-5`}>
            <div className="min-w-0">
              <p className="font-semibold text-foreground text-lg">{t(lang, "About", "परिचय")}</p>
              {restaurant.address?.trim() && (
                <p className="text-sm text-muted-foreground mt-1 inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4" /> {restaurant.address}
                </p>
              )}
              {restaurant.phone?.trim() && (
                <a href={`tel:${restaurant.phone}`} className="text-sm text-muted-foreground mt-1 flex items-center gap-1.5 hover:text-foreground">
                  <Phone className="w-4 h-4" /> {restaurant.phone}
                </a>
              )}
              {restaurant.openingHours && (
                <p className="text-xs text-muted-foreground mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-muted">{t(lang, "Open:", "खुल्ने समय:")} {restaurant.openingHours}</p>
              )}
            </div>
          </div>
          {hasRealWifi && (
            <div className="bg-card/90 backdrop-blur rounded-2xl border border-border shadow-sm p-5">
              <p className="text-xs font-semibold text-foreground uppercase tracking-wide">{t(lang, "WiFi for guests", "अतिथिका लागि WiFi")}</p>
              {restaurant.wifiName?.trim() && <p className="text-sm font-medium text-foreground mt-1">{restaurant.wifiName.trim()}</p>}
              {restaurant.wifiPassword?.trim() && <p className="text-xs text-muted-foreground mt-1">{t(lang, "Password", "पासवर्ड")}: <span className="font-mono text-foreground">{restaurant.wifiPassword.trim()}</span></p>}
            </div>
          )}
        </div>

        {booked === "1" && (
          <div className="mt-4 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7] p-4 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" />
            <div>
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
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Ordering / status notice */}
          {showMenu && orderingEnabled ? (
            <div className="rounded-2xl border border-primary/15 bg-card/90 backdrop-blur p-5 flex items-start gap-3 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <QrCode className="w-5 h-5 text-primary-text" />
              </div>
              <div>
                <p className="font-semibold text-foreground">{t(lang, "Ordering is available at the table", "टेबलमा अर्डर उपलब्ध छ")}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {t(lang, "Scan the QR code printed on your table to start ordering online.", "टेबलमा छापिएको QR कोड स्क्यान गरेर अनलाइन अर्डर सुरु गर्नुहोस्।")}
                  {restaurant.openingHours && (
                    <span className="block mt-1">{t(lang, "Open hours:", "खुल्ने समय:")} {restaurant.openingHours}</span>
                  )}
                </p>
              </div>
            </div>
          ) : showMenu ? (
            <div className="rounded-2xl border border-border bg-card/90 backdrop-blur p-5 flex items-start gap-3 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
                {isRestaurant ? <Utensils className="w-5 h-5 text-muted-foreground" /> : <MapPin className="w-5 h-5 text-muted-foreground" />}
              </div>
              <div>
                <p className="font-semibold text-foreground">
                  {isRestaurant ? t(lang, "Browse the menu", "मेनु हेर्नुहोस्") : t(lang, "Browse the catalogue", "क्याटलग हेर्नुहोस्")}
                </p>
                <p className="text-sm text-muted-foreground mt-1">
                  {isRestaurant
                    ? t(lang, "For ordering, please contact the restaurant. Online ordering is not enabled for this menu.", "अर्डरका लागि कृपया रेस्टुरेन्टमा सम्पर्क गर्नुहोस्। यो मेनुको लागि अनलाइन अर्डर सक्षम छैन।")
                    : t(lang, "Contact the business to confirm current availability, pricing, or purchase details.", "उपलब्धता, मूल्य वा खरिद विवरण पुष्टि गर्न व्यवसायमा सम्पर्क गर्नुहोस्।")}
                </p>
              </div>
            </div>
          ) : showBooking ? (
            <div className="rounded-2xl border border-primary/15 bg-card/90 backdrop-blur p-5 flex items-start gap-3 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                <CalendarCheck className="w-5 h-5 text-primary-text" />
              </div>
              <div>
                <p className="font-semibold text-foreground">{t(lang, "Bookings available", "बुकिङ उपलब्ध छ")}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {t(lang, "Choose a service below and send a booking request. The business will confirm it with you.", "तल सेवा छान्नुहोस् र बुकिङ अनुरोध पठाउनुहोस्। व्यवसायले तपाईंलाई पुष्टि गर्नेछ।")}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-card/90 backdrop-blur p-5 flex items-start gap-3 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center shrink-0">
                <Utensils className="w-5 h-5 text-muted-foreground" />
              </div>
              <div>
                <p className="font-semibold text-foreground">{t(lang, "No public services available yet", "अहिलेसम्म सार्वजनिक सेवा उपलब्ध छैन")}</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {t(lang, "Please contact the business directly for availability.", "उपलब्धताका लागि कृपया व्यवसायमा सीधै सम्पर्क गर्नुहोस्।")}
                </p>
              </div>
            </div>
          )}

          {showBooking && (
            <Link
              href={`/r/${restaurantSlug}/book`}
              className="flex items-center justify-center gap-3 rounded-2xl border border-primary/20 bg-primary/10 p-5 font-semibold text-primary-text hover:bg-primary/15 transition-all shadow-sm min-h-[88px]"
            >
              <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center">
                <CalendarCheck className="w-5 h-5" />
              </div>
              <span>{t(lang, "View & book services", "सेवाहरू हेर्नुहोस् र बुक गर्नुहोस्")}</span>
            </Link>
          )}
        </div>

        {/* Unified section jump bar when both services and catalogue items exist */}
        {showBooking && showMenu && (
          <div className="mt-8 flex gap-2 overflow-x-auto pb-1">
            <a
              href="#bookable-services"
              className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-sm font-medium shadow-sm"
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              {t(lang, "Bookable Services", "बुक हुने सेवाहरू")} ({bookableServices.length})
            </a>
            {categories.map((cat) => (
              <a
                key={cat.id}
                href={`#cat-${cat.id}`}
                className="shrink-0 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:border-primary/30 transition-colors"
              >
                {cat.name}
              </a>
            ))}
          </div>
        )}

        <div className="flex flex-col">
        {/* Booking services (shown in the same catalogue layout) */}
        {showBooking && (
          <section id="bookable-services" className={`${catalogueFirst ? "order-2" : "order-1"} mt-8 scroll-mt-6 space-y-4`}>
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-foreground tracking-tight">{t(lang, "Bookable Services", "बुक हुने सेवाहरू")}</h2>
                <p className="text-sm text-muted-foreground mt-1">{t(lang, "Browse available services and select one to book or enquire.", "उपलब्ध सेवाहरू हेर्नुहोस् र बुक गर्न वा सोधपुछ गर्न छान्नुहोस्।")}</p>
              </div>
              <span className="text-xs text-muted-foreground bg-card border border-border rounded-full px-3 py-1">{bookableServices.length} {t(lang, "services", "सेवाहरू")}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {bookableServices.map((service) => {
                const activePlans = service.plans.filter((p) => p.isActive);
                const lowestPlan = activePlans.length
                  ? Math.min(...activePlans.map((p) => p.price.toNumber()))
                  : null;
                const displayPrice = lowestPlan ?? service.price.toNumber();
                return (
                  <Link key={service.id} href={`/r/${restaurantSlug}/book?service=${service.id}`} className="bg-card/95 rounded-2xl shadow-sm border border-border flex overflow-hidden menu-card-hover">
                    {service.imageUrl ? (
                      <img src={service.imageUrl} alt={service.name} className="w-28 sm:w-32 min-h-[120px] object-cover shrink-0" loading="lazy" />
                    ) : (
                      <div className="w-24 sm:w-28 min-h-[120px] shrink-0 bg-gradient-to-br from-primary/15 via-primary/8 to-muted flex items-center justify-center">
                        <CalendarCheck className="w-8 h-8 text-primary-text" strokeWidth={1.6} />
                      </div>
                    )}
                    <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <p className="font-semibold text-foreground leading-snug">{service.name}</p>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary-text">
                            {service.isBookable ? t(lang, "Bookable", "बुक हुने") : t(lang, "Info only", "जानकारी")}
                          </span>
                        </div>
                        {service.description && <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{service.description}</p>}
                        <p className="text-[11px] text-muted-foreground mt-1.5">
                          {t(lang, "Up to", "सम्म")} {service.capacity} {t(lang, "guests", "जना")} · {Math.round(service.slotDurationMinutes / 60)}h
                          {activePlans.length > 0 ? ` · ${activePlans.length} ${t(lang, "plans", "योजना")}` : ""}
                        </p>
                      </div>
                      <div className="flex items-end justify-between mt-3 gap-2">
                        <p className="font-bold text-primary-text text-base">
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
          </section>
        )}

        {/* Menu */}
        {showMenu ? (
          <div className={`${catalogueFirst ? "order-1" : "order-2"} mt-10 space-y-10`}>
            {categories.map((category) => (
              <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-6">
                <div className="flex items-end justify-between gap-4 mb-4">
                  <div>
                    <h2 className="text-2xl font-bold text-foreground tracking-tight">{category.name}</h2>
                    {category.description && <p className="text-sm text-muted-foreground mt-1">{category.description}</p>}
                  </div>
                  <span className="text-xs text-muted-foreground bg-card border border-border rounded-full px-3 py-1">{category.menuItems.length} {t(lang, "items", "वस्तुहरू")}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {category.menuItems.map((item) => {
                    const basePrice = item.price.toNumber();
                    const finalPrice =
                      item.discountPercent > 0 ? basePrice - (basePrice * item.discountPercent) / 100 : basePrice;
                    const priced = item.variants.map((v) => v.price.toNumber());
                    const bestVariant = priced.length ? Math.max(...priced) : null;
                    const lowVariant = priced.length ? Math.min(...priced) : null;
                    return (
                      <div key={item.id} className="bg-card/95 rounded-2xl shadow-sm border border-border flex overflow-hidden menu-card-hover">
                        {(item as { imageUrl?: string | null }).imageUrl ? (
                          <img
                            src={(item as { imageUrl: string }).imageUrl}
                            alt={item.name}
                            className="w-28 sm:w-32 h-full min-h-[120px] object-cover shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-24 sm:w-28 min-h-[120px] shrink-0 bg-gradient-to-br from-primary/10 to-primary/5 flex items-center justify-center text-2xl">{catalogueItemIcon}</div>
                        )}
                        <div className="flex-1 p-4 flex flex-col justify-between min-w-0">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              {isRestaurant && foodTypeBadge(item.foodType)}
                              <p className="font-semibold text-foreground leading-snug">{item.name}</p>
                              {item.isFeatured && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary-text">
                                  {t(lang, "Featured", "विशेष")}
                                </span>
                              )}
                              {item.catalogueType !== "PRODUCT" && (
                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                  {item.catalogueType.toLowerCase()}
                                </span>
                              )}
                            </div>
                            {item.description && (
                              <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.description}</p>
                            )}
                            {item.specifications && (
                              <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                                {item.specifications.split(/\r?\n/).map((detail) => detail.trim()).filter(Boolean).slice(0, 4).map((detail, index) => (
                                  <li key={`${item.id}-detail-${index}`} className="line-clamp-1">• {detail}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="flex items-end justify-between mt-3 gap-2">
                            <div className="flex flex-col">
                              {item.discountPercent > 0 && !item.priceOnRequest && (
                                <span className="text-xs text-muted-foreground line-through">
                                  {formatCurrency(basePrice, restaurant.currency)}
                                </span>
                              )} 
                              <p className="font-bold text-primary-text text-base">
                                {item.priceOnRequest
                                  ? t(lang, "Contact for price", "मूल्यका लागि सम्पर्क गर्नुहोस्")
                                  : bestVariant != null && lowVariant != null
                                  ? `${formatCurrency(lowVariant, restaurant.currency)} – ${formatCurrency(bestVariant, restaurant.currency)}`
                                  : formatCurrency(finalPrice, restaurant.currency)}
                                {!item.priceOnRequest && item.unitLabel && <span className="ml-1 text-xs font-normal text-muted-foreground">{item.unitLabel}</span>}
                              </p>
                            </div>
                            {item.discountPercent > 0 && !item.priceOnRequest && (
                              <span className="text-[10px] font-semibold px-2 py-1 rounded-full bg-primary/10 text-primary-text">{item.discountPercent}% off</span>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        ) : !showBooking ? (
          <div className="text-center py-24 px-4 text-muted-foreground bg-card/60 rounded-3xl border border-dashed border-border mt-8">
            <p className="text-4xl mb-3">📭</p>
            <p className="font-medium text-lg">{t(lang, "Nothing is published here yet", "यहाँ अहिलेसम्म केही प्रकाशित गरिएको छैन")}</p>
            <p className="text-sm mt-2">{t(lang, "Please check back soon or contact the business directly.", "कृपया पछि फेरि हेर्नुहोस् वा व्यवसायमा सीधै सम्पर्क गर्नुहोस्।")}</p>
          </div>
        ) : null}
        </div>

        <footer className="mt-14 pb-4 text-center text-sm text-muted-foreground">
          <Link href="/" className="hover:text-foreground transition-colors">Powered by Qveyra</Link>
        </footer>
      </div>
    </div>
  );
}
