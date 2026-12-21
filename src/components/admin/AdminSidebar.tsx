"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";
import type { AdminUser } from "@/types";
import { LogOut } from "lucide-react";
import InstallPWA from "./InstallPWA";
import { BrandMark } from "./BrandMark";
import { buildAdminNav, type NavGroup } from "@/lib/admin-nav";
import type { AdminAccessContext } from "@/lib/admin-access";

interface AdminSidebarProps {
  user: AdminUser;
  /** Whether the drawer is open on mobile. Ignored at md+ where the sidebar is always visible. */
  open?: boolean;
  /** Called when a nav link is clicked, so the mobile drawer can close itself. */
  onNavigate?: () => void;
  language?: string;
  /** Render the dedicated booking-only workspace navigation. */
  bookingOnly?: boolean;
  /** Root path for navigation links (used by the /bookings-admin workspace). */
  basePath?: string;
  /** Effective feature context; controls which nav items are shown. */
  accessContext?: AdminAccessContext;
}

export default function AdminSidebar({
  user,
  open = false,
  onNavigate,
  language = "EN",
  bookingOnly = false,
  basePath = "/admin",
  accessContext,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const navGroups: NavGroup[] = buildAdminNav({ language, bookingOnly, basePath, ctx: accessContext });

  const venueInitials = (user.restaurantName ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("") || "Q";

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
        <div className="px-5 py-3 border-b border-white/10 flex items-center gap-3">
          <div
            className="h-9 w-9 shrink-0 rounded-xl bg-[rgba(167,139,250,0.20)] text-violet-100 border border-white/10 flex items-center justify-center text-xs font-bold tracking-wide"
            aria-hidden="true"
          >
            {venueInitials}
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-white/45 uppercase tracking-[0.1em]">{t(language, "Your venue", "तपाईंको स्थान")}</p>
            <p className="text-sm font-medium text-white/90 truncate">{user.restaurantName}</p>
          </div>
        </div>
      )}

      <nav className="flex-1 px-3 py-4 space-y-4 overflow-y-auto" aria-label={t(language, "Main navigation", "मुख्य नेभिगेसन")}>
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/35">
              {group.label}
            </p>
            {group.items.map(({ href, label, icon: Icon, exact }) => {
              const isActive = exact
                ? pathname === href
                : pathname === href ||
                  (pathname.startsWith(href) &&
                    !(href === "/admin/bookings" && pathname.startsWith("/admin/bookings/services")));
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={onNavigate}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-[10px] text-sm font-medium transition-[background-color,color] duration-150",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    isActive
                      ? "bg-[rgba(167,139,250,0.18)] text-white ring-1 ring-inset ring-white/10"
                      : "text-white/70 hover:text-white hover:bg-white/10"
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{label}</span>
                  {isActive && <span className="h-1.5 w-1.5 rounded-full bg-violet-300" aria-hidden="true" />}
                </Link>
              );
            })}
          </div>
        ))}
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
