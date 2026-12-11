# Environment Variables

See `.env.example` for the template. Never commit real secrets.

## Required
- `DATABASE_URL` - PostgreSQL connection string (Prisma runtime; Supabase pooler or direct Postgres).
- `AUTH_SECRET` (or legacy `NEXTAUTH_SECRET`) - NextAuth/JWT signing secret. Required in production.

## Recommended / feature-specific
- `DIRECT_URL` - Direct Postgres URL for migrations/tooling when using a pooler.
- `NEXT_PUBLIC_APP_URL` - Public app origin (no trailing slash), used for QR/menu links.
- `CRON_SECRET` - Bearer token protecting `GET /api/cron/daily-reset` for non-Vercel schedulers.
- `TRUST_PROXY` - `true` when behind a trusted reverse proxy so rate limiting uses forwarded client IP headers.
- `LOG_LEVEL` - `debug|info|warn|error` (default `info`).

## Push notifications (optional)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- `VAPID_PRIVATE_KEY`
- `VAPID_SUBJECT` (e.g. `mailto:admin@example.com`)

## Deployment split
- **Build-time (GitHub Actions / Vercel build)**: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` are inlined into client bundles.
- **Runtime (server/.env)**: DB/auth/cron/VAPID private secrets. See `SERVER-SETUP.md` and `DEPLOYMENT.md`.

## Validation
`src/instrumentation.ts` validates env on Node.js server startup via `src/lib/env.ts`. Production fails fast when `AUTH_SECRET` is missing; missing optional values log warnings.
