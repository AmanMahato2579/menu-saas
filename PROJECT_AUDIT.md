# Project Audit

**Audit date:** 2026-12-23

## 1. Executive summary

Menu SaaS is a Next.js 16 application for multi-business restaurant/service operations. It contains authenticated restaurant administration, customer-facing menus and booking flows, super-admin operations, a PostgreSQL/Prisma data layer, push notifications, reviews, Docker deployment assets, and CI/CD scripts.

The repository is a substantial, feature-rich application rather than a prototype. It has meaningful unit and route tests, environment validation, authorization guards, security headers, and deployment documentation. It is not yet possible to characterize it as production-ready from repository evidence alone: several critical journeys require live database/browser verification, secrets and deployment configuration must be reviewed outside the repository, some multi-instance security controls are in-process, and this audit is not a substitute for penetration testing or a representative migration rehearsal.

The worktree is dirty and contains unrelated user changes. This audit does not modify those changes.

## 2. Repository and architecture

### Technology

- Next.js 16 App Router and Route Handlers
- React 19
- NextAuth/Auth.js beta credentials authentication
- Prisma 6 with PostgreSQL/Supabase
- Zod, React Hook Form, Radix UI, Tailwind CSS
- Vitest
- Docker and GHCR deployment
- Web Push (VAPID)
- Supabase-oriented storage configuration

### Main areas

- Public customer menu, cart, order, table-session, booking, bill and review flows
- Restaurant admin for menu, categories, tables, sessions, orders, revenue, notifications, bookings/services and settings
- Booking-administration views
- Super-admin overview, businesses/restaurants, plans/pricing, activity and settings
- Authentication, operational subscription enforcement and plan/feature access control
- Cron/daily reset and deployment scripts

## 3. Data model

Prisma PostgreSQL models cover users, restaurants, tables/sessions/transfers, menu/catalogue data, orders/order items, bookings/services/payments/reviews, notifications/push subscriptions, plans and activity. There are many appropriate foreign keys and tenant-related indexes.

Database areas requiring deeper review:

- Subscription fields and operational access are spread across schema fields and application helpers.
- Several JSON-like fields are stored as strings and parsed in application code.
- Permanent deletion behavior for restaurants and cascading/retention requirements need a formal policy.
- Migration history and production-migration compatibility require a representative rehearsal.
- A complete index/query analysis is needed from production or representative query plans.

## 4. Authentication and authorization

Positive findings:

- Credentials authentication uses bcrypt comparison.
- Super-admin and protected API middleware provide defence in depth.
- Protected API writes include same-origin checks.
- Password resets bump `tokenVersion`.
- Server-side session callback checks token versions against the database.
- Authorization helpers exist for tenant and feature checks.

Risks and gaps:

- Session lifetime and refresh policy are up to 30 days and should be reviewed against the application's operational/security requirements.
- Login throttling and lockout state are in-process memory, so they are not reliable across replicas or restarts.
- No repository evidence was found for self-service password reset, email verification or MFA.
- Super-admin password reset is administrative and may need stronger confirmation/audit requirements.
- Every sensitive route must still be checked for explicit role/tenant authorization because middleware presence alone is not sufficient.
- The callback and session configuration should be reviewed for token claims, revocation, cookie/domain behavior and production trust-host settings.

## 5. Security

Positive findings:

- Security headers are configured, including CSP, frame protection, nosniff, referrer policy and production HSTS.
- CSRF/same-origin protection exists for protected APIs.
- Environment validation exists.
- Some request schemas use Zod.
- Upload routes and sensitive operations should be reviewed individually.

Risks and gaps:

- CSP permits `'unsafe-inline'` for scripts/styles for Next.js compatibility.
- CSP is application-wide and does not establish route-specific nonce/hash controls.
- Public routes and customer APIs need route-by-route abuse/rate-limit review.
- Upload authorization, content-type checks, size limits and storage isolation require individual verification.
- SSRF exposure depends on integrations (image URLs, Google review callbacks and external fetches) and must be reviewed.
- Secret values should never be inferred from local `.env` files; key names were reviewed only.
- Repository secret scanning and dependency audits have not been completed as evidence for this audit.
- Error and log output may require review for sensitive identifiers, credentials and stack traces.

