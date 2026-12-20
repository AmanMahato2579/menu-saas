import { NextResponse } from "next/server";
import { getReviewer } from "@/lib/reviewer-auth";
import { maskEmail, type ReviewerPublic } from "@/lib/reviews";

export const dynamic = "force-dynamic";

export async function GET() {
  const reviewer = await getReviewer();

  const publicReviewer: ReviewerPublic | null = reviewer
    ? {
        name: reviewer.name,
        email: maskEmail(reviewer.email),
        picture: reviewer.picture,
      }
    : null;

  return NextResponse.json(
    {
      reviewer: publicReviewer,
      googleReady: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
      googleReviewUrl: process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL?.trim() || null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
