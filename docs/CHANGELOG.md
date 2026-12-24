# Changelog

## Unreleased (booking service bulk import and form fixes)

### Features
- Added booking-service bulk import: `POST /api/admin/booking-services/import` accepts `{ services: [...] }`; duplicates are skipped and services are created in one transaction.
- Added a "Bulk import" action to the booking services workspace with a JSON textarea.

### Bug fixes
- Booking service create/edit forms now require the availability time inputs, preventing the misleading "Closing time must be after opening time" toast when values are missing.
- The invalid-hours message is now "Available until must be after Available from" in the UI and API validation errors.

## Unreleased (Qveyra universal dashboard and feature access)

### Product / UX
- Rebranded repository handoff and UI copy toward Qveyra and neutral business terminology while preserving `Restaurant` identifiers, URLs and QR tokens.
- Added one feature-driven sidebar/nav configuration for `/admin` and `/bookings-admin`; booking-only accounts no longer see catalogue/tables/orders modules.
- Made the admin dashboard and settings feature-aware: widgets, quick actions and settings sections follow effective plan entitlements.

### Access control
- Added central capability helpers over the existing effective-access model (no parallel permission system).
- Added server-side page guards and a `/admin/feature-unavailable` destination for direct URLs to disabled modules.
- Added central API route-family enforcement before tenant data reads/mutations; disabled modules return 403.
- Blocked owners from self-enabling bookings unless the assigned plan grants the feature.

### Documentation / tests
- Added `docs/QVEYRA_HANDOFF.md` covering the attached architecture and sales/onboarding guides, implemented vs separate boundaries, API/feature matrix, onboarding rules and future contracts.
- Added unit tests for capability helpers, route policy, dynamic navigation and API guard mapping (79 tests total).
- Updated architecture, API, security, database and testing docs.

### Compatibility
- No schema/migration changes; no database reset or production data changes.
- TrackIt and Qveyra network discovery remain separate future boundaries.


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
