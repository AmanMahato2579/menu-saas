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
