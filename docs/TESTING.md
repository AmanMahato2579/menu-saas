# Testing

## Automated tests

### Unit tests (Vitest)
Run:
```bash
npm test
```

Watch/coverage:
```bash
npm run test:watch
npm run test:coverage
```

Current unit coverage focuses on pure/high-value logic:
- `src/lib/__tests__/session-math.test.ts` - bill math, session flattening, serving/remaining logic.
- `src/lib/__tests__/plans.test.ts` - plan/feature/limit parsing and access decisions.
- `src/lib/__tests__/rate-limit.test.ts` - rate-limit window behavior and trusted client IP parsing.
- `src/lib/__tests__/csv.test.ts` - CSV escaping/formatting.
- `src/lib/__tests__/api.test.ts` - request JSON validation, same-origin checks, safe route error handling.
- `src/lib/__tests__/i18n.test.ts` - translation/status-label behavior.
- `src/lib/__tests__/env.test.ts` - env validation behavior.
- `src/lib/__tests__/admin-access.test.ts` - capability helpers, route policy, feature-driven navigation, API route-family mapping and 403 behavior.
- `src/lib/__tests__/booking-service-schema.test.ts` - booking service payload validation, including opening/closing hours ordering.
- `src/lib/__tests__/catalogue-import.test.ts` - catalogue bulk-import parsing and validation.

### Static checks / build
```bash
npm run lint
npm run typecheck
npm run build
```

### E2E smoke scripts (require running app + seeded DB)
These are integration smoke scripts (not Playwright). They create data and clean up after themselves.

```bash
# terminal 1: app running with DATABASE_URL pointing to a prepared DB
npm run dev

# terminal 2
node --env-file=.env scripts/e2e-smoke.mjs
node --env-file=.env scripts/e2e-account-templates.mjs
```

The smoke script was updated for hardened customer order/session endpoints (requires table token / session token).

## CI
GitHub Actions (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests, build, and Docker build on PRs to `dev`/`main`.
Deploy workflow also runs lint/typecheck/tests/build before image publish.

## Manual QA checklist
- Admin login/logout, role guard (restaurant admin vs super admin).
- Table QR session start, menu browse, cart/order placement, order status polling.
- Admin order status/item actions, session close/bill, CSV export (orders/bookings).
- Public/table booking create + availability + lookup.
- Unauthorized/cross-tenant access returns 401/403/404 (no data leak).
- Invalid payloads return 400; rate-limited endpoints return 429.
- Feature-driven navigation and direct URLs: bookings-only accounts see no catalogue/tables/orders; direct disabled-module URLs redirect to `/admin/feature-unavailable`; API calls to disabled modules return 403.
- Booking-only public page: booking CTA works without menu/table configuration; a catalogue-only business shows browse/contact copy and no booking action.
- Booking service bulk import (`POST /api/admin/booking-services/import`) creates services from a JSON array and skips duplicates.
- Booking service forms require valid availability times; the invalid-hours message is "Available until must be after Available from".
- Settings: booking toggle cannot be enabled without plan entitlement; tax/service/WiFi fields appear only for relevant modules.

## Current pass status

| Check | Status |
| --- | --- |
| `npx tsc --noEmit` | PASS |
| `npm test -- --run` | PASS (10 files, 79 tests) |
| `npm run lint` | PASS with pre-existing warnings (0 errors) |
| `npx next build` | PASS |
| `npx prisma generate` | PASS |
| DB-backed E2E / live route smoke | BLOCKED (local database has schema/history drift: `Restaurant.wifiName` is missing while an earlier migration is recorded as failed because part of it already exists) |
| Docker runtime smoke | BLOCKED (Docker daemon unavailable) |
| `npm audit --omit=dev --audit-level=high` | BLOCKED (registry audit endpoint unavailable in this environment) |

### Local database recovery note

This repository's committed migrations are the release path. The current local
`menu_saas` database was changed outside that migration history: its
`20261105090000_port_order_hardening` migration fails because
`Order.serviceChargeAmount` already exists, while later columns such as
`Restaurant.wifiName` do not. Do not use `migrate resolve` or reset a shared
database to hide this mismatch. For a disposable local database, recreate it
from the committed migrations and seed data; for any retained environment,
take a backup and reconcile the schema and `_prisma_migrations` history before
running the E2E scripts.
| Schema/migration/demo-data changes | NOT RUN (approval required) |
