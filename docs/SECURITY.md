# Security

## Controls implemented
- **Authentication**: NextAuth credentials auth with bcrypt password hashes; JWT sessions.
- **Authorization**: server-side guards (`requireRestaurantAdmin`, `requireSuperAdmin`) and role checks in protected routes. Proxy/middleware also blocks unauthenticated admin/super-admin routes and protected API prefixes.
- **Feature authorization**: `src/lib/admin-access.ts` derives capabilities from the existing plan/effective-access model; `admin-page-guard.ts` blocks direct URLs for disabled modules; `admin-api-guard.ts` enforces the same entitlements on API route families before tenant data is read. Owners cannot self-enable features; settings only permits the bookings toggle when the plan grants bookings.
- **Tenant isolation / IDOR protection**: admin data is scoped by session `restaurantId`. Customer order/session/assist endpoints require the table QR token and verify session-table-restaurant ownership before access. Booking session linkage is validated against the table/restaurant.
- **Input validation**: Zod schemas on hardened API routes (`readJson`), query params validated for booking availability, upload/content-type/size checks.
- **CSRF / cross-site writes**: proxy blocks cross-site unsafe requests to protected APIs using same-origin checks; auth uses SameSite cookies.
- **Rate limiting**: in-memory IP-based throttling for login callback, order placement, session start, booking create/lookup/availability, assist, and customer session order reads. `TRUST_PROXY` controls forwarded-header trust.
- **Security headers**: CSP, HSTS (production), X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy configured in `next.config.ts`.
- **Secret handling**: secrets are env vars only (`.env*` ignored). No secrets are returned by APIs. Error boundaries/logs avoid leaking raw internal errors to clients.
- **Error handling / observability**: centralized API error handler returns safe messages + request IDs; `instrumentation.ts` logs unhandled request errors; structured logger with level control.
- **Dependency updates**: patched Next.js advisory by upgrading `next`/`eslint-config-next` to 16.4.6; removed unused packages.

## Operational notes / limits
- Rate limiting is process-local in-memory (suitable for single-instance/small deployment). For multi-instance production, move to shared storage (Redis/KV) at the edge/load balancer or app layer.
- Residual `npm audit` high findings are in Prisma dev tooling transitive deps (`@prisma/config`/`effect`/`deepmerge-ts`) and require a Prisma major upgrade; runtime app packages were audited separately (`npm audit --omit=dev` reports same toolchain path). Treat as tooling risk, not deployed app runtime.
- No public file-upload endpoint is exposed; upload route requires admin auth and enforces allowlist/size.
- Cron endpoint requires Vercel cron header or `CRON_SECRET` bearer token.
