import type { Metadata } from "next";
import { ShieldCheck, Star } from "lucide-react";
import ReviewPanel from "@/components/reviews/ReviewPanel";
import ShareAppCard from "@/components/reviews/ShareAppCard";
import { requireRestaurantAdmin } from "@/lib/auth-guard";
import { getRestaurantById } from "@/lib/db";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Rate us & Share" };

export default async function AdminReviewsPage() {
  const user = await requireRestaurantAdmin();
  const restaurant = user.restaurantId ? await getRestaurantById(user.restaurantId) : null;
  const language = restaurant?.language ?? "EN";

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-text">
            <ShieldCheck className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
            {t(language, "Grow with us", "हाम्रोसँग बढ्नुहोस्")}
          </p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold text-foreground font-heading">
            <Star className="h-5 w-5 text-primary-text" aria-hidden="true" />
            {t(language, "Rate us & Share", "मूल्याङ्कन र सेयर")}
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {t(
              language,
              "Your review appears alongside guest reviews on the customer QR menu, and guest reviews appear here — one shared feed.",
              "तपाईंको समीक्षा ग्राहक QR मेनुमा अतिथि समीक्षासँगै देखिन्छ, र अतिथि समीक्षा यहाँ देखिन्छ — एक साझा सूची।"
            )}
          </p>
        </div>
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[1.35fr_0.85fr]">
        <ReviewPanel variant="full" source="ADMIN" language={language} />
        <ShareAppCard variant="full" language={language} />
      </div>
    </div>
  );
}
