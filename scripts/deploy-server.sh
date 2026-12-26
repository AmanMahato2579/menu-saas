#!/usr/bin/env bash
# Run on the home server after CI has pushed a new image to GHCR.
#
# Usage:
#   ./deploy-server.sh                 # use IMAGE_TAG from deploy.env
#   ./deploy-server.sh sha-abc1234     # roll back / deploy a specific tag
#
# Expected files in the app directory:
#   docker-compose.yml  (from this repo)
#   .env                (runtime secrets, mode 0600)
#   deploy.env          (GHCR_OWNER + IMAGE_TAG, written by CI)
#
# This script never builds an image on the server.

set -euo pipefail

APP_DIR="${APP_DIR:-/srv/menu-saas}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
MAX_ATTEMPTS="${HEALTH_MAX_ATTEMPTS:-30}"

cd "$APP_DIR"

for file in .env deploy.env docker-compose.yml; do
  if [[ ! -f "$file" ]]; then
    echo "Missing $APP_DIR/$file" >&2
    exit 1
  fi
done

# Export both files so Compose can interpolate ${GHCR_OWNER} and ${IMAGE_TAG}
# in the image name. Secrets stay in .env and are not passed as arguments.
set -a
# shellcheck disable=SC1091
source .env
# shellcheck disable=SC1091
source deploy.env
set +a

# Optional explicit tag overrides deploy.env (useful for rollback).
if [[ $# -ge 1 && -n "${1:-}" ]]; then
  export IMAGE_TAG="$1"
fi
if [[ $# -ge 2 && -n "${2:-}" ]]; then
  export GHCR_OWNER="$2"
fi

: "${IMAGE_TAG:?IMAGE_TAG must be set in deploy.env}"
: "${GHCR_OWNER:?GHCR_OWNER must be set in deploy.env}"

# Supabase's direct DB host (db.*.supabase.co:5432) is IPv6-only and unreliable
# from Docker bridges. Use Supabase's IPv4 session pooler (same host as
# DATABASE_URL, port 5432 instead of transaction pooler's 6543) for migrations.
MIGRATE_DIRECT_URL="${DIRECT_URL:-}"
if [[ "${DATABASE_URL:-}" == *":6543/"* ]]; then
  MIGRATE_DIRECT_URL="${DATABASE_URL/:6543/:5432}"
fi

docker compose config --quiet
docker compose pull app
echo "Applying committed Prisma migrations before replacing the running app"
docker compose run --rm --no-deps --name menu-saas-migrate \
  -e "DIRECT_URL=${MIGRATE_DIRECT_URL}" \
  --entrypoint node app \
  node_modules/prisma/build/index.js migrate deploy
docker compose up -d --no-deps app

health_ok() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS "$HEALTH_URL" >/dev/null 2>&1
  else
    wget -q -O - "$HEALTH_URL" >/dev/null 2>&1
  fi
}

for ((attempt = 1; attempt <= MAX_ATTEMPTS; attempt++)); do
  if health_ok; then
    echo "Deployed ghcr.io/${GHCR_OWNER}/menu-saas:${IMAGE_TAG} — health OK"
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 2
done

echo "Health check failed after ${MAX_ATTEMPTS} attempts. Recent app logs:" >&2
docker compose logs --tail=100 app >&2
exit 1
