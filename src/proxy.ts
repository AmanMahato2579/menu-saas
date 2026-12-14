import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";
import { NextResponse } from "next/server";
import { isSafeMethod, isSameOrigin } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const { auth } = NextAuth(authConfig);

const PROTECTED_API_PREFIXES = ["/api/admin", "/api/super-admin"];
const LOGIN_CALLBACK = "/api/auth/callback/credentials";

export default auth((req) => {
  const { nextUrl } = req;
  const pathname = nextUrl.pathname;
  const isLoggedIn = !!req.auth;

  const isProtectedApi = PROTECTED_API_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  const isAdminRoute = pathname.startsWith("/admin");
  const isSuperAdminRoute = pathname.startsWith("/super-admin");
  const isBookingAdminRoute = pathname.startsWith("/bookings-admin");
  const isLoginPage = pathname === "/login";

  // ── API defence-in-depth ────────────────────────────────────────────────
  if (isProtectedApi) {
    if (!isLoggedIn) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Block cross-site writes. The session cookie is SameSite=Lax, so this is a
    // second layer that also covers older browsers and misconfigured clients.
    if (!isSafeMethod(req.method) && !isSameOrigin(req)) {
      return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
    }
  }

  // Throttle credential submissions per source IP (per-email lockout lives in
  // the authorize callback). Runs only on the login callback, not on /session.
  if (pathname === LOGIN_CALLBACK && req.method === "POST") {
    if (!rateLimit(`login-ip:${clientIp(req)}`, 30, 60_000)) {
      return NextResponse.json(
        { error: "Too many login attempts. Try again in a minute." },
        { status: 429 }
      );
    }
  }

  if (isLoginPage && isLoggedIn) {
    if (nextUrl.searchParams.get("signout") === "1") {
      const res = NextResponse.next();
      res.cookies.delete("authjs.session-token");
      res.cookies.delete("__Secure-authjs.session-token");
      return res;
    }
    const role = (req.auth?.user as { role?: string })?.role;
    if (role === "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/super-admin", nextUrl));
    }
    return NextResponse.redirect(new URL("/admin", nextUrl));
  }

  if ((isAdminRoute || isSuperAdminRoute || isBookingAdminRoute) && !isLoggedIn) {
    return NextResponse.redirect(new URL("/login", nextUrl));
  }

  if (isSuperAdminRoute && isLoggedIn) {
    const role = (req.auth?.user as { role?: string })?.role;
    if (role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/admin", nextUrl));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icons|manifest).*)",
    "/api/admin/:path*",
    "/api/super-admin/:path*",
    "/api/auth/callback/:path*",
  ],
};
