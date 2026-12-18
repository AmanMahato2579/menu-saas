"use client";

import * as React from "react";
import BookingsClient from "@/app/admin/bookings/BookingsClient";
import BookingQrPanel from "./BookingQrPanel";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { CalendarDays, QrCode } from "lucide-react";

interface ServicePlan {
  id: string;
  name: string;
  price: string;
  durationMinutes: number;
  isActive: boolean;
}

interface Service {
  id: string;
  name: string;
  type: "ROOM" | "POOL" | "TABLE_GAME" | "ADVENTURE" | "OTHER";
  price: string;
  capacity: number;
  isActive: boolean;
  isBookable: boolean;
  plans?: ServicePlan[];
}

interface Props {
  slug: string;
  language: string;
  currency: string;
  initialDate: string;
  initialBookings: React.ComponentProps<typeof BookingsClient>["initialBookings"];
  services: Service[];
  initialTab?: "requests" | "qr";
  initialServiceId?: string | null;
  initialView?: "date" | "awaiting-payment";
}

export default function BookingsHub({
  slug,
  language,
  currency,
  initialDate,
  initialBookings,
  services,
  initialTab = "requests",
  initialServiceId = null,
  initialView = "date",
}: Props) {
  const [tab, setTab] = React.useState<"requests" | "qr">(
    initialTab === "qr" ? "qr" : "requests"
  );

  const tabs = [
    {
      value: "requests" as const,
      label: t(language, "Requests", "अनुरोधहरू"),
      icon: CalendarDays,
    },
    {
      value: "qr" as const,
      label: t(language, "QR codes", "QR कोडहरू"),
      icon: QrCode,
    },
  ];

  return (
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1 rounded-xl border border-border bg-card p-1">
        {tabs.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              "flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors",
              tab === value
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted/40"
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === "requests" ? (
        <BookingsClient
          key={`${initialView}:${initialDate}`}
          initialDate={initialDate}
          initialBookings={initialBookings}
          language={language}
          currency={currency}
          initialView={initialView}
        />
      ) : (
        <BookingQrPanel
          slug={slug}
          services={services}
          language={language}
          currency={currency}
          initialServiceId={initialServiceId}
        />
      )}
    </div>
  );
}
