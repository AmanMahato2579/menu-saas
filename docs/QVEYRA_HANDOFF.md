# Qveyra Developer Handoff

This is the source-of-truth handoff for the repository currently named `menu-saas`. The product is **Qveyra**, a multi-tenant business management app where one configurable dashboard adapts to the services a business subscribes to.

The two attached product guides were reviewed in full:

- `Qveyra service architecture guide.pdf`
- `Qveyra Sales, Product & Onboarding Guide.pdf`

They describe product direction. Where a guide capability is not implemented in this repository, this document marks it as **not implemented / separate boundary** rather than implying it currently works.

---

## 1. Product model

### 1.1 Qveyra network vs a business website

| Concept | Meaning | Current repository status |
| --- | --- | --- |
| **Qveyra network** | Central discovery layer: search/explore businesses and services by name, category, service or location. | **Not implemented.** No directory/search/geo APIs or pages exist here. |
| **Individual business website** | A business's own identity page on Qveyra: name, logo, description, photos, address/map, hours, contact, social links, external website link, and only enabled services. | **Partial.** `/r/[restaurantSlug]` renders identity, opening hours, contact/WiFi, catalogue and booking entry points. No gallery/map/social/external-site/branch fields yet. |
| **Subscribed services** | Website, Menu & Catalogue, Ordering, Booking and TrackIt can be enabled individually or combined. | **Partial.** Catalogue, Ordering and Booking are implemented; TrackIt and network discovery are not. |

The important rule: **Qveyra provides discovery and a business identity; each subscribed service runs its own workflow.** Do not merge TrackIt jobs into Orders or Bookings.

### 1.1.1 Business types

`Restaurant.accountType` selects the customer surface without hardcoding business names:

- `RESTAURANT` — menu surface; food-specific Veg/Non-Veg badges are shown only for food items.
- `RESORT`, `POOL_HOUSE` — package/facility catalogue plus booking services.
- `BEAUTY_STUDIO`, `GAME_PARLOUR`, `FITNESS_CLUB`, `HANDICRAFT` — service/product catalogue with type-appropriate actions.
- `INFORMATION` — information-only listing.

Universal catalogue fields (`catalogueType`, `specifications`, `unitLabel`, `priceOnRequest`) apply to every business type. Food-only fields such as Veg/Non-Veg are not forced on non-food listings.

### 1.2 Service-by-service definition

| Service | Customer action | Business-admin action | Repo status |
| --- | --- | --- | --- |
| **Website** | Finds the business, views info/location/photos, chooses a next step, can open the business's own website. | Keeps profile, hours, links and service connections current. | Partial: basic public slug page only. |
| **Menu & Catalogue** | Browses categories, items/services, prices, descriptions and photos. | Manages categories, items, prices, descriptions and photos. | Implemented via `Category`, `MenuItem`, `MenuItemVariant`. |
| **Ordering** | Scans a table/reception QR or opens the menu, selects items, submits an order. | Receives orders and updates status; handles counter/walk-in orders. | Implemented as QR/table-session ordering plus waiter/counter ordering. No delivery/payment gateway/inventory. |
| **Booking** | Chooses a service/resource, date/time and submits contact details. | Configures bookable services/resources, availability and manages requests. | Implemented with `BookableService`, `BookableServicePlan`, `Booking`. |
| **TrackIt** | Enters a tracking reference and sees job progress. | Creates job records, sets stages and updates progress. | **Not implemented.** Treat as a separate bounded context/module. |

### 1.3 Customer journey from the guides

1. **Discover** — search or explore nearby (network; future).
2. **Open profile** — view business info, map and contact.
3. **Choose action** — catalogue, order, book or track.
4. **Use service** — browse, order, book or check job progress.
5. **Follow up** — visit the business or check TrackIt.

In this repository the practical entry points are direct URLs and QR tokens:

- `/r/[restaurantSlug]` — public business page / catalogue / booking entry.
- `/r/[restaurantSlug]/book` — public booking page.
- `/r/[restaurantSlug]/t/[tableToken]` — QR table menu/session entry.
- `/r/[restaurantSlug]/t/[tableToken]/cart`, `/orders`, `/bill`, `/book` — table-scoped workflows.

---

## 2. Architecture

### 2.1 Runtime

