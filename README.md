# Qveyra Business SaaS

Qveyra Business SaaS helps a business publish a customer-facing catalogue and, when enabled, accept bookings and orders. Customers use a public link or QR code; business owners manage their own listings and operations; Qveyra platform administrators manage tenants, plans, and access.

This SaaS is one of Qveyra's three digital products, alongside the Qveyra company website and Track. This repository documents the SaaS only. It does not currently define shared sign-in, billing, or data integrations with the other products.

The codebase retains some historical `Restaurant` and `restaurantId` names for database and route compatibility. Those names do not mean every tenant is a restaurant.

## What the product can do

### Catalogue / digital presence

- Publish a business page at `/r/[slug]`.
- Organise public menu or catalogue items into categories.
- Add descriptions, images, prices, discounts, variants, listing types, reference codes, price units, and key details.
- Paste structured category and item text to preview and import a catalogue in bulk; duplicate items are skipped and imports are drafts by default.
- Mark prices as “on request” when a real fixed price is not available; these listings are not orderable.
- Feature selected listings on the public page.
- Show contact/profile information configured by the business.
- Provide public pages without requiring a customer account.

Catalogue and ordering are separate capabilities: a public listing does not automatically make an item purchasable. Non-restaurant listings now have a phone-contact path and can show detailed, unit-based, or on-request pricing. There is no structured enquiry/quote management workflow yet. Business types (`RESTAURANT`, `RESORT`, `BEAUTY_STUDIO`, `GAME_PARLOUR`, `POOL_HOUSE`, `FITNESS_CLUB`, `HANDICRAFT`, `INFORMATION`) adapt the public surface; food-only Veg/Non-Veg badges are not forced on non-food listings.

### Bookings

- Publish bookable services with price, capacity, number of concurrent venues, operating hours, and slot duration.
- Offer optional service plans with their own duration and price, including longer-duration plans suitable for membership-style pricing.
- Let customers select a service, date, time, party size, and contact details.
- Check availability before accepting a request and recheck it on submission.
- Let the owner review booking requests and change their status.
- Paste a JSON array of service objects to bulk import bookable services; duplicates are skipped.

The booking feature requires both plan access and the business-level bookings toggle. A “Bookings on” label alone does not mean the feature is available.

### QR ordering

- Generate table QR codes and open a table-specific customer page.
- Start an order session only when the customer explicitly begins ordering.
- Browse categories, select variants/options, submit an order, and track its status.
- Let staff manage orders and table sessions, prepare items, and close a bill.

The current order workflow is designed around table service. It is not a general online store checkout.

### Owner and platform operations

- Owners manage the business profile, catalogue, tables, orders, bookings, settings, and notifications according to plan access.
- Booking-only plans can use a dedicated booking workspace.
- Qveyra administrators create businesses and owner logins, set plans and limits, toggle access, manage subscriptions, and review tenant activity.

## Business models and current fit

The platform's catalogue, booking, and ordering capabilities can be combined in different ways. They are not yet a complete industry-specific system for every business; the fit below reflects the current data models and workflows.

| Business profile | Current fit | Main limitation |
|---|---|---|
| Restaurant / cafe | Strongest fit: menu catalogue, table QR ordering, order operations, and billing | Primarily dine-in; no general delivery/e-commerce checkout |
| Resort / accommodation | Basic room or package listings and reservations | Room inventory, room-specific guest details, check-in/out, and resource selection are limited |
| Handicrafts / retail catalogue | Product listings, details, reference codes, unit labels, on-request pricing, and phone contact | No built-in enquiry/quote management, inventory, shipping, or standalone purchase checkout |
| Beauty / personal care | Services can be listed and booked | No first-class specialist assignment, treatment-specific fields, or appointment calendar by staff member |
| Game parlour | Sessions can be represented as bookable services | Platform/game options, packages, and session-specific details are not first-class |
| Pool house | Table/session reservations can use booking capacity and venue counts | Resource/table selection and session-specific rules are limited |
| Fitness club | Services and longer-duration plans can represent classes or memberships at a basic level | No member lifecycle, attendance, trainer/class scheduling, renewal, or access management |
| Information / enquiry business | Public catalogue can present information | A configurable enquiry action and enquiry management are still needed |

