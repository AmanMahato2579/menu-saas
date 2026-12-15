"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import type { AdminUser } from "@/types";
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  QrCode,
  Settings,
  LogOut,
  Bell,
  HandPlatter,
  CalendarCheck,
  Wallet,
  Package,
} from "lucide-react";
import InstallPWA from "./InstallPWA";
import { BrandMark } from "./BrandMark";

interface AdminSidebarProps {
  user: AdminUser;
  /** Whether the drawer is open on mobile. Ignored at md+ where the sidebar is always visible. */
  open?: boolean;
  /** Called when a nav link is clicked, so the mobile drawer can close itself. */
  onNavigate?: () => void;
  language?: string;
  bookingsEnabled?: boolean;
  /** Render the dedicated booking-only workspace navigation. */
  bookingOnly?: boolean;
  /** Root path for navigation links (used by the /bookings-admin workspace). */
  basePath?: string;
}

export default function AdminSidebar({
  user,
  open = false,
  onNavigate,
  language = "EN",
  bookingsEnabled = false,
  bookingOnly = false,
  basePath = "/admin",
}: AdminSidebarProps) {
  const pathname = usePathname();

  const navItems = bookingOnly
    ? [
        { href: basePath, label: t(language, "Dashboard", "ड्यासबोर्ड"), icon: LayoutDashboard, exact: true },
        { href: `${basePath}/services`, label: t(language, "Services", "सेवाहरू"), icon: Package },
        { href: `${basePath}/bookings`, label: t(language, "Bookings & QR", "बुकिङ र QR"), icon: QrCode },
        { href: `${basePath}/revenue`, label: t(language, "Revenue", "आय"), icon: Wallet },
        { href: `${basePath}/notifications`, label: t(language, "Notifications", "सूचनाहरू"), icon: Bell },
        { href: `${basePath}/settings`, label: t(language, "Settings", "सेटिङहरू"), icon: Settings },
      ]
    : [
        { href: "/admin", label: t(language, "Dashboard", "ड्यासबोर्ड"), icon: LayoutDashboard, exact: true },
        { href: "/admin/service", label: t(language, "Take Order", "अर्डर लिनुहोस्"), icon: HandPlatter },
        { href: "/admin/orders", label: t(language, "Orders", "अर्डरहरू"), icon: ClipboardList },
        { href: "/admin/revenue", label: t(language, "Revenue", "आय"), icon: Wallet },
        { href: "/admin/menu", label: t(language, "Menu", "मेनु"), icon: UtensilsCrossed },
        { href: "/admin/tables", label: t(language, "Tables", "टेबलहरू"), icon: QrCode },
        ...(bookingsEnabled
          ? [{ href: "/admin/bookings", label: t(language, "Bookings", "बुकिङहरू"), icon: CalendarCheck } as const]
          : []),
        { href: "/admin/notifications", label: t(language, "Notifications", "सूचनाहरू"), icon: Bell },
        { href: "/admin/settings", label: t(language, "Settings", "सेटिङहरू"), icon: Settings },
      ];

  return (
    <aside
      className={cn(
        "admin-sidebar w-72 sm:w-64 flex flex-col shrink-0 text-white",
        "fixed inset-y-0 left-0 z-50 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "md:static md:translate-x-0",
        open ? "translate-x-0" : "-translate-x-full"
      )}
    >
      <div className="p-6 border-b border-white/10">
        <Link
          href={basePath}
          onClick={onNavigate}
          aria-label={t(language, "Go to dashboard", "ड्यासबोर्डमा जानुहोस्")}
          className="block rounded-lg -m-1 p-1 transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark
            showWordmark
            wordmarkClassName="text-white"
            iconClassName="h-9 w-9"
            subtitle={bookingOnly ? t(language, "Booking Admin", "बुकिङ एडमिन") : t(language, "Admin workspace", "एडमिन वर्कस्पेस")}
          />
        </Link>
      </div>

      {user.restaurantName && (
        <div className="px-6 py-3 border-b border-white/10">
          <p className="text-[11px] text-white/45 uppercase tracking-[0.08em] mb-1">{t(language, "Venue", "स्थान")}</p>
          <p className="text-sm font-medium text-white/85 truncate">{user.restaurantName}</p>
        </div>
      )}

      <nav className="flex-1 p-4 space-y-1 overflow-y-auto" aria-label={t(language, "Main navigation", "मुख्य नेभिगेसन")}>
        {navItems.map(({ href, label, icon: Icon, exact }) => {
          const isActive = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-sm font-medium transition-[background-color,color] duration-150",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isActive
                  ? "bg-primary text-white"
                  : "text-white/70 hover:text-white hover:bg-white/10"
              )}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>

      <InstallPWA language={language} />

      <div className="p-4 border-t border-white/10">
        <div className="px-3 py-2 mb-2">
          <p className="text-xs font-medium text-white/80 truncate">{user.name}</p>
          <p className="text-xs text-white/45 truncate">{user.email}</p>
        </div>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex items-center gap-3 px-3 py-2.5 w-full rounded-[10px] text-sm font-medium text-white/70 hover:text-white hover:bg-white/10 transition-[background-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <LogOut className="w-5 h-5" aria-hidden="true" />
          {t(language, "Log out", "लगआउट")}
        </button>
      </div>
    </aside>
  );
}