- **Framework:** Next.js 16 App Router (`src/app`).
- **Database:** PostgreSQL via Prisma 6.19.3 (`prisma/schema.prisma`).
- **Auth:** NextAuth v5 credentials + JWT sessions.
- **UI:** Tailwind CSS + shadcn-style components.
- **Validation:** Zod.
- **Tests:** Vitest.

### 2.2 Workspaces

| Route | Purpose | Access |
| --- | --- | --- |
| `/login` | Platform and business sign-in | Public |
| `/super-admin` | Qveyra platform operations: businesses, plans, features, limits, subscriptions, activity | `SUPER_ADMIN` |
| `/admin` | Configurable business dashboard and enabled modules | `RESTAURANT_ADMIN`, non-booking-only |
| `/bookings-admin` | Booking-only workspace | `RESTAURANT_ADMIN`, booking-only mode |
| `/r/[slug]` and child routes | Public customer pages | Public, token/slug validated |
| `/api/admin/*` | Business admin APIs | Authenticated restaurant admin + feature guard |
| `/api/super-admin/*` | Platform APIs | Authenticated super admin |
| `/api/customer/*` | Public customer APIs | Token/slug + rate limits + tenant validation |

### 2.3 Important source files

| File | Responsibility |
| --- | --- |
| `src/lib/plans.ts` | Existing source of truth: effective access, legacy fallbacks, subscription operational state, booking-only detection. |
| `src/lib/plan-catalog.ts` | Feature/limit building blocks available to Super Admin. Plans themselves are DB rows. |
| `src/lib/admin-access.ts` | Central capability helpers and `/admin` route allow map. Reuses effective access; **no second permission system**. |
| `src/lib/admin-nav.ts` | Single nav configuration used by both admin workspaces. |
| `src/lib/admin-route-guard.ts` | Server-side page redirect to `/admin/feature-unavailable`. |
| `src/lib/admin-page-guard.ts` | Page-level feature enforcement helper. |
| `src/lib/admin-api-guard.ts` | API-level central route-family capability map and 403 helper. |
| `src/components/admin/AdminShell.tsx`, `AdminSidebar.tsx` | Render feature-driven navigation. |
| `src/app/admin/page.tsx` | Feature-composed dashboard. |
| `src/app/admin/settings/*`, `src/app/bookings-admin/settings/*` | Feature-aware settings sections. |
| `src/lib/db.ts` | Tenant-scoped data operations. |

---

## 3. Tenant, auth and access model

### 3.1 Tenant identity

The database tenant is the `Restaurant` model. This name and `restaurantId` are **intentionally preserved** for production data, URLs and QR compatibility. In product/UI copy it means “business”.

All admin reads/writes must remain scoped by the authenticated `restaurantId`. Customer endpoints must continue to validate token → session/table → restaurant ownership before reading or mutating data.

### 3.2 Roles

Current enum values are only:

- `SUPER_ADMIN`
- `RESTAURANT_ADMIN`

There are no staff sub-roles yet. PDF onboarding mentions staff who manage orders, bookings and jobs; a future staff/permission model is required before promising granular role separation.

### 3.3 Effective access

Resolution order:

`Restaurant.plan` → `Plan.featureKeys/limitKeys` → per-restaurant `featureOverrides/limitOverrides` → effective capabilities.

Rules:

- Missing or inactive plan falls back to a safe view-only baseline (`NEW_PLAN_FEATURE_KEYS`).
- Legacy plan IDs keep their historical fallback features.
- `ALL_CURRENT_FEATURES` marker expands to every current catalog feature.
- `bookings` always requires **both** the plan feature and `Restaurant.bookingsEnabled`.
- Business owners cannot self-grant a feature. Settings PATCH only permits toggling `bookingsEnabled` when the plan already grants `bookings`.

### 3.4 Current feature keys

`restaurant_profile`, `digital_menu`, `menu_management`, `qr_tables`, `ordering`, `table_ordering`, `order_management`, `kitchen_workflow`, `order_history`, `bookings`, `membership_plans`.

There is deliberately **no `trackit` key** yet. Adding it must be a backward-compatible, approved schema/catalog change.

### 3.5 Capability mapping

