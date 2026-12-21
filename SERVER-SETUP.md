# Home Server Setup (one-time)

This is the manual bootstrap for the GHCR-based pipeline. After this is done,
deployments are performed by `.github/workflows/deploy.yml`; the server only
pulls and runs an image. The deploy script applies committed Prisma migrations
from the pulled image before replacing the running app. Do **not** run `npm ci`,
`npm run build`, or `docker build` on the server.

See `CICD-PLAN.md` for the design and `DEPLOYMENT.md` for nginx/TLS details.

---

## 1. GitHub configuration

### Repository variables (non-secret)

| Name | Value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Public home-server URL, no trailing slash, e.g. `https://menu.example.com` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Existing VAPID public key (same one used on Vercel unless deliberately rotating) |
| `SERVER_APP_DIR` | Optional; defaults to `/srv/menu-saas` |

### Repository secrets

| Name | Value |
|---|---|
| `SERVER_HOST` | Home-server IP or hostname |
| `SERVER_USER` | SSH user allowed to run Docker |
| `SERVER_SSH_KEY` | Private SSH key (key-only auth; no passwords) |
| `SERVER_PORT` | Optional; defaults to `22` |

`GITHUB_TOKEN` is supplied automatically by Actions and is used for pushing to
GHCR — no separate push token is needed.

### Environments

Create two GitHub environments in **Settings → Environments**:

- `home-server-dev` — no reviewers; `dev` pushes deploy automatically.
- `home-server` — add required reviewers; `main` pushes wait for approval.

### GHCR package

- Package: `ghcr.io/amanmahato2579/menu-saas` (lowercase).
- It is created automatically by the first workflow push.
- Set it to **private** and confirm it is linked to this repository.

---

## 2. Server bootstrap

Run these once as root (adjust paths if needed):

```bash
sudo mkdir -p /srv/menu-saas
sudo chmod 700 /srv/menu-saas

# Copy the compose file and initial deployment script from this repo.
# CI refreshes deploy-server.sh before each automated deployment.
sudo cp ./docker-compose.yml /srv/menu-saas/docker-compose.yml
sudo cp ./scripts/deploy-server.sh /srv/menu-saas/deploy-server.sh
sudo chmod +x /srv/menu-saas/deploy-server.sh

# Runtime secrets. Never commit this file.
sudo install -o root -g root -m 600 /dev/null /srv/menu-saas/.env
sudo nano /srv/menu-saas/.env
```

Put these in `/srv/menu-saas/.env` (real values, never in git):

```dotenv
DATABASE_URL=postgresql://...pooler...
DIRECT_URL=postgresql://...direct...
AUTH_SECRET=...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:...
CRON_SECRET=...
```

`NEXTAUTH_SECRET` is accepted as an alias, but prefer `AUTH_SECRET`. The app's
`@prisma/client` uses `DATABASE_URL` at runtime; `DIRECT_URL` is for migrations.

Create the non-secret deploy variables file (CI rewrites it on every deploy):

```bash
sudo install -o root -g root -m 600 /dev/null /srv/menu-saas/deploy.env
printf 'GHCR_OWNER=amanmahato2579\nIMAGE_TAG=sha-REPLACE_ME\n' \
  | sudo tee /srv/menu-saas/deploy.env >/dev/null
sudo chmod 600 /srv/menu-saas/deploy.env
```

Log in to GHCR once with a dedicated **read-only `read:packages` PAT**:

```bash
read -rs GHCR_TOKEN
printf '%s' "$GHCR_TOKEN" \
  | sudo docker login ghcr.io --username '<bot-user>' --password-stdin
unset GHCR_TOKEN
sudo chmod 600 /root/.docker/config.json
```

The credential persists in root's Docker config. Rotate the PAT periodically.

---

## 3. nginx and network

Follow `DEPLOYMENT.md` Steps 9–10 for nginx + Let's Encrypt. The Compose file
binds the app to `127.0.0.1:3000` only, so nginx must proxy to that address.
Do not expose port 3000 or 5432 publicly. Allow SSH only from known IPs.

Verify locally:

```bash
curl -fsS http://127.0.0.1:3000/api/health
docker compose -f /srv/menu-saas/docker-compose.yml ps app
```

`/api/health` returns HTTP 200 with `db: ok`, and 503 when the database is
unreachable.

---

## 4. Cron replacement for Vercel's schedule

`vercel.json` used to call `/api/cron/daily-reset` at `15 19 * * *`. That will
not run off Vercel. Create `/srv/menu-saas/run-daily-reset.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
set -a
# shellcheck disable=SC1091
source /srv/menu-saas/.env
set +a
curl -fsS -H "Authorization: Bearer ${CRON_SECRET}" \
  "https://<your-domain>/api/cron/daily-reset"
```

Then:

```bash
sudo chmod +x /srv/menu-saas/run-daily-reset.sh
(crontab -l 2>/dev/null; echo '15 19 * * * /srv/menu-saas/run-daily-reset.sh') | crontab -
```

---

## 5. Deploy and rollback

A push to `dev` runs lint/typecheck/build, pushes `sha-<commit>` plus `dev` to
GHCR, then calls `deploy-server.sh` over SSH. A push to `main` waits for
approval in the `home-server` environment.

Manual redeploy or rollback with a known tag:

```bash
cd /srv/menu-saas
sudo bash ./deploy-server.sh sha-abc1234
```

You can also use **Actions → Deploy to home server → Run workflow** and enter
an existing `image_tag`; that skips the build and deploys that tag directly.

The script:

1. exports `.env` and `deploy.env` into the shell,
2. validates the Compose file,
3. pulls the selected app image,
4. runs `prisma migrate deploy` from that image using the server's runtime database credentials,
5. stops if migrations fail; it never falls back to `db push` or marks migrations as applied,
6. replaces the app container and polls `/api/health` (30 attempts × 2s),
7. prunes dangling images while keeping tagged ones for rollback.

---

## 6. Database migrations

Every release applies committed migrations before replacing the running app.
Review the migration SQL and take a database backup before approving a
production deployment. If a migration fails, the new app is not started and the
existing app remains running. Resolve the migration issue explicitly; do not
use `db push` or `prisma migrate resolve` to bypass it.

```bash
npm run db:migrate        # for a deliberate manual migration from a trusted machine
```

The Vercel build also runs `prisma migrate deploy` through
`scripts/prepare-db.mjs`; that script now fails closed and never runs
`prisma db push --accept-data-loss` or marks migrations as applied.

---

## 7. If the server is ARM64

CI builds on `linux/amd64` by default. If the home server is ARM64, set the
buildx `platforms` input to `linux/amd64,linux/arm64` in `deploy.yml` and confirm
Prisma generates the matching engine (add the appropriate `binaryTargets` to
`prisma/schema.prisma` if needed). Verify with `docker image inspect` before
the first deploy.
