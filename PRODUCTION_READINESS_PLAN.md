# Production Readiness Plan

This plan converts the findings in `PROJECT_AUDIT.md` into sequenced, evidence-based work. It does not authorize production deployment or infrastructure changes.

## Phase gates

No later phase is complete until the phase's required evidence is recorded. Status labels in final reports are limited to PASS, FAIL, NEEDS MANUAL VERIFICATION and NOT APPLICABLE.

## Phase 1 — Repository audit

- [x] Repository structure, framework and package inventory
- [x] Environment variable key inventory
- [x] Database/Prisma model inventory
- [x] Page/API/test inventory
- [x] Deployment configuration inventory
- [ ] Add route/page/feature inventory to feature verification

## Phase 2 — Security

Priority:

1. Build a route authorization matrix for all `/api/admin`, `/api/super-admin`, public and integration routes.
2. Replace or supplement in-process login throttling for production scaling.
3. Review session lifetime, cookie, trust-host and token-revocation behavior.
4. Check all upload/import, external URL and callback surfaces for SSRF, traversal and abuse.
5. Run secret scanning and dependency vulnerability checks.
6. Review CSP/HSTS and reverse-proxy behavior.
7. Add security tests for unauthorized/tenant-crossing requests.

## Phase 3 — Database

1. Reconcile schema/migrations and test migration apply against a representative copy.
2. Create missing constraints/indexes only after query-plan and tenant requirements analysis.
3. Define soft-delete/permanent-delete/retention policy.
4. Audit transactions and races for orders, bookings, sessions, transfers and payments.
5. Document backups, restore and rollback.

## Phase 4 — Feature verification

1. Inventory every page and API.
2. Map critical journeys:
   - login and role routing
   - restaurant admin CRUD
   - customer menu/order
   - table session/transfer/close
   - customer/restaurant booking
   - payment/revenue/reporting
   - super-admin business/subscription management
   - push/review integrations
3. Execute desktop/mobile browser journeys.
4. Record actual PASS/FAIL evidence in `FEATURE_VERIFICATION.md`.

## Phase 5 — Frontend quality

1. Triage lint warnings and accessibility issues.
2. Audit keyboard/focus/dialog behavior.
3. Audit mobile and zoom reflow.
4. Standardize loading, error, success and empty states.
5. Optimize large images/bundles only after measurement.

## Phase 6 — Backend/API quality

1. Standardize route validation and error responses.
2. Verify method/status code correctness.
3. Add tenant/role checks and tests.
4. Bound request sizes and add route-specific rate limits.
5. Confirm pagination and timeout behavior.
6. Add API documentation for externally used routes.

## Phase 7 — Performance

1. Establish baseline build, route and bundle measurements.
2. Run representative database query plans.
3. Remove or rewrite demonstrably N+1 and heavy pages.
4. Add appropriate caching only for non-private, invalidatable data.
5. Run realistic load tests without exposing customer data.

## Phase 8 — Automated QA

1. Preserve and expand Vitest coverage.
2. Add API authorization tests.
3. Add database integration tests where infrastructure permits.
4. Add Playwright or equivalent E2E tests for critical journeys.
5. Integrate deterministic negative scenarios.
6. Run all suites and report failures honestly.

## Phase 9 — Deployment

1. Validate clean install/build.
2. Review container as non-root/minimal surface.
3. Verify health and graceful shutdown.
4. Document environment provisioning.
5. Verify reverse proxy/TLS externally with manual approval.
6. Verify backups/restores and rollback.
7. Establish monitoring/alerts outside the repository where appropriate.

## Phase 10 — Documentation and maintainability

Create/update:

- README
- ARCHITECTURE
- SECURITY
- DEPLOYMENT
- DATABASE_RECOVERY
- FEATURE_VERIFICATION
- PRODUCTION_READINESS_REPORT

## Phase 11 — Final verification

Only after prior gates:

- clean install
- lint
- typecheck
- tests
- build
- migration rehearsal
- auth/authz journeys
- secret scan
- dependency audit
- security scan
- production configuration manual verification
- final changed-file review

## Assumptions requiring confirmation

- Targeted production environment (Vercel, home server or both) is to be selected.
- External identity, email and MFA requirements are not specified.
- RTO/RPO and backup retention targets are not specified.
- Production infrastructure owners will approve firewall/DNS/reverse-proxy changes.
- Production database may not be used for this audit.

## Redis login-throttling implementation and manual verification

The application now supports Redis-backed atomic login throttling:

- Set `REDIS_URL` to a shared Redis instance.
- Docker Compose adds a private Redis 7 service with no published host port.
- Email lockout and login IP counters use Redis scripts.
- If Redis is not configured or unavailable, the application falls back to process-local counters. This fallback is suitable only for a confirmed single-process/single-instance deployment.

This repository cannot verify live topology or proxy trust:

- Confirm whether production runs one process, multiple replicas, or serverless instances.
- Confirm every login replica uses the same `REDIS_URL`.
- Confirm nginx/load-balancer behavior and whether `TRUST_PROXY` is safe.
- Confirm proxy headers are overwritten/restricted so clients cannot supply a rotating trusted source-IP value.
- Confirm Redis network isolation, persistence/backups and credentials for the chosen managed/private deployment.
- Run a two-instance or multi-replica login-throttling test and verify Redis counters survive application restarts.
- Run Redis failure testing and choose whether login should fail closed or use the single-instance fallback.
