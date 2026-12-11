# Deployment

## Current supported targets
- **Vercel** (existing workflow): build with env vars; cron configured by `vercel.json`.
- **Self-hosted Docker + GHCR + reverse proxy** (recommended for controlled server): see `SERVER-SETUP.md`, `CICD-PLAN.md`, `DEPLOYMENT.md`.

## Production checklist
1. Set required env vars (`DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_APP_URL`; plus cron/VAPID/proxy as needed).
2. Run migrations: `npm run db:migrate`.
3. Build: `npm run build`.
4. Start: `npm run start` (or Docker image).
5. Put behind HTTPS reverse proxy; set `TRUST_PROXY=true` when proxy sets `X-Forwarded-*`.
6. Configure cron to call `GET /api/cron/daily-reset` with `Authorization: Bearer $CRON_SECRET` (or Vercel Cron).

## Docker
- `Dockerfile` builds a standalone Next.js image.
- `docker-compose.yml` runs the app image (GHCR) and optional local-db profile.
- `scripts/deploy-server.sh` pulls/releases the configured image tag and runs health checks.

## CI/CD
- `ci.yml`: PR validation (lint/typecheck/test/build/docker build).
- `deploy.yml`: push to dev/main builds, validates, pushes GHCR image, deploys to configured environment.

## Rollback
Re-deploy previous immutable image tag/SHA via deploy workflow or `deploy-server.sh <tag>`. Do not roll back DB schema destructively without a reviewed plan.
