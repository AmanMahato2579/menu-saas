import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  QrCode,
  Settings,
  Bell,
  HandPlatter,
  CalendarCheck,
  Wallet,
  Package,
  Star,
} from "lucide-react";
import { t } from "@/lib/i18n";
import type { AdminAccessContext } from "@/lib/admin-access";
import { canBookings, canManageMenu, canManageOrders, canSeeRevenue, canTakeOrders, canUseMenu, canUseQrTables } from "@/lib/admin-access";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  featureKey?: string;
};
export type NavGroup = { label: string; items: NavItem[] };

export function buildAdminNav(opts: {
  language: string;
  basePath?: string;
  bookingOnly?: boolean;
  ctx?: AdminAccessContext;
}): NavGroup[] {
  const { language, basePath = "/admin", bookingOnly = false, ctx } = opts;
  const base = basePath.replace(/\/+$/, "") || "/admin";

  if (bookingOnly) {
    return [
      {
        label: t(language, "Workspace", "कार्यक्षेत्र"),
        items: [
          { href: base, label: t(language, "Dashboard", "ड्यासबोर्ड"), icon: LayoutDashboard, exact: true },
        ],
      },
      {
        label: t(language, "Bookings", "बुकिङ"),
        items: [
          { href: `${base}/services`, label: t(language, "Services", "सेवाहरू"), icon: Package, featureKey: "bookings" },
          { href: `${base}/bookings`, label: t(language, "Bookings & QR", "बुकिङ र QR"), icon: QrCode, featureKey: "bookings" },
          { href: `${base}/revenue`, label: t(language, "Revenue", "आय"), icon: Wallet, featureKey: "bookings" },
        ],
      },
      {
        label: t(language, "Manage", "व्यवस्थापन"),
        items: [
          { href: `${base}/notifications`, label: t(language, "Notifications", "सूचनाहरू"), icon: Bell },
          { href: "/rate-us", label: t(language, "Rate & Share", "मूल्याङ्कन र सेयर"), icon: Star },
          { href: `${base}/settings`, label: t(language, "Settings", "सेटिङहरू"), icon: Settings },
        ],
      },
    ];
  }

  // Defensive: if context missing (legacy usage), show conservative full nav.
  const showOrdering = ctx ? canTakeOrders(ctx) : true;
  const showOrders = ctx ? canManageOrders(ctx) : true;
  const showTables = ctx ? canUseQrTables(ctx) : true;
  const showMenu = ctx ? canUseMenu(ctx) : true;
  const showBookings = ctx ? canBookings(ctx) : false;
  const showRevenue = ctx ? canSeeRevenue(ctx) : true;
  void canManageMenu; // menu_management is enforced inside menu pages/APIs.

  const catalogueLabel =
    ctx?.accountType === "RESTAURANT"
      ? t(language, "Catalogue", "क्याटलग")
      : ctx?.accountType === "BEAUTY_STUDIO"
        ? t(language, "Services catalogue", "सेवा क्याटलग")
        : ctx?.accountType === "HANDICRAFT"
          ? t(language, "Products catalogue", "उत्पादन क्याटलग")
          : ctx?.accountType === "RESORT" || ctx?.accountType === "POOL_HOUSE"
            ? t(language, "Packages & facilities", "प्याकेज र सुविधाहरू")
            : t(language, "Business catalogue", "व्यवसाय क्याटलग");

  const operations: NavItem[] = [];
  if (showOrdering) operations.push({ href: `${base}/service`, label: t(language, "Take Order", "अर्डर लिनुहोस्"), icon: HandPlatter, featureKey: "ordering" });
  if (showOrders) operations.push({ href: `${base}/orders`, label: t(language, "Orders", "अर्डरहरू"), icon: ClipboardList, featureKey: "order_management" });
  if (showTables) operations.push({ href: `${base}/tables`, label: t(language, "Tables", "टेबलहरू"), icon: QrCode, featureKey: "qr_tables" });
  if (showMenu) operations.push({ href: `${base}/menu`, label: catalogueLabel, icon: UtensilsCrossed, featureKey: "digital_menu" });

  const bookingsMoney: NavItem[] = [];
  if (showBookings) {
    bookingsMoney.push({ href: `${base}/bookings/services`, label: t(language, "Bookable services", "बुक हुने सेवाहरू"), icon: Package, featureKey: "bookings" });
    bookingsMoney.push({ href: `${base}/bookings`, label: t(language, "Bookings & QR", "बुकिङ र QR"), icon: CalendarCheck, featureKey: "bookings" });
  }
  if (showRevenue) bookingsMoney.push({ href: `${base}/revenue`, label: t(language, "Revenue", "आय"), icon: Wallet });

  const groups: NavGroup[] = [
    {
      label: t(language, "Workspace", "कार्यक्षेत्र"),
      items: [{ href: base, label: t(language, "Dashboard", "ड्यासबोर्ड"), icon: LayoutDashboard, exact: true }],
    },
  ];
  if (operations.length > 0) groups.push({ label: t(language, "Operations", "सञ्चालन"), items: operations });
  if (bookingsMoney.length > 0) groups.push({ label: t(language, "Bookings & money", "बुकिङ र आय"), items: bookingsMoney });
  groups.push({
    label: t(language, "Manage", "व्यवस्थापन"),
    items: [
      { href: `${base}/notifications`, label: t(language, "Notifications", "सूचनाहरू"), icon: Bell },
      { href: `${base}/reviews`, label: t(language, "Rate & Share", "मूल्याङ्कन र सेयर"), icon: Star },
      { href: `${base}/settings`, label: t(language, "Settings", "सेटिङहरू"), icon: Settings },
    ],
  });
  return groups;
}