These are supported use cases, not a claim that every workflow is complete. Account type now drives restaurant-only navigation and catalogue form fields, while the plan continues to control entitlements. Booking fields and industry-specific operations still need to adapt further.

Recommended account types for the supplied tenants:

| Business | Account type |
|---|---|
| Qveyra Handicrafts | `HANDICRAFT` |
| Qveyra Restaurant | `RESTAURANT` |
| Qveyra Beauty Studio | `BEAUTY_STUDIO` |
| Qveyra Resort | `RESORT` |
| Qveyra Game Parlour | `GAME_PARLOUR` |
| Qveyra Poolhouse | `POOL_HOUSE` |
| Qveyra Fitness Club | `FITNESS_CLUB` |

Set these from Super Admin → Edit details after deploying the account-type UI. The current production values were not changed during this code work.

### Hidden catalogue suggestions

The repository includes generic catalogue suggestions for the seven supplied businesses in `prisma/catalogue-draft-data.ts` (58 listings total). These are suggestions, not verified business inventory: they deliberately contain no assumed prices, images, stock, service duration, schedule, or capacity. The seed marks them as drafts, unavailable, and price-on-request, so customers cannot see or order them. A visible review marker must also be removed from each listing before it can be published.

The seed is scoped to the exact supplied slugs and expected business names, assigns their recommended account types, skips reference codes it has already created, and runs transactionally. It does not create booking services: rates, durations, opening hours, staff/resources, and capacity need owner confirmation first.

After deploying the migrations to the intended database, run from the repository root in PowerShell:

```powershell
$env:APPLY_QVEYRA_CATALOGUE_DRAFTS = "1"
npm run seed:catalogue-drafts
Remove-Item Env:APPLY_QVEYRA_CATALOGUE_DRAFTS
```

The command loads the repository `.env`. Confirm `DATABASE_URL` and `DIRECT_URL` point to the intended environment before running it. The seed has not been run against the current checkout's database or production.

### Live profile walkthrough

All seven supplied owner accounts were successfully opened with the shared test credential. The owner dashboards and applicable catalogue/booking pages were inspected without changing business data.

| Business | Dashboard plan label | Observed setup and customer outcome |
|---|---|---|
| Qveyra Handicrafts | Digital presence | Catalogue had a category but 0 items. Workspace still exposed Tables and a Generate bill quick action. Its table QR page showed “View-only menu,” food filters, a Book link, and restaurant language. |
| Qveyra Restaurant | Digital menu + ordering | Ordering modules were available, but the public page had no published menu items. |
| Qveyra Beauty Studio | Services + reservations | No catalogue categories or bookable services. The public booking page said no services were available. |
| Qveyra Resort | Complete business management | Ordering and booking modules were both available, but no public services were configured; 15 QR tables were provisioned. |
| Qveyra Game Parlour | Services + reservations | No bookable services. The owner still had Tables and Catalogue alongside booking tools. |
| Qveyra Poolhouse | Services + reservations | No bookable services. The public page used generic restaurant wording despite the pool-session description. |
| Qveyra Fitness Club | Services + reservations | No bookable services. The owner had Tables and Catalogue; no class or membership options were published. |

Across all seven public pages, the deployed site showed an empty catalogue/service state and demo Wi-Fi details. This is a setup and product-readiness issue, not evidence that the underlying booking or ordering APIs have been exercised successfully for those businesses.

## Main routes

| Route | Purpose |
|---|---|
| `/login` | Owner and Qveyra administrator sign-in |
| `/super-admin` | Qveyra platform administration |
| `/super-admin/restaurants` | Business list in the current codebase |
| `/admin` | Standard business workspace |
| `/bookings-admin` | Booking-only business workspace |
| `/r/[slug]` | Public business page and catalogue |
| `/r/[slug]/book` | Public booking journey |
| `/r/[slug]/t/[tableToken]` | Table-specific QR customer journey |
| `/api` | Application APIs |

Use the public `/r/[slug]` link for a business page. A root URL such as `/qveyra-handicrafts` is not the public page route in this application.

## End-to-end workflows

### 1. Qveyra administrator onboards a business

