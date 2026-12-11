# Operations

## Health checks
- `GET /api/health` - liveness/readiness-style DB probe. Use for container/proxy health checks.

## Logs
- Structured JSON logs via `src/lib/logger.ts`.
- `LOG_LEVEL` controls verbosity (`debug|info|warn|error`).
- Unhandled request errors are captured by `src/instrumentation.ts` (`onRequestError`).
- API routes return request IDs on handled errors for correlation.

## Scheduled jobs
- `GET /api/cron/daily-reset` runs daily reset logic.
- Protect with Vercel cron platform header or `CRON_SECRET` bearer token.

## Backups / restore
- Scripts: `npm run db:backup`, `npm run db:restore` (see `scripts/backup-db.mjs`, `scripts/restore-db.mjs`).
- Verify backup/restore in staging before relying on it for production.

## Incident basics
- Check app logs and health endpoint.
- Confirm DB connectivity and migration state (`npx prisma migrate status`).
- Confirm env vars (`AUTH_SECRET`, `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, `TRUST_PROXY`).
- For bad deploy, roll back to previous image tag.

## Security operations
- Rotate secrets if leaked.
- Review admin/super-admin activity logs for sensitive actions.
- Keep dependencies patched (especially Next.js/auth/db tooling).