| Capability helper | Requires | Used for |
| --- | --- | --- |
| `canUseMenu` | `digital_menu` or `menu_management` | Catalogue page/nav |
| `canManageMenu` | `menu_management` | Catalogue mutations, upload, category/item/variant APIs |
| `canUseQrTables` | `qr_tables` | Tables, sessions, QR APIs |
| `canTakeOrders` / `canManageOrders` | `ordering` or `table_ordering` or `order_management` | Take Order, Orders, order APIs |
| `canUseKitchen` | `kitchen_workflow` | Kitchen-oriented dashboard widgets |
| `canBookings` | `bookings` + `bookingsEnabled` | Services, Bookings, booking APIs/revenue |
| `canSeeRevenue` | order capability or bookings | Revenue page/widgets |

### 3.6 Booking-only mode

`isBookingOnlyMode()` returns true when:

- bookings feature is enabled and business toggle is on; and
- no menu/ordering workspace feature is enabled.

Those accounts are redirected from `/admin` to `/bookings-admin`. The booking-only workspace has its own dashboard, services, bookings/QR, revenue, notifications and settings navigation. It must never show the catalogue/tables/orders modules.

---

## 4. Feature-driven UI

### 4.1 Sidebar

`buildAdminNav()` is the single nav source:

- Always available: Dashboard, Notifications, Rate & Share, Settings, Logout.
- Catalogue: `digital_menu` or `menu_management`.
- Take Order: ordering capability.
- Orders: order-management capability.
- Tables: `qr_tables`.
- Services/Bookings: `canBookings`.
- Revenue: order or booking capability.
- Booking-only workspace: dedicated booking nav only.

Direct URL access is still enforced server-side; hiding a link is not access control.

### 4.2 Dashboard

`/admin/page.tsx` composes widgets from effective capabilities:

- Quick actions appear only for enabled modules.
- Revenue card appears only with `canSeeRevenue`.
- Order/session/kitchen metrics appear only with relevant capabilities.
- Booking metrics/timeline entries appear only with `canBookings`.
- Setup/timeline items are filtered to visible modules.

### 4.3 Settings

`/admin/settings` and `/bookings-admin/settings` pass capabilities into `SettingsClient`:

- Profile, branding, language and password controls are always available.
- Booking controls render only when bookings are entitled.
- Tax/service-charge/WiFi controls render only for ordering/QR-capable businesses.
- API still validates entitlement; hidden controls are not the security boundary.

### 4.4 Terminology

UI copy was moved toward neutral terms:

- “Business” instead of “Restaurant” in general admin copy.
- “Catalogue / Menu” in the nav/catalogue page.
- “Manage catalogue” quick action.
- Booking-only settings use “Business settings”.

Database identifiers, URLs and Prisma model names remain unchanged. A richer business-category terminology layer can be added later without renaming existing records.

---

## 5. Server-side enforcement

### 5.1 Pages

Page guards call `requireAdminPageAccess(restaurantId, pathname)` before tenant data is read. Denied direct access redirects to `/admin/feature-unavailable?from=...`, which does not expose restricted data.

Guarded areas include catalogue, categories, new item, tables, service/take-order, orders, bookings, booking services, revenue and notifications in both workspaces.

### 5.2 APIs

`src/lib/admin-api-guard.ts` defines one central route-to-capability map:

| Route pattern | Required capability |
| --- | --- |
| `/api/admin/menu/categories` with `GET` | catalogue view (`digital_menu` or `menu_management`) |
| `/api/admin/menu/*` mutations and `/api/admin/upload` | catalogue management (`menu_management`) |
| `/api/admin/booking-services/*`, `/api/admin/bookings/*` | `canBookings` |
| `/api/admin/tables/occupancy`, `/api/admin/tables/[tableId]/orders`, `/api/admin/sessions/*` | ordering capability |
| `/api/admin/tables*`, `/api/admin/tables/[tableId]/close-session`, `/api/admin/tables/[tableId]/session-charges` | `canUseQrTables` |
| `/api/admin/orders*`, `/api/admin/order-items*` | ordering capability; order-item kitchen transitions additionally require `canUseKitchen` |
| settings, notifications, change-password, push | authenticated account operations |

Booking service bulk import is `POST /api/admin/booking-services/import` with `{ services: [...] }`.

Every feature-bearing handler calls `enforceAdminApiFeature()` immediately after resolving `restaurantId`, before tenant data reads/mutations. The response is `403` with a safe message (or `404` if the business record is missing).

Tenant isolation remains separate and mandatory: all data queries still filter by `restaurantId`.

### 5.3 Public/customer APIs

Existing protections must be preserved:

