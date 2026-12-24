import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, Sparkles } from "lucide-react";
import { BrandMark } from "@/components/admin/BrandMark";
import ReviewPanel from "@/components/reviews/ReviewPanel";
import ShareAppCard from "@/components/reviews/ShareAppCard";
import { BRAND } from "@/lib/brand-config";

export const metadata: Metadata = {
  title: `Rate us & Share | ${BRAND.name}`,
  description: "Rate Qveyra with your Google account and share it with other businesses.",
};

export default function RateUsPage() {
  return (
    <div className="min-h-screen app-canvas">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5">
          <Link href="/" className="inline-flex items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Back to home</span>
          </Link>
          <BrandMark showWordmark wordmarkClassName="text-foreground" iconClassName="h-8 w-8" />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <section className="mb-8 text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-[11px] font-semibold text-primary-text">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {BRAND.tagline}
          </span>
          <h1 className="mt-4 font-heading text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Rate us &amp; share {BRAND.name}
          </h1>
          <p className="mx-auto mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Ratings from guests and business owners live in one place. Sign in with Google, leave a note,
            and help other teams discover a simpler way to run their service business.
          </p>
        </section>

        <div className="grid items-start gap-5 lg:grid-cols-[1.35fr_0.85fr]">
          <ReviewPanel variant="full" source="CUSTOMER" />
          <ShareAppCard variant="full" />
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          © {new Date().getFullYear()} {BRAND.name}
        </p>
      </main>
    </div>
  );
}
