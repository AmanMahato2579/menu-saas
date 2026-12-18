"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as Popover from "@radix-ui/react-popover";
import { Bell, BellRing, CheckCheck, Loader2, PackageCheck, Table2, RefreshCw, X, CalendarCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

const POLL_INTERVAL = 3000;
const ATTENTION_TYPES = new Set(["NEW_TABLE_SESSION", "ASSISTANCE_REQUEST", "NEW_ORDER", "NEW_BOOKING"]);

function playAttentionSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();

    // Three ascending notes make a clear, attention-grabbing chime that is
    // easy to hear even when the admin is on another screen/tab.
    const notes = [
      { freq: 660, time: 0.0 },
      { freq: 880, time: 0.28 },
      { freq: 1174.66, time: 0.56 }, // D6
    ];
    const duration = 0.35; // seconds each note sustains
    const total = 1.5;

    notes.forEach(({ freq, time }) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = "triangle";
      oscillator.frequency.setValueAtTime(freq, context.currentTime + time);
      // Per-note envelope: quick attack, gentle decay
      gain.gain.setValueAtTime(0.0001, context.currentTime + time);
      gain.gain.exponentialRampToValueAtTime(0.28, context.currentTime + time + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + time + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + time);
      oscillator.stop(context.currentTime + time + duration + 0.05);
      oscillator.addEventListener("ended", () => {
        if (time + duration >= total - 0.1) context.close();
      });
    });

    // Vibrate on mobile: three short pulses matching the chime rhythm.
    // (Only works on Android; iOS Safari ignores navigator.vibrate.)
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate([120, 90, 120, 90, 220]);
    }
  } catch { /* Browsers may block sound until the owner interacts with the page. */ }
}

function timeAgo(dateStr: string, language?: string) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return t(language, "just now", "भर्खरै");
  if (mins < 60) return t(language, `${mins}m ago`, `${mins} मिनेट अघि`);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t(language, `${hours}h ago`, `${hours} घण्टा अघि`);
  const days = Math.floor(hours / 24);
  return t(language, `${days}d ago`, `${days} दिन अघि`);
}

function NotificationIcon({ type }: { type: string }) {
  if (type === "NEW_ORDER") {
    return (
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
        <PackageCheck className="w-4 h-4" />
      </div>
    );
  }
  if (type === "NEW_TABLE_SESSION") {
    return (
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary-text flex items-center justify-center shrink-0">
        <Table2 className="w-4 h-4" />
      </div>
    );
  }
  if (type === "NEW_BOOKING") {
    return (
      <div className="w-8 h-8 rounded-full bg-primary/10 text-indigo-600 flex items-center justify-center shrink-0">
        <CalendarCheck className="w-4 h-4" />
      </div>
    );
  }
  return (
    <div className="w-8 h-8 rounded-full bg-muted text-muted-foreground flex items-center justify-center shrink-0">
      <RefreshCw className="w-4 h-4" />
    </div>
  );
}

