"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AdminUser } from "@/types";
import AdminSidebar from "./AdminSidebar";
import AdminHeader from "./AdminHeader";
import PushNotificationPrompt from "./PushNotificationPrompt";
import { validBrandColor } from "@/lib/brand";
import type { AdminAccessContext } from "@/lib/admin-access";

interface AdminShellProps {
  user: AdminUser;
  initialUnreadCount: number;
  language?: string;
  brandColor?: string;
  /** Use the dedicated booking-only navigation and labels. */
  bookingOnly?: boolean;
  /** Root path for navigation links (defaults to /admin). */
  basePath?: string;
  /** Effective feature context; controls which nav items are shown. */
  accessContext?: AdminAccessContext;
  children: React.ReactNode;
}

export default function AdminShell({
  user,
  initialUnreadCount,
  language = "EN",
  brandColor = "violet",
  bookingOnly = false,
  basePath = "/admin",
  accessContext,
  children,
}: AdminShellProps) {
  const pathname = usePathname();
  const [openedForPath, setOpenedForPath] = useState<string | null>(null);
  const sidebarOpen = openedForPath === pathname;

  const closeSidebar = () => setOpenedForPath(null);
  const toggleSidebar = () =>
    setOpenedForPath((prev) => (prev === pathname ? null : pathname));

  useEffect(() => {
    if (sidebarOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [sidebarOpen]);

  return (
    <div data-brand-root data-brand={validBrandColor(brandColor)} className="flex h-screen bg-background overflow-hidden">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[rgba(18,18,58,0.45)] md:hidden"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <AdminSidebar
        user={user}
        open={sidebarOpen}
        onNavigate={closeSidebar}
        language={language}
        bookingOnly={bookingOnly}
        basePath={basePath}
        accessContext={accessContext}
      />

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <AdminHeader
          user={user}
          initialUnreadCount={initialUnreadCount}
          onMenuClick={toggleSidebar}
          language={language}
          backHref={bookingOnly && pathname !== basePath ? basePath : undefined}
        />
        <main className="app-canvas flex-1 overflow-y-auto p-4 md:p-6">
          <PushNotificationPrompt language={language} />
          {children}
        </main>
      </div>
    </div>
  );
}
