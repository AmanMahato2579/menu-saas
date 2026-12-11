# Changelog

## Unreleased (2026-12-11 audit hardening)

### Security
- Hardened customer order/session/assist APIs to require table QR token proof and validate session-table ownership (anti-IDOR).
- Added booking session ownership validation and booking availability rate limiting.
- Added same-origin checks for unsafe protected API requests in proxy; login callback rate limiting.
- Added security headers (CSP/HSTS/etc.) in Next config.
- Removed internal error detail leakage from error boundaries; API errors return safe messages + request IDs.

### Reliability / observability
- Added structured logger, centralized API error/JSON parsing helpers, env validation (`instrumentation.ts` + `src/lib/env.ts`).
- Improved rate limiter (trusted proxy handling, bounded buckets).

### Features / UX
- Added CSV export for admin orders and bookings.

### Testing / CI
- Added Vitest config and unit tests for core lib logic.
- Added `npm test`/coverage scripts and CI/deploy workflow test steps.

### Tooling / dependencies
- Updated `next`/`eslint-config-next` to 16.4.6, plus zod/sharp updates; removed unused deps.
- Residual npm audit highs remain in Prisma dev-tooling transitive deps (major upgrade required).

### Notes
- Local DB-backed smoke/E2E execution may be blocked when Postgres is unavailable; see final report.
