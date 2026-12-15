"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PackageCheck, Table2, CheckCheck, RefreshCw, Bell, ArrowRightLeft } from "lucide-react";
import { cn, formatDateTimeShort } from "@/lib/utils";
import { t } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

interface Props {
  notifications: Notification[];
  unreadCount: number;
  language?: string;
}

function formatDate(dateStr: string) {
  return formatDateTimeShort(dateStr);
}

function NotificationIcon({ type }: { type: string }) {
  if (type === "NEW_ORDER") {
    return (
      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
        <PackageCheck className="w-5 h-5" />
      </div>
    );
  }
  if (type === "NEW_TABLE_SESSION") {
    return (
      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
        <Table2 className="w-5 h-5" />
      </div>
    );
  }
  if (type === "TABLE_TRANSFER") {
    return (
      <div className="w-10 h-10 rounded-full bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
        <ArrowRightLeft className="w-5 h-5" />
      </div>
    );
  }
  return (
    <div className="w-10 h-10 rounded-full bg-muted text-muted-foreground flex items-center justify-center shrink-0">
      <RefreshCw className="w-5 h-5" />
    </div>
  );
}

export default function NotificationsClient({ notifications, unreadCount: initialUnread, language = "EN" }: Props) {
  const router = useRouter();
  const lang = language;
  const [items, setItems] = useState(notifications);
  const [unreadCount, setUnreadCount] = useState(initialUnread);
  const [markingAll, setMarkingAll] = useState(false);

  const markOneRead = async (n: Notification) => {
    if (n.read) return;
    fetch(`/api/admin/notifications/${n.id}`, { method: "PATCH" }).catch(() => {});
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    setUnreadCount((c) => Math.max(0, c - 1));
    if (n.link) router.push(n.link);
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await fetch("/api/admin/notifications", { method: "PATCH" });
      setItems((prev) => prev.map((x) => (x.read ? x : { ...x, read: true })));
      setUnreadCount(0);
      router.refresh();
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {unreadCount > 0 && (
          <Button
            variant="outline"
            onClick={markAllRead}
            disabled={markingAll}
            className="h-9"
          >
            <CheckCheck className="w-4 h-4" />
            {t(lang, "Mark all as read", "सबै पढियो चिन्ह लगाउनुहोस्")}
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground">
          <div className="w-16 h-16 bg-muted rounded-2xl flex items-center justify-center mx-auto">
            <Bell className="w-8 h-8 text-muted-foreground" />
          </div>
          <p className="text-lg font-medium text-muted-foreground mt-4">{t(lang, "No notifications", "कुनै सूचना छैन")}</p>
          <p className="text-sm mt-1">
            {t(lang, "Notifications about new orders and table activity will appear here.", "नयाँ अर्डर र टेबल गतिविधिका सूचनाहरू यहाँ देखिनेछन्।")}
          </p>
        </div>
      ) : (
        <div className="bg-card rounded-xl border border-border overflow-hidden divide-y divide-border">
          {items.map((n) => (
            <div
              key={n.id}
              className={cn(
                "flex items-start gap-4 p-4",
                !n.read && "bg-muted/50"
              )}
            >
              <NotificationIcon type={n.type} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">{n.title}</p>
                  {!n.read && (
                    <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                  )}
                </div>
                <p className="text-sm text-muted-foreground mt-0.5">{n.message}</p>
                <p className="text-xs text-muted-foreground mt-1">{formatDate(n.createdAt)}</p>
              </div>
              {n.link && (
                <Link
                  href={n.link}
                  onClick={() => markOneRead(n)}
                  className="text-xs font-medium text-primary-text hover:text-primary-text mt-1 shrink-0"
                >
                  {t(lang, "View", "हेर्नुहोस्")}
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
