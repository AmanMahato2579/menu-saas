"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n";
import type { ReviewSource, ReviewView, ReviewsResponse } from "@/lib/reviews";
import {
  ExternalLink,
  Loader2,
  LogOut,
  MessageSquareQuote,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";

interface MeResponse {
  reviewer: { name: string; email: string; picture: string | null } | null;
  googleReady: boolean;
  googleReviewUrl: string | null;
}

interface Props {
  variant?: "full" | "compact";
  source?: ReviewSource;
  language?: string;
}

function StarRow({ value, onChange, size = "md" }: { value: number; onChange?: (value: number) => void; size?: "sm" | "md" }) {
  const icon = size === "sm" ? "h-3.5 w-3.5" : "h-6 w-6";
  return (
    <div className="flex items-center gap-1" role={onChange ? "radiogroup" : "img"} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = star <= value;
        if (!onChange) {
          return <Star key={star} className={`${icon} ${filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} aria-hidden="true" />;
        }
        return (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            aria-label={`${star} ${star === 1 ? "star" : "stars"}`}
            aria-checked={value === star}
            role="radio"
            className="rounded-md p-0.5 transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={`${icon} ${filled ? "fill-amber-400 text-amber-400" : "text-muted-foreground/40"}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

function ReviewItem({ review, language, compact }: { review: ReviewView; language: string; compact?: boolean }) {
  const initials = review.authorName.trim().charAt(0).toUpperCase() || "G";
  const date = new Intl.DateTimeFormat(language === "NEP" ? "ne-NP" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(review.createdAt));

  return (
    <article
      className={`rounded-2xl border border-border bg-background/60 ${compact ? "p-3" : "p-4"} ${
        review.isMine ? "ring-1 ring-primary/30" : ""
      }`}
    >
      <div className="flex items-start gap-3">
        {review.authorImage ? (
          // Google profile images are public HTTPS URLs; do not send referrers.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={review.authorImage}
            alt=""
            referrerPolicy="no-referrer"
            className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-border"
          />
        ) : (
          <div className="h-9 w-9 shrink-0 rounded-full bg-primary/10 text-primary-text flex items-center justify-center text-sm font-bold ring-1 ring-primary/15">
            {initials}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-sm font-semibold text-foreground truncate">{review.authorName}</p>
            <span
              className={`step-pill ${
                review.source === "ADMIN" ? "text-primary-text" : ""
              }`}
            >
              {review.source === "ADMIN"
                ? t(language, "Our team", "हाम्रो टोली")
                : t(language, "Guest", "पाहुना")}
            </span>
            {review.isMine && (
              <span className="step-pill" data-state="done">
                {t(language, "You", "तपाईं")}
              </span>
            )}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <StarRow value={review.rating} size="sm" />
            <span className="text-[11px] text-muted-foreground">{date}</span>
          </div>
          {review.comment ? (
            <p className="mt-2 text-sm leading-relaxed text-foreground/85 whitespace-pre-wrap break-words">{review.comment}</p>
          ) : (
            <p className="mt-2 text-xs italic text-muted-foreground">
              {t(language, "Left a rating without a note.", "टिप्पणी बिना मूल्याङ्कन गरिएको।")}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export default function ReviewPanel({ variant = "full", source = "CUSTOMER", language = "EN" }: Props) {
  const compact = variant === "compact";
  const [data, setData] = useState<ReviewsResponse | null>(null);
  const [me, setMe] = useState<MeResponse | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const hydratedFor = useRef<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [reviewsRes, meRes] = await Promise.all([
        fetch("/api/reviews", { cache: "no-store" }),
        fetch("/api/reviews/me", { cache: "no-store" }),
      ]);
      if (reviewsRes.ok) setData((await reviewsRes.json()) as ReviewsResponse);
      if (meRes.ok) setMe((await meRes.json()) as MeResponse);
    } catch {
      // Polling is best-effort; the next tick will try again.
    }
  }, []);

  useEffect(() => {
    // Defer the first fetch so the effect body stays free of synchronous state
    // updates (React Compiler's rule), while polling still happens on a timer.
    void Promise.resolve().then(load);
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const status = params.get("reviewSignIn");
    if (!status) return;

    const messages: Record<string, { kind: "success" | "error"; text: string }> = {
      success: { kind: "success", text: t(language, "Google account verified. You can leave your review now.", "Google खाता प्रमाणित भयो। अब समीक्षा लेख्न सक्नुहुन्छ।") },
      cancelled: { kind: "error", text: t(language, "Google sign-in was cancelled.", "Google साइन-इन रद्द गरियो।") },
      "not-configured": { kind: "error", text: t(language, "Google sign-in is not set up on this server yet.", "यो सर्भरमा Google साइन-इन अहिले सेट गरिएको छैन।") },
      unverified: { kind: "error", text: t(language, "Please use a Google account with a verified email.", "कृपया प्रमाणित इमेल भएको Google खाता प्रयोग गर्नुहोस्।") },
      error: { kind: "error", text: t(language, "Google sign-in failed. Please try again.", "Google साइन-इन असफल भयो। फेरि प्रयास गर्नुहोस्।") },
    };
    const nextNotice = messages[status] ?? messages.error;
    queueMicrotask(() => setNotice(nextNotice));

    const clean = new URL(window.location.href);
    clean.searchParams.delete("reviewSignIn");
    window.history.replaceState({}, "", clean);
  }, [language]);

  useEffect(() => {
    const email = me?.reviewer?.email;
    if (!email || hydratedFor.current === email) return;
    hydratedFor.current = email;
    const mine = data?.reviews.find((review) => review.isMine);
    if (mine) {
      queueMicrotask(() => {
        setRating(mine.rating);
        setComment(mine.comment ?? "");
      });
    }
  }, [me?.reviewer?.email, data?.reviews]);

  const startSignIn = () => {
    if (me && !me.googleReady) {
      setNotice({ kind: "error", text: t(language, "Google sign-in is being set up. Please try again later.", "Google साइन-इन सेट गर्दै गरिएको छ। केही समयपछि प्रयास गर्नुहोस्।") });
      return;
    }
    // A full document navigation is required: the route handler redirects to
    // Google's OAuth screen, which the App Router client cannot follow itself.
    window.open(`${window.location.origin}/api/reviews/google/start?returnTo=${encodeURIComponent(window.location.pathname)}`, "_self");
  };

  const signOut = async () => {
    try {
      await fetch("/api/reviews/google/signout", { method: "POST" });
      hydratedFor.current = null;
      setMe((prev) => (prev ? { ...prev, reviewer: null } : prev));
      setNotice({ kind: "success", text: t(language, "Review account disconnected.", "समीक्षा खाता विच्छेद गरियो।") });
    } catch {
      setNotice({ kind: "error", text: t(language, "Could not disconnect. Please try again.", "विच्छेद गर्न सकिएन। फेरि प्रयास गर्नुहोस्।") });
    }
  };

  const submit = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment, source }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ kind: "error", text: body.error ?? t(language, "Could not save your review.", "तपाईंको समीक्षा सेभ गर्न सकिएन।") });
        return;
      }
      setNotice({ kind: "success", text: t(language, "Thank you! Your review is now visible in both the customer and admin views.", "धन्यवाद! तपाईंको समीक्षा ग्राहक र एडमिन दुवै ठाउँमा देखिनेछ।") });
      await load();
    } catch {
      setNotice({ kind: "error", text: t(language, "Network error. Please try again.", "नेटवर्क त्रुटि। फेरि प्रयास गर्नुहोस्।") });
    } finally {
      setBusy(false);
    }
  };

  const reviewer = me?.reviewer ?? null;
  const average = data?.average ?? 0;
  const count = data?.count ?? 0;
  const shownReviews = compact ? (data?.reviews ?? []).slice(0, 2) : (data?.reviews ?? []);

  return (
    <Card className="overflow-hidden">
      <div className="h-1 brand-gradient" aria-hidden="true" />
      <CardHeader className={compact ? "pb-3" : "pb-4"}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-text">
              <Star className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <CardTitle className={`text-foreground ${compact ? "text-base" : "text-lg"}`}>
                {t(language, "Rate us", "हामीलाई मूल्याङ्कन गर्नुहोस्")}
              </CardTitle>
              <CardDescription className="mt-1">
                {t(
                  language,
                  "A quick rating from your Google account helps us keep improving.",
                  "तपाईंको Google खाताबाट दिएको मूल्याङ्कनले हामीलाई सुधार गर्न मद्दत गर्छ।"
                )}
              </CardDescription>
            </div>
          </div>
          {count > 0 ? (
            <div className="shrink-0 rounded-xl border border-border bg-background/60 px-3 py-2 text-right">
              <p className="text-lg font-bold leading-none text-foreground font-heading">{average.toFixed(1)}</p>
              <StarRow value={Math.round(average)} size="sm" />
              <p className="mt-1 text-[10px] text-muted-foreground">{count} {t(language, "reviews", "समीक्षा")}</p>
            </div>
          ) : (
            <span className="step-pill shrink-0">{t(language, "Be the first", "पहिलो हुनुहोस्")}</span>
          )}
        </div>
      </CardHeader>

      <CardContent className={`${compact ? "pt-0" : ""} space-y-5`}>
        {notice && (
          <div
            role="status"
            className={`rounded-xl border px-3 py-2 text-xs ${
              notice.kind === "success"
                ? "border-success/30 bg-success/10 text-success"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {notice.text}
          </div>
        )}

        {reviewer ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2">
            {reviewer.picture ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={reviewer.picture} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full object-cover ring-1 ring-border" />
            ) : (
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                {reviewer.name.charAt(0).toUpperCase()}
              </span>
            )}
            <span className="min-w-0 text-xs">
              <span className="font-semibold text-foreground">{reviewer.name}</span>
              <span className="ml-1.5 text-muted-foreground">{reviewer.email}</span>
            </span>
            <span className="step-pill" data-state="done">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              {t(language, "Google verified", "Google प्रमाणित")}
            </span>
            <button
              type="button"
              onClick={() => void signOut()}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              <LogOut className="h-3 w-3" aria-hidden="true" />
              {t(language, "Use another account", "अर्को खाता प्रयोग गर्नुहोस्")}
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background/60 p-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card text-sm font-bold text-foreground shadow-sm ring-1 ring-border" aria-hidden="true">
              G
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                {t(language, "Sign in with Google to rate", "मूल्याङ्कन गर्न Google ले साइन इन गर्नुहोस्")}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t(language, "We only use your verified name and email — never post on your behalf.", "हामी तपाईंको प्रमाणित नाम र इमेल मात्र प्रयोग गर्छौं — तपाईंको तर्फबाट कहिल्यै पोस्ट गर्दैनौं।")}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={startSignIn} className="shrink-0">
              {t(language, "Continue with Google", "Google सँग जारी राख्नुहोस्")}
            </Button>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-foreground">
              {t(language, "Your rating", "तपाईंको मूल्याङ्कन")}
            </p>
            <StarRow value={rating} onChange={setRating} />
          </div>
          <div>
            <label htmlFor={`review-comment-${source}`} className="mb-1.5 block text-xs font-semibold text-foreground">
              {t(language, "What did you like? (optional)", "के मन पर्यो? (ऐच्छिक)")}
            </label>
            <Textarea
              id={`review-comment-${source}`}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              maxLength={500}
              rows={compact ? 2 : 3}
              placeholder={t(language, "Tell us in a sentence or two…", "एक दुई वाक्यमा बताउनुहोस्…")}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => void submit()} disabled={!reviewer || busy || rating < 1} className="bg-primary text-primary-foreground hover:bg-primary/90">
              {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Star className="h-3.5 w-3.5" aria-hidden="true" />}
              {reviewer
                ? t(language, "Submit review", "समीक्षा पेश गर्नुहोस्")
                : t(language, "Sign in to submit", "पेश गर्न साइन इन गर्नुहोस्")}
            </Button>
            {me?.googleReviewUrl && (
              <a
                href={me.googleReviewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-muted-foreground hover:bg-muted/50"
              >
                {t(language, "Review on Google", "Google मा समीक्षा गर्नुहोस्")}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>

        {!compact && (
          <div className="border-t border-border pt-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <MessageSquareQuote className="h-4 w-4 text-primary-text" aria-hidden="true" />
                {t(language, "What people are saying", "मानिसहरू के भन्छन्")}
              </p>
              <span className="text-[11px] text-muted-foreground">{count} {t(language, "total", "कुल")}</span>
            </div>
            {shownReviews.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border p-6 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-primary-text" aria-hidden="true" />
                <p className="mt-2 text-sm font-medium text-foreground">
                  {t(language, "No reviews yet", "अहिलेसम्म कुनै समीक्षा छैन")}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {t(language, "Your rating will be the first one here.", "तपाईंको मूल्याङ्कन यहाँ पहिलो हुनेछ।")}
                </p>
              </div>
            ) : (
              <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {shownReviews.map((review) => (
                  <ReviewItem key={review.id} review={review} language={language} />
                ))}
              </div>
            )}
          </div>
        )}

        {compact && data && data.reviews.length > 0 && (
          <div className="border-t border-border pt-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              {t(language, "Latest review", "नवीनतम समीक्षा")}
            </p>
            <ReviewItem review={shownReviews[0]} language={language} compact />
            {data.reviews.length > 1 && (
              <p className="mt-2 text-[11px] text-muted-foreground">
                +{data.reviews.length - 1} {t(language, "more reviews on the Rate us page", "अन्य समीक्षाहरू मूल्याङ्कन पृष्ठमा")}
              </p>
            )}
          </div>
        )}

        {compact && (
          <a
            href="/rate-us"
            className="flex items-center justify-between rounded-xl bg-muted px-3 py-2 text-xs font-medium text-foreground hover:bg-muted/70"
          >
            {t(language, "Open the full Rate us & Share page", "मूल्याङ्कन र सेयर पृष्ठ खोल्नुहोस्")}
            <span aria-hidden="true">→</span>
          </a>
        )}

      </CardContent>
    </Card>
  );
}
