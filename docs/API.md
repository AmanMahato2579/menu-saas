# API Notes

This app uses Next.js Route Handlers under `src/app/api`. It is not a separate OpenAPI-documented service yet; this document summarizes the main endpoints and security expectations.

## Auth
- `GET/POST /api/auth/*` - NextAuth handlers.

## Health / ops
- `GET /api/health` - DB connectivity check. Returns 200 `{status:"ok"}` or 503 `{status:"error"}` (no internal error details).
- `GET /api/cron/daily-reset` - daily reset job. Authorized only via Vercel cron header or `Authorization: Bearer <CRON_SECRET>`.

## Public/customer endpoints
- `POST /api/customer/tables/[tableToken]/session` - start/resume active table session (rate limited, validates table/token/restaurant).
- `POST /api/customer/orders` - place order. Requires `restaurantId`, `tableSessionId`, `tableToken`, `customerToken`, items; validates token-session-table ownership and plan/order availability; rate limited.
- `GET /api/customer/sessions/[sessionId]/orders?token=...` - list orders for active session; requires table token (anti-IDOR) and rate limited.
- `POST /api/customer/sessions/[sessionId]/assist` - call waiter; requires `{token}` body matching table session; rate limited.
- `GET /api/customer/bookings/availability?token|slug&serviceId&date` - available preset slots for a day; rate limited.
- `POST /api/customer/bookings` - table-context booking create; accepts a custom `startMinutes` + `durationMinutes` inside the service's bookable hours; validates table/session ownership.
- `GET /api/customer/bookings?token&phone` - booking lookup; rate limited.
- `POST/GET /api/customer/bookings/public` - slug-based public booking create/lookup; same custom-time validation; rate limited.

Bookable hours are stored on `BookableService` as `openingMinutes` / `closingMinutes` and are edited by restaurant admins at
`/admin/bookings/services/[serviceId]` through `PATCH /api/admin/booking-services/[id]`.

## Admin endpoints (`/api/admin/*`)
Require an authenticated restaurant-admin session; proxy also enforces same-origin for unsafe methods. Every `restaurantId` is taken from the server session, never from the client.

Feature enforcement is centralised in `src/lib/admin-api-guard.ts` and is capability-aware rather than a single coarse family map:

| Route pattern | Required capability |
| --- | --- |
| `/api/admin/menu/categories` with `GET` | catalogue view (`digital_menu` or `menu_management`) |
| `/api/admin/menu/*` mutations and `/api/admin/upload` | catalogue management (`menu_management`) |
| `/api/admin/booking-services/*`, `/api/admin/bookings/*` | `bookings` feature + business booking toggle |
| `/api/admin/tables/occupancy`, `/api/admin/tables/[tableId]/orders`, `/api/admin/sessions/*` | ordering capability (`ordering` / `table_ordering` / `order_management`) |
| `/api/admin/tables*`, `/api/admin/tables/[tableId]/close-session`, `/api/admin/tables/[tableId]/session-charges` | QR tables (`qr_tables`) |
| `/api/admin/orders*`, `/api/admin/order-items*` | ordering capability; order-item kitchen transitions additionally require `kitchen_workflow` |
| settings, notifications, change-password, push | authenticated account operations |

Each guarded handler calls `enforceAdminApiFeature()` before reading or mutating tenant data. Disabled features return `403` with a safe error message. Feature visibility in the UI is not the security boundary.

Includes menu/categories/items/variants, tables, sessions, orders/order-items, bookings, settings, upload, notifications, and booking-service bulk import (`POST /api/admin/booking-services/import`).

## Super-admin endpoints (`/api/super-admin/*`)
Require authenticated super-admin session. Includes restaurants, plans, settings, activity, password reset.

## Error contract
Hardened routes use `src/lib/api.ts`:
- validation errors: `400 { error: "Invalid request", issues: [...] }`
- auth/permission/not-found/conflict/rate-limit: appropriate 4xx with safe `error` message
- unexpected errors: `500 { error: "Internal server error", requestId }` and structured server log with request context.
