"use client";

import * as React from "react";
import { QRCodeCanvas } from "qrcode.react";
import { useToast } from "@/components/ui/toast";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import {
  BadgeCheck,
  BedDouble,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Loader2,
  Mountain,
  Package,
  Printer,
  QrCode,
  Waves,
} from "lucide-react";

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
  services: Service[];
  language?: string;
  currency?: string;
  initialServiceId?: string | null;
}

function serviceIcon(type: string) {
  switch (type) {
    case "ROOM":
      return BedDouble;
    case "POOL":
      return Waves;
    case "TABLE_GAME":
      return Gamepad2;
    case "ADVENTURE":
      return Mountain;
    default:
      return Package;
  }
}

export default function BookingQrPanel({
  slug,
  services,
  language = "EN",
  currency = "Rs.",
  initialServiceId = null,
}: Props) {
  const { toast } = useToast();
  // Read the browser origin without a setState-in-effect (the server snapshot is
  // empty so the QR links only render once the client knows its origin).
  const origin = React.useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );

  const activeServices = services.filter((service) => service.isActive);
  const mainUrl = origin ? `${origin}/r/${slug}/book` : "";
  const serviceUrl = (serviceId: string) =>
    origin ? `${origin}/r/${slug}/book?service=${serviceId}` : "";

  const copy = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: t(language, "Link copied", "लिंक कपी भयो"), variant: "success" });
    } catch {
      toast({ title: t(language, "Could not copy link", "लिंक कपी गर्न सकिएन"), variant: "destructive" });
    }
  };

  const download = (id: string, filename: string) => {
    const canvas = document.getElementById(id) as HTMLCanvasElement | null;
    if (!canvas) return;
    const link = document.createElement("a");
    link.href = canvas.toDataURL("image/png");
    link.download = `${slug}-${filename}.png`;
    link.click();
  };

  const printSheet = () => {
    window.print();
  };

  if (!origin) {
    return (
      <div className="flex items-center justify-center py-16 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <QrCode className="w-5 h-5 text-primary-text" />
            {t(language, "Booking QR codes", "बुकिङ QR कोडहरू")}
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            {t(
              language,
              "Print a QR for reception, your gate or each service area. Guests scan it to open the booking page with that service ready.",
              "रिसेप्सन, गेट वा प्रत्येक सेवा क्षेत्रका लागि QR प्रिन्ट गर्नुहोस्। ग्राहकले स्क्यान गरेपछि त्यो सेवा तयार भएको बुकिङ पृष्ठ खुल्छ।"
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={printSheet}
          className="no-print flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-muted/40"
        >
          <Printer className="w-4 h-4" />
          {t(language, "Print sheet", "प्रिन्ट गर्नुहोस्")}
        </button>
      </div>

      {/* Main booking QR */}
      <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/5 to-white p-5">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div className="bg-card rounded-2xl p-3 shadow-sm border border-primary/10 shrink-0">
            <QRCodeCanvas
              id="qr-main"
              value={mainUrl}
              size={148}
              level="M"
              includeMargin
            />
          </div>
          <div className="flex-1 min-w-0 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
              <h3 className="font-bold text-foreground">{t(language, "All services", "सबै सेवाहरू")}</h3>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary text-primary-foreground font-semibold">
                {t(language, "Main QR", "मुख्य QR")}
              </span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              {t(
                language,
                "One QR for the whole booking catalogue. Best for reception desks and entrance gates.",
                "सम्पूर्ण बुकिङ सूचीका लागि एउटै QR। रिसेप्सन र प्रवेशद्वारका लागि उत्तम।"
              )}
            </p>
            <p className="mt-2 text-xs text-muted-foreground break-all">{mainUrl}</p>
            <div className="no-print mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={() => copy(mainUrl)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-medium text-foreground hover:bg-muted/40"
              >
                <Copy className="w-3.5 h-3.5" /> {t(language, "Copy link", "लिंक कपी")}
              </button>
              <button
                type="button"
                onClick={() => download("qr-main", "all-services")}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-card border border-border text-xs font-medium text-foreground hover:bg-muted/40"
              >
                <Download className="w-3.5 h-3.5" /> {t(language, "Download PNG", "PNG डाउनलोड")}
              </button>
              <a
                href={mainUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90"
              >
                <ExternalLink className="w-3.5 h-3.5" /> {t(language, "Preview", "पूर्वावलोकन")}
              </a>
            </div>
          </div>
        </div>
      </div>

      {activeServices.length === 0 ? (
        <div className="bg-card rounded-2xl border border-border p-10 text-center text-sm text-muted-foreground">
          {t(language, "No active services to generate QR codes for yet.", "QR बनाउनका लागि अहिले कुनै सक्रिय सेवा छैन।")}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {activeServices.map((service) => {
            const Icon = serviceIcon(service.type);
            const url = serviceUrl(service.id);
            const plans = (service.plans ?? []).filter((plan) => plan.isActive);
            const fromPrice = plans.length
              ? Math.min(...plans.map((plan) => Number(plan.price)))
              : Number(service.price);
            const highlighted = initialServiceId === service.id;
            return (
              <div
                key={service.id}
                id={`qr-card-${service.id}`}
                className={cn(
                  "bg-card rounded-2xl border p-4 flex gap-4",
                  highlighted ? "border-orange-400 ring-2 ring-orange-100" : "border-border"
                )}
              >
                <div className="shrink-0">
                  <div className="bg-card rounded-xl border border-border p-2">
                    <QRCodeCanvas
                      id={`qr-service-${service.id}`}
                      value={url}
                      size={104}
                      level="M"
                      includeMargin
                    />
                  </div>
                </div>
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-start gap-2">
                    <div className="w-8 h-8 rounded-lg bg-muted text-primary-text flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{service.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {currency} {fromPrice.toFixed(2)}
                        {" · "}
                        {service.capacity} {t(language, "guests", "जना")}
                      </p>
                    </div>
                  </div>
                  <p className="mt-1.5 text-[10px] text-muted-foreground break-all line-clamp-2">{url}</p>
                  <div className="no-print mt-auto pt-2 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => copy(url)}
                      className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:bg-muted/40"
                    >
                      <Copy className="w-3 h-3" /> {t(language, "Copy", "कपी")}
                    </button>
                    <button
                      type="button"
                      onClick={() => download(`qr-service-${service.id}`, service.name)}
                      className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:bg-muted/40"
                    >
                      <Download className="w-3 h-3" /> {t(language, "PNG", "PNG")}
                    </button>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 px-2 py-1 rounded-md border border-border text-[11px] font-medium text-muted-foreground hover:bg-muted/40"
                    >
                      <ExternalLink className="w-3 h-3" /> {t(language, "Open", "खोल्नुहोस्")}
                    </a>
                  </div>
                  {plans.length > 0 && (
                    <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1">
                      <BadgeCheck className="w-3 h-3" />
                      {plans.length} {t(language, "pricing plans", "मूल्य योजना")}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
