# Architecture

## Overview
Menu SaaS is a multi-tenant restaurant ordering/booking app built with Next.js (App Router), Prisma, and PostgreSQL.

## Runtime shape
- **Web app / API**: single Next.js 16 app (`src/app`) serving admin UI, super-admin UI, public customer pages, and JSON API routes.
- **Database**: PostgreSQL via Prisma (`prisma/schema.prisma`). Production uses a managed Postgres/Supabase connection string (`DATABASE_URL`; optional `DIRECT_URL`).
- **Auth**: NextAuth v5 (credentials + JWT session). Roles: `SUPER_ADMIN`, `RESTAURANT_ADMIN`.
- **Background job**: `/api/cron/daily-reset` (Vercel cron or signed external trigger) runs daily reset logic.

## Key boundaries
- `src/app/*`: route handlers/pages (HTTP boundary, auth/validation).
- `src/lib/db.ts`: data access / business operations (orders, sessions, bookings, menu/tables).
- `src/lib/plans.ts`: plan/feature/limit access control.
- `src/lib/auth*.ts`: auth config and server-side guards.
- `src/lib/api.ts`, `src/lib/logger.ts`, `src/lib/env.ts`: API error handling, structured logging, env validation.
- `prisma/`: schema, migrations, seed.

## Multi-tenancy
Tenant data is scoped by `restaurantId`. Admin/super-admin APIs resolve identity from the server session (`requireRestaurantAdmin` / role checks) and query by owned `restaurantId`. Customer endpoints validate table/session/QR token ownership before reading or mutating restaurant data.

## Main flows
- **Customer ordering**: scan `/r/[slug]/t/[token]` -> start table session -> place order (`POST /api/customer/orders`, requires table token + session id) -> admin manages status/items -> close session/bill.
- **Bookings**: public/table booking endpoints validate restaurant/service/slot, enforce plan+restaurant booking enablement, and create bookings transactionally with capacity checks.
- **Admin**: manages menu/categories/tables/offers/bookings/orders/sessions; exports orders/bookings CSV.
- **Super admin**: manages restaurants/plans/settings and platform operations.