- Table session start and customer orders require table QR token/session ownership.
- Customer order polling and assist require matching token/session.
- Booking availability/create/lookup validate restaurant/service and rate limits.
- Public booking slug mode is gated by plan feature + business booking toggle.

---

## 6. Module implementation status

Legend: **DONE** (code-backed in this repo), **PARTIAL**, **NOT IMPLEMENTED**, **SEPARATE BOUNDARY**.

| Area | Status | Notes |
| --- | --- | --- |
| Auth, tenant scoping, super-admin | DONE | Roles are coarse; no staff roles. |
| Plan/subscription/feature overrides | DONE | Only `qrTables` limit exists. |
| Public business page | PARTIAL | Identity, catalogue/ordering notice, booking CTA. Missing map/social/gallery/external website. |
| Menu & Catalogue | DONE | Categories, items, variants, public browse. |
| Ordering (QR/table session) | DONE | Table/session/cart/order/bill flow. |
| Counter/waiter ordering | DONE | `OrderSource.WAITER`, Take Order page. |
| Kitchen workflow | PARTIAL | Statuses and order dashboard; no dedicated kitchen screen. |
| Revenue | PARTIAL | Recorded payments + order/booking revenue; no category/plan/adoption analytics. |
| Booking | DONE | Services, plans, date/time booking, request workflow, booking-only workspace, booking-service bulk import (`POST /api/admin/booking-services/import`). |
| Booking phone/walk-in entry | NOT IMPLEMENTED | Admin manages existing bookings; no dedicated staff create flow. |
| Booking seat map/deposits/cancellation rules | NOT IMPLEMENTED | PDF says confirm before promising. |
| Notifications/web push | DONE | In-app + push subscription infrastructure. |
| Reviews | DONE | Customer/admin review flow. |
| Qveyra network discovery | NOT IMPLEMENTED | Separate platform product. |
| TrackIt | SEPARATE BOUNDARY | Not in this repo; needs its own domain model and APIs. |
| Staff roles/invitations | NOT IMPLEMENTED | Only owner/admin role today. |
| Delivery/gateway/inventory | NOT IMPLEMENTED | explicit PDF sales rule: do not promise. |

---

## 7. Data model notes

No schema or migration changes were made in this pass. No database was reset and no production data was modified.

Implemented entities include:

- Tenant/profile: `Restaurant`, `User`, `Plan`, `AdminActivity`.
- Catalogue: `Category`, `MenuItem`, `MenuItemVariant`.
- Ordering: `Table`, `TableSession`, `Order`, `OrderItem`, `OrderSequence`, `TableTransfer`, `Payment`.
- Booking: `BookableService`, `BookableServicePlan`, `Booking`.
- Misc: `Notification`, `PushSubscription`, `Review`.

Missing fields/concepts from the guides (future, require approval and additive migration):

- `businessCategory`, map link/coordinates, social links, external website, WhatsApp/Viber, branches, cover/gallery photos.
- Reception QR as a first-class entry type distinct from table QR.
- Booking resource-unit/seat-map, staff assignment, deposit/cancellation policies.
- Staff users, roles, permissions and invitations.
- TrackIt jobs, stages, events, tracking references and public-safe status views.

Any future schema change must be additive/backward-compatible and reviewed with a staging database and backup before deployment.

---

## 8. Sales/onboarding guidance for future developers

The guides define a sales process; do not turn unconfirmed promises into features:

1. Introduce Qveyra briefly: digital operations plus local discovery network.
2. Understand what the business does and what the customer must do before buying.
3. Record existing digital presence (Maps, Facebook, Instagram, TikTok, website, WhatsApp/Viber). Do not ask them to replace an existing site.
4. Map the real customer action: **View / Order / Book / Track**.
5. Recommend only relevant services, then confirm technical feasibility.
6. Capture interest, needed demo, follow-up status and technical questions.

Onboarding data categories:

- Basic profile: name, category, description, owner contact, phone/email, address/map link, hours, language.
- Digital presence: links above.
- Branding: logo, cover, colours, product/interior photos.
- Catalogue: categories, names, descriptions, prices, photos, options/variations.
- Ordering: QR placement, table count/names, staff workflow.
- Booking: services/resources, durations, hours/capacity, cancellation/deposit policy.
- TrackIt: job types, customer details, workflow stages, updater staff, public visibility.
- Admin/staff: owner/admin and responsible staff names.