## 6. APIs and backend

The repository contains 55 API route modules. Route quality is not uniform and must be audited individually. Priorities:

- Confirm auth/role/tenant checks on every route.
- Confirm Zod or equivalent validation covers body/query/path input.
- Confirm consistent 401/403/404/409/422/500 behavior.
- Confirm no route trusts a caller-supplied restaurant ID for tenant isolation.
- Confirm idempotency and transaction boundaries for order, booking, payment, session-close and transfer workflows.
- Confirm pagination and bounded query sizes.
- Confirm public and authenticated route rate limits.
- Confirm request-size limits for imports/uploads.

## 7. Frontend and accessibility

The application has substantial responsive UI and loading/error/empty-state patterns, but no repository-wide browser journey evidence was found. Lint reports existing React Compiler, image and React Hook Form warnings. A production accessibility pass should include keyboard navigation, focus management, dialogs, labels, contrast, zoom/reflow and mobile behavior.

## 8. Testing and quality

There are unit, library and several API route tests. Coverage is concentrated in catalogue/import and selected helpers/routes; many sensitive routes and complete browser journeys lack automated evidence. The following should be measured rather than inferred:

- Route authorization matrix
- Auth negative scenarios
- Database integration behavior
- End-to-end customer/admin/super-admin journeys
- Mobile/responsive browser tests
- Security tests
- Load/performance tests

## 9. Deployment and operations

Positive findings:

- Docker Compose is configured for a home server; app port is loopback-bound.
- Standalone Next.js output is enabled.
- Logging size limits and restart policy are configured.
- Environment and deployment documentation exists.

Risks and gaps:

- Docker Compose does not show application non-root execution or a read-only root filesystem.
- Production reverse proxy, TLS and firewall configuration are external and require manual verification.
- Database backup scheduling/restoration has to be verified and tested.
- Monitoring, alerting and structured operational dashboards are not established in repository evidence.
- Health endpoint behavior and graceful shutdown need verification.
- Secret handling and `.env` permissions depend on server configuration.

## 10. Dependency and repository review

The repository uses current major framework versions, but `npm audit`, lockfile review and license/dependency review were not completed in this audit phase. The repository should be scanned for committed secrets. The worktree contains extensive unrelated modifications; release staging must be deliberate.

## 11. Feature inventory (initial)

Confirmed from repository structure:

- Login and role routing
- Super-admin overview, businesses, plans, settings and activity
- Restaurant admin dashboard
- Menu/categories/items/variants/import
- Tables and table sessions/transfers
- Orders and order status workflows
- Revenue
- Bookings and booking services
- Notifications and push subscriptions
- Reviews and Google review integration
- Public customer menu/cart/orders/bills
- Public and table-linked booking flows
- Settings and subscription/plan controls

Each must be mapped to executable tests and live journeys in `FEATURE_VERIFICATION.md`.

## 12. Initial significant findings

1. Shared-memory login throttling is insufficient for multi-instance reliability.
2. 30-day JWT session lifetime and revocation behavior require explicit product/security approval.
3. Complete tenant and role authorization audit is still required route-by-route.
4. No proven backup/restore rehearsal or recovery RTO/RPO is documented.
5. Production database migration rehearsal is not evidenced.
6. Public/customer and upload/import abuse controls need route-specific review.
7. No complete browser E2E or authorization matrix is evidenced.
8. Security headers, environment validation and Docker loopback binding are positive controls but need manual production verification.
9. Secrets committed to repository history/local `.env` cannot be established solely from key-name inspection; secret scanning is required.
10. Existing dirty worktree requires careful staging and review.

## 13. Audit limitations

- No production credentials or production database were used.
- No live server/browser penetration test was performed.
- No firewall/router/DNS changes were made.
- No destructive database operation was performed.
- Existing local `.env` values were not displayed or copied.
