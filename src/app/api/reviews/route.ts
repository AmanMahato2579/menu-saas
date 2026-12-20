import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { apiError, handleRouteError, readJson } from "@/lib/api";
import { isSameOrigin } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { logger, newRequestId } from "@/lib/logger";
import { getReviewer } from "@/lib/reviewer-auth";
import { maskEmail, type ReviewView, type ReviewsResponse } from "@/lib/reviews";

export const dynamic = "force-dynamic";

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).optional().default(""),
  source: z.enum(["CUSTOMER", "ADMIN"]).optional().default("CUSTOMER"),
});

function toView(
  review: {
    id: string;
    authorName: string;
    authorEmail: string;
    authorImage: string | null;
    rating: number;
    comment: string | null;
    source: "CUSTOMER" | "ADMIN";
    createdAt: Date;
    updatedAt: Date;
  },
  viewerEmail?: string
): ReviewView {
  return {
    id: review.id,
    authorName: review.authorName,
    authorImage: review.authorImage,
    rating: review.rating,
    comment: review.comment,
    source: review.source,
    createdAt: review.createdAt.toISOString(),
    updatedAt: review.updatedAt.toISOString(),
    isMine: viewerEmail ? review.authorEmail === viewerEmail : false,
  };
}

export async function GET() {
  try {
    const [reviews, aggregate, viewer] = await Promise.all([
      prisma.review.findMany({ orderBy: [{ createdAt: "desc" }], take: 50 }),
      prisma.review.aggregate({ _avg: { rating: true }, _count: { id: true } }),
      getReviewer(),
    ]);

    const viewerEmail = viewer?.email.toLowerCase();
    const payload: ReviewsResponse = {
      reviews: reviews.map((review) => toView(review, viewerEmail)),
      average: aggregate._avg.rating ? Number(aggregate._avg.rating.toFixed(1)) : 0,
      count: aggregate._count.id,
    };

    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleRouteError(error, { route: "GET /api/reviews" });
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();

  try {
    if (!isSameOrigin(req)) {
      return apiError("Cross-site request blocked", 403, { requestId });
    }
    if (!rateLimit(`reviews:${clientIp(req)}`, 12, 60_000)) {
      return apiError("Too many attempts. Try again in a minute.", 429, { requestId });
    }

    const reviewer = await getReviewer();
    if (!reviewer) {
      return apiError("Sign in with your Google account before rating.", 401, { requestId });
    }
    if (!rateLimit(`reviews:${reviewer.email}`, 5, 5 * 60_000)) {
      return apiError("Please wait a few minutes before updating your review.", 429, { requestId });
    }

    const parsed = await readJson(req, reviewSchema);
    if (!parsed.ok) return parsed.response;

    const { rating, comment, source } = parsed.data;
    const authorEmail = reviewer.email.toLowerCase();
    const authorName = reviewer.name.trim() || authorEmail.split("@")[0];
    const note = comment.trim() || null;

    const review = await prisma.review.upsert({
      where: { authorEmail },
      create: {
        authorEmail,
        authorName,
        authorImage: reviewer.picture,
        rating,
        comment: note,
        source,
      },
      update: {
        authorName,
        authorImage: reviewer.picture,
        rating,
        comment: note,
        source,
      },
    });

    logger.info("Product review submitted", {
      requestId,
      reviewId: review.id,
      source,
      rating,
      reviewer: maskEmail(authorEmail),
    });

    return NextResponse.json({ ok: true, review: toView(review, authorEmail) }, { status: 201 });
  } catch (error) {
    return handleRouteError(error, { route: "POST /api/reviews", requestId });
  }
}
