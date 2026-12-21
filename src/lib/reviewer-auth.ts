import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Separate, lightweight identity for product reviews.
 *
 * Admin logins stay on the existing credentials-only NextAuth session. Guests
 * and admins who rate the app verify their Google account through this signed,
 * HttpOnly cookie instead, so review sign-in never grants workspace access.
 */

export const REVIEWER_COOKIE = "qveyra_reviewer";
export const REVIEW_STATE_COOKIE = "qveyra_review_state";

const REVIEWER_MAX_AGE = 7 * 24 * 60 * 60; // 7 days
const STATE_MAX_AGE = 10 * 60; // 10 minutes

export interface Reviewer {
  sub: string;
  email: string;
  name: string;
  picture: string | null;
  emailVerified: boolean;
}

interface ReviewerToken extends Reviewer {
  exp: number;
  iat: number;
}

function getSecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for review sign-in");
  return secret;
}

function base64Url(value: string): string {
  return Buffer.from(value).toString("base64url");
}

function signToken(payload: ReviewerToken): string {
  const unsigned = `${base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64Url(JSON.stringify(payload))}`;
  const signature = createHmac("sha256", getSecret()).update(unsigned).digest("base64url");
  return `${unsigned}.${signature}`;
}

function verifyToken(token: string | undefined): ReviewerToken | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expected = createHmac("sha256", getSecret()).update(`${header}.${payload}`).digest();
  const received = Buffer.from(signature, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as ReviewerToken;
    if (!parsed.email || !parsed.sub || typeof parsed.exp !== "number" || parsed.exp < Date.now() / 1000) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

export function newReviewState(): string {
  return randomBytes(24).toString("base64url");
}

export async function setReviewState(state: string, returnTo: string): Promise<void> {
  const store = await cookies();
  store.set(REVIEW_STATE_COOKIE, encodeURIComponent(JSON.stringify({ state, returnTo })), cookieOptions(STATE_MAX_AGE));
}

export async function consumeReviewState(state: string): Promise<{ returnTo: string } | null> {
  const store = await cookies();
  const raw = store.get(REVIEW_STATE_COOKIE)?.value;
  store.delete(REVIEW_STATE_COOKIE);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(decodeURIComponent(raw)) as { state?: string; returnTo?: string };
    if (!parsed.state || parsed.state !== state) return null;
    return { returnTo: parsed.returnTo ?? "/rate-us" };
  } catch {
    return null;
  }
}

export async function setReviewer(reviewer: Reviewer): Promise<void> {
  const now = Math.floor(Date.now() / 1000);
  const token = signToken({ ...reviewer, iat: now, exp: now + REVIEWER_MAX_AGE });
  const store = await cookies();
  store.set(REVIEWER_COOKIE, token, cookieOptions(REVIEWER_MAX_AGE));
}

export async function clearReviewer(): Promise<void> {
  const store = await cookies();
  store.delete(REVIEWER_COOKIE);
}

export async function getReviewer(): Promise<Reviewer | null> {
  const store = await cookies();
  const parsed = verifyToken(store.get(REVIEWER_COOKIE)?.value);
  if (!parsed || !parsed.emailVerified) return null;
  return {
    sub: parsed.sub,
    email: parsed.email,
    name: parsed.name,
    picture: parsed.picture ?? null,
    emailVerified: true,
  };
}

/** Only allow local relative paths in the OAuth return URL (no open redirects). */
export function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/rate-us";
  }
  return value;
}