1. Choose a business name, owner, plan, subscription settings, and table limit.
2. Create the tenant, owner login, and configured QR tables.
3. Confirm the plan features and the business-level bookings toggle agree.
4. Share the owner sign-in details securely; do not put production credentials in source control or this README.
5. Verify the public link and enabled modules before handing the workspace to the owner.

Business type can now be selected during Super Admin onboarding and changed when editing an existing tenant. Assign the correct type to existing businesses after deploying this change. QR-table creation is still available in onboarding even for businesses that do not use table ordering.

### 2. Owner prepares the business

1. Sign in and confirm the workspace matches the plan.
2. Complete the business profile, contact details, location, opening hours, branding, and language.
3. Add categories and listings. For an existing product list, use **Paste Catalogue** to preview and import multiple categories and items at once; review the imported records and keep them as drafts until prices and photo links are confirmed. Or create bookable services in the Services workspace.
4. Configure prices, availability, capacity, and operating hours.
5. Preview the public `/r/[slug]` page and test each customer action.
6. For restaurants, configure table QR codes and test the order lifecycle.

The current dashboard has setup prompts, but the first-login process does not yet guide every business type through the shortest correct setup. The Handicrafts owner workspace I inspected showed Tables and Catalogue, a “Generate bill” action, and a “Restaurant Settings” page; those options are confusing for a catalogue-only business.

### 3. Customer browses a business

1. Open the public link or scan a supported QR code.
2. Read the business introduction and contact information.
3. Browse categories, listings, and services.
4. Choose the action offered by the business: view details, enquire, book, or order.

The public catalogue now presents listing type, highlighted status, key details, price units, and on-request pricing; non-restaurant pages use catalogue and contact language. The phone link is not a structured enquiry workflow. Public pages must still be checked after deployment for stale/demo profile data.

### 4. Customer makes an order

1. Scan a table QR code.
2. Browse the menu and choose items and available options.
3. Start a table session and submit the cart.
4. Follow order status and review the bill.
5. Pay the business using its configured in-person process; staff close the session.

This path is appropriate for dine-in restaurants. Do not expose it as the default customer action for a business that only wants an online catalogue.

### 5. Customer requests a booking

1. Open a service card or the public booking page.
2. Select a service and any available plan.
3. Select a date/time and party size, enter contact details, and submit.
4. The system checks availability again; the owner reviews and confirms or rejects the request.
5. The customer needs a clear confirmation and a way to look up the booking.

The current booking form is shared across service types. It does not yet tailor fields for rooms, appointments, game sessions, pool resources, or memberships.

## Current findings and improvement priorities

These findings combine a code review with authenticated owner walkthroughs and public-page checks across all seven supplied business profiles. No production business data was edited during the walkthrough.

### P0 — Make the public first visit trustworthy

- All seven checked public pages showed “Digital Menu,” demo Wi-Fi credentials, and an empty-publication message. The Handicrafts table QR page additionally showed food filters and “Please ask our team to place an order” despite being a digital-presence account. The public page must not expose demo credentials and should explain the right next step when the catalogue is empty.
- Before a business is marked ready, ensure it has at least one published listing or service and a working contact/action path.
- Fix the deployment configuration warning for missing `AUTH_SECRET` / `NEXTAUTH_SECRET`. Confirm the production secret is configured and stable across deployments.

### P1 — Make setup and navigation business-aware

- Assign the correct business type to existing tenants and verify the owner workspace follows it.
- Derive owner navigation and dashboard actions from enabled features and actual use. Hide irrelevant Tables, ordering, kitchen, and bill actions for businesses that do not use them.
- Replace restaurant-only labels such as “Restaurant Settings,” “Menu,” and “Take Order” with context-sensitive business language.
- Do not create or promote QR tables as a universal requirement. Use table QR only when the business has a table-based workflow.

### P1 — Give every listing a clear customer action

- Extend the compact universal listing model with explicit customer actions, richer media, and category-specific attributes.
- Support display-only, enquiry, booking, and ordering actions explicitly.
- Add a structured enquiry/quote flow; listings currently use direct phone contact for enquiries.
- Keep restaurant food options such as ingredients, food type, spicy choice, and kitchen preparation conditional rather than universal.

### P1 — Tailor booking without making setup difficult