Security rule from the guides: **never ask for a password** during lead/onboarding collection. Owners set passwords through account creation/reset flows.

Commercial figures in the PDFs are sales cues only, with inconsistencies and “confirm with management” notes. The app's Plan records are the system of record.

---

## 9. Future API contracts

These are recommendations for later phases, not current endpoints.

### 9.1 TrackIt (separate module)

Domain objects:

- `TrackJob` — id, businessId, trackingCode, customer details, job type, status, public visibility.
- `TrackJobStage` — business-configured ordered stages, terminal/public flags.
- `TrackJobEvent` — audited stage changes and internal/public notes.

Suggested APIs:

- `POST /api/admin/track/jobs`
- `GET/PATCH /api/admin/track/jobs/[id]`
- `POST /api/admin/track/jobs/[id]/stage`
- `GET /api/admin/track/jobs`
- CRUD `/api/admin/track/stages`
- `GET /api/public/track/[reference]` — public-safe status only, rate limited.

Do not overload Order or Booking tables for TrackIt.

### 9.2 Network/discovery

- Public business search/list by text, category, service and location, with pagination.
- Public-safe business profile including only enabled services and curated fields.
- Separate directory service is preferable to coupling discovery directly to tenant operations.

### 9.3 Booking extensions

- Admin staff-created booking (phone/walk-in).
- Resource-unit/seat map and assignment if confirmed.
- Deposit/cancellation policy engine and customer notification hooks.
- Staff assignment and permission scoping.

### 9.4 Permissions/staff

- Staff invitation and password-set flow (never collect passwords in onboarding).
- Roles such as catalogue manager, order operator, kitchen staff, booking manager, TrackIt updater.
- Branch scoping and audited actor attribution.

---

## 10. Verification status

Results from this pass:

| Check | Status | Result |
| --- | --- | --- |
| `npx tsc --noEmit` | PASS | No errors. |
| `npm test -- --run` | PASS | 10 files, 79 tests. |
| `npm run lint` | PASS with warnings | 0 errors; pre-existing warnings in form hooks/images/unused vars. |
| `npx next build` | PASS | Build completed; all routes compiled. |
| `npx prisma generate` | PASS | Client generated. |
| DB-backed E2E/live route smoke | BLOCKED | Local Postgres is reachable, but its schema/history has drifted: `Restaurant.wifiName` is absent and migration `20261105090000_port_order_hardening` is recorded failed because a column it adds already exists. Recreate a disposable local DB from migrations, or back up and reconcile a retained DB before running E2E. |
| Docker runtime smoke | BLOCKED | Docker daemon unavailable. |
| Schema/migration/demo conversion | NOT RUN | Requires explicit approval, staging DB and backup. |

`npm audit` retains high findings in Prisma dev-tooling transitive dependencies; the fix requires a risky Prisma major upgrade and is intentionally deferred.

---

## 11. Rules for the next developer

1. **Do not create a second permission system.** Extend `EffectiveAccess`, `admin-access.ts` and the central guard maps.
2. **Do not hide a feature only in the UI.** Add a server page guard and API guard.
3. **Do not rename tenant identifiers/routes.** `Restaurant`, `restaurantId`, `/super-admin/restaurants/*`, existing QR paths and Prisma identifiers stay stable.
4. **Keep TrackIt separate.** It is not an Order, not a Booking, and not a table session.
5. **Do not make tables/catalogue mandatory for every business.** Booking-only mode must remain clean and functional.
6. **Do not mutate production data or apply destructive migrations without approval.**
7. **Quote only approved commercial terms.** The PDF prices are not authoritative app configuration.
8. **Maintain tenant isolation on every new query and endpoint.**
9. **Update this handoff and the test matrix whenever a feature/limit/API is added.**

---

## 12. Change log for this pass

- Added central capability helpers, nav config, page/route/API guards and a feature-unavailable page.
- Made sidebar and dashboard feature-composed; settings feature-aware.
- Added server-side page guards across admin and booking-only workspaces.
- Added central API route-family enforcement across catalogue, tables/sessions, ordering and booking endpoints.
- Kept settings booking-toggle enforcement so owners cannot self-grant features.
- Added neutral business/catalogue terminology in UI copy.
- Added unit tests for capability helpers, route policy, nav composition and API guard mapping.
- Updated this handoff plus architecture/API/security/testing documentation.
- No schema/migration/database changes; no production data changes.
