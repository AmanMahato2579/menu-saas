"use client";

import type { AdminUser } from "@/types";
import Link from "next/link";
import { ArrowLeft, Menu } from "lucide-react";
import { t } from "@/lib/i18n";
import NotificationBell from "./NotificationBell";

interface AdminHeaderProps {
  user: AdminUser;
  initialUnreadCount?: number;
  onMenuClick?: () => void;
  language?: string;
  /** When set, shows a compact "back" shortcut (used by the booking-only workspace). */
  backHref?: string;
}

export default function AdminHeader({ user, initialUnreadCount = 0, onMenuClick, language = "EN", backHref }: AdminHeaderProps) {
  const displayName = user.name?.trim() || "Admin";
  const firstName = displayName.split(" ")[0];
  return (
    <header className="bg-white border-b border-gray-200 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="md:hidden shrink-0 w-9 h-9 rounded-lg border border-gray-200 flex items-center justify-center hover:bg-gray-50 transition-colors"
          aria-label={t(language, "Open menu", "मेनु खोल्नुहोस्")}
        >
          <Menu className="w-5 h-5 text-gray-600" />
        </button>
        {backHref && (
          <Link
            href={backHref}
            aria-label={t(language, "Back to dashboard", "ड्यासबोर्डमा फर्कनुहोस्")}
            className="shrink-0 inline-flex items-center gap-1.5 h-9 px-2 sm:px-3 rounded-lg border border-gray-200 text-sm font-medium text-gray-600 hover:bg-gray-50 hover:text-orange-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {t(language, "Back to dashboard", "ड्यासबोर्डमा फर्कनुहोस्")}
            </span>
          </Link>
        )}
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-gray-900 truncate">
            {t(language, `Welcome back, ${firstName}!`, `${firstName}जीलाई फेरि स्वागत छ!`)}
          </h2>
          <p className="hidden sm:block text-sm text-gray-500" suppressHydrationWarning>
            {new Date().toLocaleDateString("en-US", {
              weekday: "long",
              year: "numeric",
              month: "long",
              day: "numeric",
              timeZone: "Asia/Kathmandu",
            })}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        <NotificationBell initialUnreadCount={initialUnreadCount} language={language} />
        <div className="w-9 h-9 rounded-lg bg-orange-500 flex items-center justify-center text-white font-semibold text-sm shadow shrink-0">
          {displayName.charAt(0).toUpperCase()}
        </div>
      </div>
    </header>
  );
}
