# Database

## Technology
- PostgreSQL + Prisma ORM (`prisma/schema.prisma`, migrations in `prisma/migrations`).
- Prisma client singleton in `src/lib/prisma.ts`; connection uses `DATABASE_URL` (and optional `DIRECT_URL`).

## Core entities
- **Tenant/Auth**: `User` (SUPER_ADMIN/RESTAURANT_ADMIN), `Restaurant` (plan/subscription/feature overrides/branding).
- **Menu**: `Category`, `MenuItem`, `MenuItemVariant`, `Offer`.
- **Dining/ordering**: `Table`, `TableSession`, `Order`, `OrderItem`.
- **Bookings**: `BookableService`, `BookableServicePlan`, `Booking`.
- **Catalogue/ordering support**: `Payment`, `OrderSequence`, `TableTransfer`.
- **Platform/supporting**: `PlatformSettings`, `PlanChangeLog`, `AdminActivityLog`, push subscriptions/notifications (see schema).

## Integrity / safety notes
- Tenant ownership is enforced in queries by `restaurantId`.
- Money/quantities are validated server-side; order totals are computed from DB menu data.
- Booking creation uses serializable transaction + overlap/capacity checks.
- Table session start uses transaction/locking to avoid duplicate active sessions.
- Order item uniqueness supports idempotent client request IDs.
- No schema or migration changes were made during the Qveyra feature-access/dashboard pass. Granular staff permissions, TrackIt, business-category terminology, social/map/gallery fields and general booking resources require an approved additive migration; do not repurpose `Restaurant` identifiers or QR token paths.

## Migrations / operations
```bash
npx prisma migrate dev --name <change>   # development (creates migration)
npm run db:migrate                        # production deploy (prisma migrate deploy)
npm run db:seed                           # seed demo data
npm run db:backup                         # backup script
npm run db:restore                        # restore script
```

Do not use `db push` for production. Do not run destructive migrations without explicit approval.
