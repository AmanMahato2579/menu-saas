"use client";

import type { AdminUser } from "@/types";
import Link from "next/link";
import { ArrowLeft, Menu } from "lucide-react";
import { t } from "@/lib/i18n";
import NotificationBell from "./NotificationBell";
import ThemeToggle from "./ThemeToggle";

interface AdminHeaderProps {
  user: AdminUser;
  initialUnreadCount?: number;
  onMenuClick?: () => void;
  language?: string;
  /** When set, shows a compact "back" shortcut (used by the booking-only workspace). */
  backHref?: string;
}

function greeting(language: string): string {
  const hour = Number(
    new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hour12: false,
      timeZone: "Asia/Kathmandu",
    }).format(new Date())
  );
  if (hour < 12) return t(language, "Good morning", "शुभ बिहान");
  if (hour < 17) return t(language, "Good afternoon", "शुभ दिउँसो");
  return t(language, "Good evening", "शुभ साँझ");
}

export default function AdminHeader({ user, initialUnreadCount = 0, onMenuClick, language = "EN", backHref }: AdminHeaderProps) {
  const displayName = user.name?.trim() || "Admin";
  const firstName = displayName.split(" ")[0];
  return (
    <header className="bg-card border-b border-border px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-3 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="md:hidden shrink-0 w-11 h-11 rounded-[10px] border border-border flex items-center justify-center hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={t(language, "Open menu", "मेनु खोल्नुहोस्")}
        >
          <Menu className="w-5 h-5 text-foreground" />
        </button>
        {backHref && (
          <Link
            href={backHref}
            aria-label={t(language, "Back to dashboard", "ड्यासबोर्डमा फर्कनुहोस्")}
            className="shrink-0 inline-flex items-center gap-1.5 h-11 px-3 rounded-[10px] border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">
              {t(language, "Back to dashboard", "ड्यासबोर्डमा फर्कनुहोस्")}
            </span>
          </Link>
        )}
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-foreground truncate font-heading" suppressHydrationWarning>
            {t(language, `${greeting(language)}, ${firstName}`, `${firstName}जी, ${greeting(language)}`)}
          </h2>
          <p className="hidden sm:block text-sm text-muted-foreground" suppressHydrationWarning>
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
        <ThemeToggle language={language} />
        <NotificationBell initialUnreadCount={initialUnreadCount} language={language} />
        <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-semibold text-sm shrink-0" aria-hidden="true">
          {displayName.charAt(0).toUpperCase()}
        </div>
      </div>
    </header>
  );
}