- Keep the common booking flow short: service, date/time, party size, name, phone, and confirmation.
- Add only relevant optional details by service type (for example room occupancy, specialist, resource, or membership plan).
- Make availability, time zone, duration, capacity, and approval state understandable to both owner and customer.
- Provide a clear customer confirmation and booking lookup path after submission.

### P2 — Improve visual reliability and operations

- The deployed browser reported Google Fonts blocked by the current Content Security Policy. Either self-host the fonts or allow the required font origins deliberately.
- Review production console 404s and fix or remove the missing assets/routes.
- Add a lightweight owner onboarding checklist and a public preview/test action.
- Treat online payments, inventory, multi-branch support, and advanced membership management as separate projects after the core catalogue/booking/order journeys work reliably.

## Proposed next implementation sequence

1. **Release readiness:** configure the production auth secret, remove demo public data, ensure each seeded business has a representative published offering, and test all public URLs.
2. **Business setup and module rules:** assign types to existing accounts; ensure the plan and enabled features determine a clean owner workspace.
3. **Universal catalogue actions:** build structured public detail and enquiry paths; retain restaurant-only fields only where relevant.
4. **Customer navigation:** create a compact business-aware header, section navigation, search/category browsing where useful, and direct service-card booking.
5. **Booking refinements:** add targeted optional fields and owner-configurable resource/schedule rules without forcing every vertical into one complex form.
6. **Regression walkthrough:** test one seeded business per profile from Super Admin creation through owner setup to a customer enquiry, booking, or order.

## Acceptance checklist for the next release

- A new owner can tell what to do first and publish their first listing without documentation or staff assistance.
- A customer can understand what the business offers and complete the intended action in a few clear steps.
- Catalogue-only businesses never show fake checkout, cart, table ordering, or demo credentials.
- Listings marked “price on request” never show a fabricated zero price or enter the order checkout.
- Booking businesses show real services and direct booking actions; customers receive an explicit request/confirmation state.
- Restaurant customers can still complete table QR ordering and see order/bill status.
- Disabled plan features cannot be reached through navigation or direct API requests.
- The same flows work on a narrow mobile viewport.
- No production credentials are committed, and the browser console has no unexplained errors.

## Technology and project layout

- Next.js App Router, React, TypeScript, and Tailwind CSS
- Prisma ORM and PostgreSQL (Supabase deployment)
- NextAuth authentication
- Zod request validation
- Vitest tests

```text
src/
  app/
    admin/          Owner workspace
    bookings-admin/ Booking-only workspace
    r/[slug]/       Public business, booking, and QR pages
    super-admin/    Qveyra platform administration
    api/            Application API routes
  components/       Shared UI and owner/customer components
  lib/              Access rules, database operations, time, and utilities
prisma/
  schema.prisma
  migrations/
  seed.ts
docs/               Operations, API, database, security, and deployment docs
```

The database still uses historical `Restaurant` naming for tenants. Keep tenant scoping explicit in every data operation and API route.

## Local development

### Requirements

- Node.js compatible with the version used by the deployment
- npm
- PostgreSQL connection strings configured in `.env`

Install dependencies and configure environment values using `.env.example`:

```powershell
npm install
Copy-Item .env.example .env
```

Set the database URLs and a strong local authentication secret in `.env`. Never copy production secrets into a local file that may be committed.

Generate Prisma Client and start the development server:

```powershell
npm run db:generate
npm run dev
```

Open `http://localhost:3000`. To create local demo accounts and data, review `prisma/seed.ts` and run:

```powershell
npx prisma db seed
```

Seed credentials are development-only. Do not reuse them in production or publish production owner credentials.

## Database changes

For a development schema change:

```powershell
npm run db:migrate:dev -- --name describe_the_change
npm run db:generate
```

Review and commit the generated migration with the schema change. Deploy existing migrations using:

```powershell
npm run db:migrate
```

Automated releases apply committed migrations before activating the new app and fail closed if migration deployment fails.

Do not use `db:push` for production. Use it only for disposable local development databases when appropriate.

## Validation

Run the smallest relevant checks during development; the standard project checks are:

```powershell
npm run typecheck
npm test
npm run lint
npm run build
```

Before a release, run the end-to-end business/customer acceptance checklist above against the deployed environment using authorized test accounts.
