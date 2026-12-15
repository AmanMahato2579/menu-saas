"use client";

import * as React from "react";
import { BellPlus, X } from "lucide-react";
import { t } from "@/lib/i18n";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

async function subscribeToPush(vapidPublicKey: string) {
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const json = subscription.toJSON();
  await fetch("/api/admin/push", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
  });
}

function pushIsSupported() {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    typeof Notification !== "undefined"
  );
}

export default function PushNotificationPrompt({ language = "EN" }: { language?: string }) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const [visible, setVisible] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!vapidPublicKey || !pushIsSupported()) return;
    // Deferred to satisfy React Compiler (no sync setState inside an effect).
    const id = setTimeout(() => {
      if (Notification.permission === "default") {
        setVisible(true);
      } else if (Notification.permission === "granted") {
        // Already granted earlier (or on a previous device session) — keep the
        // subscription alive silently, no need to prompt again.
        subscribeToPush(vapidPublicKey).catch(() => {});
      }
    }, 0);
    return () => clearTimeout(id);
  }, [vapidPublicKey]);

  const handleEnable = async () => {
    if (!vapidPublicKey) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        await subscribeToPush(vapidPublicKey);
      }
    } catch {
      // ignore — user can retry from the banner
    } finally {
      setBusy(false);
      setVisible(false);
    }
  };

  if (!visible) return null;

  return (
    <div className="flex items-center gap-3 bg-muted border border-primary/20 rounded-lg px-4 py-2.5 text-sm mb-4">
      <BellPlus className="w-4 h-4 text-primary-text shrink-0" />
      <p className="text-[#B45309] flex-1">
        {t(language, "Turn on notifications to hear about new orders even when this tab isn't open.", "यो ट्याब खुला नहुँदा पनि नयाँ अर्डरको जानकारी पाउन सूचना अन गर्नुहोस्।")}
      </p>
      <button
        onClick={handleEnable}
        disabled={busy}
        className="text-primary-text font-semibold hover:text-primary-text whitespace-nowrap disabled:opacity-50"
      >
        {busy ? t(language, "Enabling…", "अन गर्दै…") : t(language, "Enable", "अन गर्नुहोस्")}
      </button>
      <button
        onClick={() => setVisible(false)}
        aria-label="Dismiss"
        className="text-primary-text hover:text-primary-text shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
