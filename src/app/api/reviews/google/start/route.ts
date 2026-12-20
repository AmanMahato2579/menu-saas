import { NextResponse } from "next/server";
import { newReviewState, safeReturnTo, setReviewState } from "@/lib/reviewer-auth";

export const dynamic = "force-dynamic";

function redirectWithError(returnTo: string, code: string, origin: string) {
  const url = new URL(returnTo, origin);
  url.searchParams.set("reviewSignIn", code);
  return NextResponse.redirect(url);
}

export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  const returnTo = safeReturnTo(new URL(req.url).searchParams.get("returnTo"));
  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
    return redirectWithError(returnTo, "not-configured", origin);
  }

  try {
    const state = newReviewState();
    await setReviewState(state, returnTo);

    const redirectUri = `${origin}/api/reviews/google/callback`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "online",
      prompt: "select_account",
    });

    return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  } catch {
    return redirectWithError(returnTo, "error", origin);
  }
}