export default function NotificationBell({ initialUnreadCount = 0, language = "EN" }: { initialUnreadCount?: number; language?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(initialUnreadCount);
  const [loading, setLoading] = React.useState(false);
  const [markingAll, setMarkingAll] = React.useState(false);
  const [attentionNotification, setAttentionNotification] = React.useState<Notification | null>(null);
  const alertedIds = React.useRef(new Set<string>());
  const isFirstFetch = React.useRef(true);

  const fetchNotifications = React.useCallback(async () => {
    try {
      const res = await fetch("/api/admin/notifications?limit=15");
      if (!res.ok) return;
      const data = await res.json();
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      const urgent = data.notifications.find((notification: Notification) => !notification.read && ATTENTION_TYPES.has(notification.type));
      if (isFirstFetch.current) {
        data.notifications.forEach((notification: Notification) => alertedIds.current.add(notification.id));
        isFirstFetch.current = false;
      } else if (urgent && !alertedIds.current.has(urgent.id)) {
        alertedIds.current.add(urgent.id);
        setAttentionNotification(urgent);
        playAttentionSound();
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const run = () => {
      void fetchNotifications();
    };
    const firstRun = setTimeout(run, 0);
    const interval = setInterval(run, POLL_INTERVAL);
    return () => {
      clearTimeout(firstRun);
      clearInterval(interval);
    };
  }, [fetchNotifications]);

  const openDropdown = () => {
    setLoading(true);
    setOpen((prev) => !prev);
    fetchNotifications();
  };

  const markAllRead = async () => {
    setMarkingAll(true);
    try {
      await fetch("/api/admin/notifications", { method: "PATCH" });
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => (n.read ? n : { ...n, read: true })));
    } catch {
      // ignore
    } finally {
      setMarkingAll(false);
    }
  };

  const handleNotificationClick = async (n: Notification) => {
    if (!n.read) {
      fetch(`/api/admin/notifications/${n.id}`, { method: "PATCH" }).catch(() => {});
      setUnreadCount((c) => Math.max(0, c - 1));
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    }
    setOpen(false);
    if (n.link) router.push(n.link);
  };

  const acceptAttention = async () => {
    if (!attentionNotification) return;
    const notification = attentionNotification;

    // Accept the pending order this alert refers to (orderId is embedded in the link)
    const orderId = notification.link
      ? new URLSearchParams(notification.link.split("?")[1] || "").get("orderId")
      : null;
    if (orderId) {
      await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "ACCEPTED" }),
      }).catch(() => {});
    }

    await fetch(`/api/admin/notifications/${notification.id}`, { method: "PATCH" });
    setUnreadCount((count) => Math.max(0, count - 1));
    setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, read: true } : item));
    setAttentionNotification(null);
    if (notification.link) router.push(notification.link);
  };

  const rejectAttention = async () => {
    if (!attentionNotification) return;
    const notification = attentionNotification;
    if (notification.type !== "NEW_ORDER") {
      setAttentionNotification(null);
      return;
    }

    const orderId = notification.link
      ? new URLSearchParams(notification.link.split("?")[1] || "").get("orderId")
      : null;
    if (orderId) {
      await fetch(`/api/admin/orders/${orderId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "REJECTED" }),
      }).catch(() => {});
    }

    await fetch(`/api/admin/notifications/${notification.id}`, { method: "PATCH" });
    setUnreadCount((count) => Math.max(0, count - 1));
    setNotifications((items) => items.map((item) => item.id === notification.id ? { ...item, read: true } : item));
    setAttentionNotification(null);
    setOpen(false);
    router.refresh();
  };

  return (
    <>
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          onClick={openDropdown}
          className="relative w-9 h-9 rounded-lg border border-border flex items-center justify-center hover:bg-muted/40 transition-colors"
          aria-label="Notifications"
        >
          <Bell className="w-4 h-4 text-muted-foreground" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shadow">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </Popover.Trigger>

      <Popover.Content
        align="end"
        sideOffset={8}
        className="z-50 w-[calc(100vw-2rem)] max-w-80 md:w-96 rounded-xl border border-border bg-card shadow-xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div>
            <p className="text-sm font-semibold text-foreground">{t(language, "Notifications", "सूचनाहरू")}</p>
            <p className="text-xs text-muted-foreground">
              {unreadCount > 0 ? `${unreadCount} ${t(language, "unread", "नपढिएका")}` : t(language, "All caught up", "सबै पढियो")}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              disabled={markingAll}
              className="text-xs text-primary-text hover:text-primary-text font-medium flex items-center gap-1 disabled:opacity-50"
            >
              {markingAll ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <CheckCheck className="w-3 h-3" />
              )}
              {t(language, "Mark all read", "सबै पढियो चिन्ह लगाउनुहोस्")}
            </button>
          )}
        </div>

        <div className="max-h-96 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <div className="w-12 h-12 bg-muted rounded-xl flex items-center justify-center mx-auto mb-3">
                <Bell className="w-6 h-6 text-muted-foreground" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">{t(language, "No notifications yet", "अहिलेसम्म कुनै सूचना छैन")}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t(language, "You'll be notified of new orders and table activity here.", "यहाँ नयाँ अर्डर र टेबल गतिविधिको सूचना प्राप्त हुनेछ।")}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {notifications.map((n) => (
                <li key={n.id}>
                  <button
                    onClick={() => handleNotificationClick(n)}
                    className={cn(
                      "w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-muted/40 transition-colors",
                      !n.read && "bg-muted/50"
                    )}
                  >
                    <NotificationIcon type={n.type} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {n.title}
                        </p>
                        {!n.read && (
                          <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{n.message}</p>
                      <p className="text-[11px] text-muted-foreground mt-1">{timeAgo(n.createdAt, language)}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-border p-1.5">
          <Link
            href="/admin/notifications"
            onClick={() => setOpen(false)}
            className="block text-center py-2 rounded-lg text-sm font-medium text-primary-text hover:bg-muted transition-colors"
          >
            {t(language, "View all notifications", "सबै सूचनाहरू हेर्नुहोस्")}
          </Link>
        </div>
      </Popover.Content>
    </Popover.Root>
    {attentionNotification && (
      <div role="alertdialog" aria-modal="true" className="fixed inset-0 z-[100] flex items-center justify-center bg-gray-950/80 p-4 backdrop-blur-sm">
        <div className="w-full max-w-lg rounded-3xl border-4 border-orange-400 bg-card p-7 text-center shadow-2xl animate-in fade-in zoom-in-95">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary-text"><BellRing className="h-9 w-9 animate-pulse" /></div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-text">{t(language, "Immediate attention required", "तुरुन्त ध्यान आवश्यक छ")}</p>
          <h2 className="mt-2 text-2xl font-extrabold text-foreground">{attentionNotification.title}</h2>
          <p className="mt-3 text-lg text-foreground">{attentionNotification.message}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t(language, "Acknowledge this alert, then act on it now.", "यो सूचना स्वीकार गरेर अहिले नै कारबाही गर्नुहोस्।")}</p>
          <div className="mt-6 flex gap-3">
            {attentionNotification.type === "NEW_ORDER" && (
              <button
                onClick={rejectAttention}
                className="rounded-xl border-2 border-red-300 px-4 py-4 text-base font-bold text-[#DC2626] hover:bg-[#FEE2E2] w-1/3"
              >
                {t(language, "Reject", "अस्वीकार गर्नुहोस्")}
              </button>
            )}
            <button
              onClick={acceptAttention}
              className={`rounded-xl bg-primary px-4 py-4 text-base font-bold text-primary-foreground hover:bg-primary/90 ${attentionNotification.type === "NEW_ORDER" ? "w-2/3" : "w-full"}`}
            >
              {t(language, "Accept & view details", "स्वीकार गरेर विवरण हेर्नुहोस्")}
            </button>
          </div>
          <button onClick={() => setAttentionNotification(null)} aria-label="Minimize alert" className="mt-3 text-sm font-medium text-muted-foreground hover:text-foreground"><X className="mr-1 inline h-4 w-4" /> {t(language, "Minimize", "सानो बनाउनुहोस्")}</button>
        </div>
      </div>
    )}
    </>
  );
}
