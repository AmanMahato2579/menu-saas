import { NextResponse } from "next/server";
import { consumeReviewState, safeReturnTo, setReviewer } from "@/lib/reviewer-auth";

export const dynamic = "force-dynamic";

interface GoogleTokens {
  access_token?: string;
}

interface GoogleProfile {
  sub?: string;
  email?: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const origin = url.origin;

  const withStatus = (returnTo: string, status: string) => {
    const target = new URL(safeReturnTo(returnTo), origin);
    target.searchParams.set("reviewSignIn", status);
    return NextResponse.redirect(target);
  };

  const googleError = url.searchParams.get("error");
  if (googleError) {
    // Keep the user on the page they started from, even when they cancel.
    const state = url.searchParams.get("state");
    const expected = state ? await consumeReviewState(state) : null;
    return withStatus(expected?.returnTo ?? "/rate-us", googleError === "access_denied" ? "cancelled" : "error");
  }

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return withStatus("/rate-us", "error");

  const expected = await consumeReviewState(state);
  if (!expected) return withStatus("/rate-us", "error");

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return withStatus(expected.returnTo, "not-configured");

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/reviews/google/callback`,
        grant_type: "authorization_code",
      }),
      cache: "no-store",
    });
    if (!tokenRes.ok) return withStatus(expected.returnTo, "error");

    const tokens = (await tokenRes.json()) as GoogleTokens;
    if (!tokens.access_token) return withStatus(expected.returnTo, "error");

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
      cache: "no-store",
    });
    if (!profileRes.ok) return withStatus(expected.returnTo, "error");

    const profile = (await profileRes.json()) as GoogleProfile;
    if (!profile.sub || !profile.email || !profile.email_verified) {
      return withStatus(expected.returnTo, "unverified");
    }

    await setReviewer({
      sub: profile.sub,
      email: profile.email.toLowerCase(),
      name: profile.name?.trim() || profile.email.split("@")[0],
      picture: profile.picture ?? null,
      emailVerified: true,
    });

    return withStatus(expected.returnTo, "success");
  } catch {
    return withStatus(expected.returnTo, "error");
  }
}
