"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/lib/brand-config";
import { t } from "@/lib/i18n";
import { Check, Copy, MessageCircle, Share2, Smartphone } from "lucide-react";

interface Props {
  variant?: "full" | "compact";
  language?: string;
}

export default function ShareAppCard({ variant = "full", language = "EN" }: Props) {
  const compact = variant === "compact";
  const [url, setUrl] = useState(() => (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, ""));
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!url) queueMicrotask(() => setUrl(window.location.origin));
  }, [url]);

  const text = t(
    language,
    `${BRAND.name} makes ordering and bookings simple — no app download needed.`,
    `${BRAND.name} ले अर्डर र बुकिङ सजिलो बनाउँछ — कुनै एप डाउनलोड गर्नु पर्दैन।`
  );
  const shareTitle = t(language, `Try ${BRAND.name}`, `${BRAND.name} प्रयास गर्नुहोस्`);
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(`${shareTitle} — ${text} ${url}`)}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setNotice(t(language, "Link copied!", "लिङ्क कपी भयो!"));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice(t(language, "Could not copy. Please copy the link manually.", "कपी गर्न सकिएन। कृपया लिङ्क म्यानुअल्ली कपी गर्नुहोस्।"));
    }
  };

  const nativeShare = async () => {
    if (!navigator.share) {
      await copyLink();
      return;
    }
    try {
      await navigator.share({ title: shareTitle, text, url });
    } catch {
      // User dismissed the share sheet; no action needed.
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="h-1 brand-gradient" aria-hidden="true" />
      <CardHeader className={compact ? "pb-3" : "pb-4"}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-text">
            <Share2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle className={`text-foreground ${compact ? "text-base" : "text-lg"}`}>
              {t(language, "Share the app", "एप सेयर गर्नुहोस्")}
            </CardTitle>
            <CardDescription className="mt-1">
              {t(
                language,
                "Know someone who runs a restaurant, cafe, salon or resort? Send them a link.",
                "रेस्टुरेन्ट, क्याफे, सैलुन वा रिसोर्ट चलाउने कोही चिन्नुहुन्छ? उनीहरूलाई लिङ्क पठाउनुहोस्।"
              )}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className={`${compact ? "pt-0" : ""} space-y-3`}>
        <div className="flex items-center gap-2 rounded-xl border border-border bg-background/60 p-2.5">
          <Smartphone className="h-4 w-4 shrink-0 text-primary-text" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground/80">{url}</span>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted/50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? t(language, "Copied", "कपी भयो") : t(language, "Copy", "कपी")}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={() => void nativeShare()} className="bg-primary text-primary-foreground hover:bg-primary/90">
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            {t(language, "Share", "सेयर गर्नुहोस्")}
          </Button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground hover:bg-muted/50"
          >
            <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
            WhatsApp
          </a>
        </div>

        {notice && <p role="status" className="text-[11px] text-success">{notice}</p>}

        {!compact && (
          <p className="rounded-xl bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            {t(
              language,
              `${BRAND.name} is a web app. Customers scan a QR code and use it straight from their phone browser — nothing to install.`,
              `${BRAND.name} एक वेब एप हो। ग्राहकहरूले QR कोड स्क्यान गरेर फोन ब्राउजरबाटै प्रयोग गर्छन् — केही इन्स्टल गर्नु पर्दैन।`
            )}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
