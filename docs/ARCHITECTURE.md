# Architecture

## Overview
Qveyra is a multi-tenant business management app built with Next.js (App Router), Prisma, and PostgreSQL. One configurable dashboard adapts to the services a business subscribes to: catalogue/menu, ordering, bookings and QR flows. The Qveyra network/discovery layer and TrackIt are separate product boundaries and are not implemented in this repository.

## Runtime shape
- **Web app / API**: single Next.js 16 app (`src/app`) serving admin UI, super-admin UI, public customer pages, and JSON API routes.
- **Database**: PostgreSQL via Prisma (`prisma/schema.prisma`). Production uses a managed Postgres/Supabase connection string (`DATABASE_URL`; optional `DIRECT_URL`).
- **Auth**: NextAuth v5 (credentials + JWT session). Roles: `SUPER_ADMIN`, `RESTAURANT_ADMIN`.
- **Background job**: `/api/cron/daily-reset` (Vercel cron or signed external trigger) runs daily reset logic.

## Key boundaries
- `src/app/*`: route handlers/pages (HTTP boundary, auth/validation).
- `src/lib/db.ts`: data access / business operations (orders, sessions, bookings, menu/tables).
- `src/lib/plans.ts`: source of truth for plan/feature/limit effective access and subscription state.
- `src/lib/admin-access.ts`: central capability helpers and admin route policy built on effective access (no second permission system).
- `src/lib/admin-nav.ts`: single feature-driven sidebar configuration for both admin workspaces.
- `src/lib/admin-route-guard.ts`, `admin-page-guard.ts`, `admin-api-guard.ts`: server-side page/API enforcement.
- `src/lib/auth*.ts`: auth config and server-side guards.
- `src/lib/api.ts`, `src/lib/logger.ts`, `src/lib/env.ts`: API error handling, structured logging, env validation.
- `prisma/`: schema, migrations, seed.

## Multi-tenancy
Tenant data is scoped by `restaurantId`. Admin/super-admin APIs resolve identity from the server session (`requireRestaurantAdmin` / role checks) and query by owned `restaurantId`. Customer endpoints validate table/session/QR token ownership before reading or mutating restaurant data.

## Main flows
- **Customer ordering**: scan `/r/[slug]/t/[token]` -> start table session -> place order (`POST /api/customer/orders`, requires table token + session id) -> admin manages status/items -> close session/bill.
- **Bookings**: public/table booking endpoints validate restaurant/service/slot, enforce plan+restaurant booking enablement, and create bookings transactionally with capacity checks.
- **Admin**: manages menu/categories/tables/offers/bookings/orders/sessions; exports orders/bookings CSV.
- **Super admin**: manages businesses/plans/features/limits/subscriptions/settings and platform operations.
- **Feature-driven UI/API**: enabled features determine sidebar items, dashboard widgets, settings sections and API access; direct URLs are guarded server-side.
- **Booking-only workspace**: accounts with only bookings get `/bookings-admin` and never see catalogue/tables/orders modules.

See `docs/QVEYRA_HANDOFF.md` for the full product guide mapping and implementation status.
