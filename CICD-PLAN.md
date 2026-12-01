# CI/CD Plan — Build to GHCR, Deploy to the Home Server

> **Status:** ✅ **Phase 1 — Done (repository-side implementation complete).**
> GHCR/server bootstrap, first deploy, and rollback test are deferred to the
> next session.
>
> Verification completed locally: `npm run lint`, `npm run typecheck`, and
> `npm run build` pass; `.next/standalone/server.js` is emitted; workflow YAML
> and `docker compose config` parse cleanly; `deploy-server.sh` passes `bash -n`.
> A full local `docker build` was attempted but hit a registry `ECONNRESET`
> during `npm ci` (local network); npm retry/timeouts were added and the build
> will be exercised on GitHub runners on the next push.
>
> Last updated: 2026-11-26

## Implementation notes (Phase 1)

Defaults applied where the §4 decisions were not supplied:

- `dev` pushes deploy automatically; `main` pushes require approval through the
  `home-server` GitHub environment (`home-server-dev` has no reviewers).
- The database stays on Supabase. The deploy job never runs migrations.
- GHCR package is assumed private at `ghcr.io/amanmahato2579/menu-saas`.
- Public build values come from repository variables/secrets; runtime secrets
  come from the server's `0600` `.env`. Nothing secret is baked into the image.

Files added or changed in this phase:

- `next.config.ts` — `output: "standalone"`
- `Dockerfile` — 3-stage build, Node 22 Alpine, Prisma engine, healthcheck
- `.dockerignore` / `.gitignore` — exclude logs, pid, `.vercel`, coverage
- `package.json` — added `typecheck`
- `docker-compose.yml` — GHCR `image:`-based app service; Postgres moved to an opt-in `local-db` profile
- `.github/workflows/ci.yml` — PR validation, no push
- `.github/workflows/deploy.yml` — build/push + SSH deploy + manual tag dispatch
- `scripts/deploy-server.sh` — server-side pull/run/health/rollback helper
- `.env.example` — build-time vs runtime vs deploy variables
- `SERVER-SETUP.md` — one-time GitHub, GHCR, server, nginx, and cron checklist
- `dev-server.log` / `.dev-srv.pid` — untracked (files left on disk)

Deferred to the next session: create the GHCR package and set it private, add
GitHub secrets/variables/environments, run `SERVER-SETUP.md` on the server,
set nginx/TLS, rehome the cron, perform the first deploy, and test rollback.
`DEPLOYMENT.md` should be updated to point at this flow after the first
successful deploy.

---

## 1. Goal and scope

Move the app from a Vercel-managed deployment to a self-managed pipeline:

1. GitHub Actions validates the code and builds a production Docker image.
2. The image is pushed to **GitHub Container Registry (GHCR)** under this repo.
3. The home server pulls that exact image and restarts the app container.
4. Rollback = redeploy a previous image tag.
5. Later: add load testing against the home-server deployment.

**In scope for phase 1:** repo packaging, GHCR setup, GitHub Actions workflows, server-side pull/run, health check, rollback, and documenting migrations/secrets.

**Out of scope for phase 1:** load tests, multi-instance/HA, Kubernetes, blue-green traffic shifting, moving the database, and decrypting/rotating any existing secrets.

---

## 2. What we found in this repo

| Area | Finding | Impact on the plan |
|---|---|---|
| Framework | Next.js `16.3.3`, React `19.2.8`, npm + `package-lock.json` (`lockfileVersion: 3`) | Pin Node **22** in CI and Docker; use `npm ci` everywhere |
| Package scripts | `build` = `prisma generate && next build`; `lint` = `eslint`; `start` = `next start` | Reuse `npm run build`; add `typecheck` (`npx tsc --noEmit`) as a new script |
| Tests | **No `test` script, no test framework.** `README.md` mentions `npm test` but it does not exist | CI gate is lint + typecheck + build + manual smoke; add real tests later |
| Docker | No `Dockerfile`. A draft exists in `DEPLOYMENT.md:127-174` | Promote that draft into a real `Dockerfile` (with fixes below) |
| `next.config.ts` | Has security headers, **does not set `output: "standalone"`** | Must add it: the draft Dockerfile copies `.next/standalone` and will fail without it |
| `.dockerignore` | Already excludes `node_modules`, `.next`, `.git`, `*.tsbuildinfo`, `.env*` | Good; extend with logs/pid files (see §4.1) |
| Compose | `docker-compose.yml` only has `postgres`. `DEPLOYMENT.md:358-428` drafts `app`/`migrate`/`seed` | Replace with a GHCR `image:`-based app service; keep DB service only if DB moves to the server |
| Vercel | `vercel.json` sets a build command with `scripts/prepare-db.mjs` and a cron at `15 19 * * *` | `prepare-db.mjs` is Vercel-specific and uses `--accept-data-loss`; **do not copy it into the new pipeline**. The cron must be rehomed (§7.3) |
| Database | PostgreSQL via Prisma; 3 migrations; seed script; current production uses Supabase | Migrations stay a deliberate, gated step — not an automatic side effect of every deploy |
| Runtime secrets | `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET` / `NEXTAUTH_SECRET`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`; public: `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Split build-time vs runtime env (§6) |
| Health endpoint | `GET /api/health` returns DB status and 503 on failure | Use it as the post-deploy smoke check and container healthcheck |
| Git | `origin = github.com/AmanMahato2579/menu-saas.git`; working branch `dev`; clean tree | GHCR package name will be `ghcr.io/amanmahato2579/menu-saas` (lowercase) |
| Housekeeping | `dev-server.log` and `.dev-srv.pid` are tracked in git | Remove from git and add to `.gitignore`/`.dockerignore` during repo prep |

Reference docs already in the repo: `README.md`, `DEPLOYMENT.md` (existing self-hosted runbook), and the bundled Next.js guides at `node_modules/next/dist/docs/01-app/02-guides/self-hosting.md` and `.../03-api-reference/05-config/01-next-config-js/output.md`.

---

## 3. Target architecture

```mermaid
flowchart LR
    A[Developer pushes to dev/main] --> B[GitHub Actions: CI]
    B -->|lint + typecheck + build| C[docker build]
    C -->|push immutable SHA tag| D[(GHCR<br/>ghcr.io/amanmahato2579/menu-saas)]
    D -->|deploy job over SSH| E[Home server]
    E -->|docker compose pull app| F[App container :3000]
    G[nginx + TLS] --> F
    F --> H[(PostgreSQL<br/>Supabase now, server later)]
    E -->|GET /api/health| I[Smoke check]
```

**Key principle:** the image is built **once** in CI and promoted by tag. The server never runs `npm ci`, `npm run build`, or `docker build`. This keeps deploys fast, reproducible, and independent of the laptop's state.

---

## 4. Decisions to confirm before implementation

These are the only inputs needed from the team before we start writing files:

1. **Trigger branch.** Recommendation: pushes to `dev` deploy automatically to the home server; pushes to `main` build/push the image but require manual approval before deploy. Both branches can be changed later.
2. **Public hostname.** `NEXT_PUBLIC_APP_URL` is baked into the client bundle and QR links. Confirm the home-server domain (e.g. `https://menu.example.com`) before building the first image. Do **not** reuse the Vercel URL.
3. **Database location.** Keep Supabase (recommended for phase 1) or move the existing `postgres` container on the server? This decides whether migrations run from CI or on the server.
4. **GHCR visibility.** Private package (recommended) requires a read-only token on the server. Public package removes that step but exposes the image name/contents.
5. **Server access.** SSH host, user, port, and an SSH **key** (not a password). Confirm whether the user can run Docker directly or needs `sudo`.
6. **Cron.** Move the `daily-reset` schedule to a host cron/systemd timer, or accept that it stops when leaving Vercel (§7.3).

---

## 5. Phase 1 — Repository preparation (one-time) ✅ implemented

Files to add or modify:

| File | Action |
|---|---|
| `next.config.ts` | Add `output: "standalone"` (required by the Dockerfile). Keep existing headers. Optionally set `deploymentId: process.env.GIT_SHA` later for version-skew protection — unnecessary for a single instance now |
| `Dockerfile` | Create from the `DEPLOYMENT.md` draft with the adjustments in §5.1 |
| `.dockerignore` | Add `dev-server.log`, `.dev-srv.pid`, `npm-debug.log*`, `.vercel`, `coverage`, `docs/` if not needed in image |
| `.gitignore` | Add the tracked runtime artifacts `dev-server.log` and `.dev-srv.pid`, then `git rm --cached` them |
| `package.json` | Add `"typecheck": "tsc --noEmit"`; optionally `"test": "..."` once a runner exists |
| `docker-compose.yml` | Change the app service from `build:` to `image: ghcr.io/${GHCR_OWNER}/menu-saas:${IMAGE_TAG}`; keep postgres only if the DB moves to the server |
| `.github/workflows/ci.yml` | PR validation (§8.1) |
| `.github/workflows/deploy.yml` | Build/push/deploy (§8.2) |
| `.env.example` | Add `IMAGE_TAG`, `GHCR_OWNER`, `CRON_SECRET` comments so server operators know what belongs where |
| `CICD-PLAN.md` | This document |

### 5.1 Dockerfile design

Use the existing 3-stage draft (`deps` → `builder` → `runner`) with these corrections:

- Base image: `node:22-alpine`; add `libc6-compat` in `deps` and `builder` as needed by Prisma engines.
- `RUN npm ci` (never `npm install`) so CI and local builds resolve identically.
- Build args (values come from GitHub Actions, never from `.env` files in the image):
  - `NEXT_PUBLIC_APP_URL`
  - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
  - placeholder `DATABASE_URL` / `DIRECT_URL` so `prisma generate` and `next build` can resolve config — no real connection occurs at build time.
- `npm run build` already runs `prisma generate`; do not duplicate it.
- Runner stage copies `.next/standalone`, `.next/static`, `public`, and Prisma engine packages, runs as uid 1001, sets `PORT=3000`, `HOSTNAME=0.0.0.0`, and `CMD ["node", "server.js"]`.
- Add a `HEALTHCHECK` using `wget`/`curl` against `http://127.0.0.1:3000/api/health`, or rely on compose healthcheck (§9.2). One source of truth is preferable.
- Keep `.env*` out of the image via `.dockerignore`; all real secrets are injected at runtime.
- Caveat: `src/app/layout.tsx` uses `next/font/google`, so the build needs internet access. GitHub-hosted runners satisfy this; if we ever build offline, switch to a local font.
- Caveat: native/Prisma files can be missed by output tracing. If the first container fails with a missing engine/binary, add `outputFileTracingIncludes` for `node_modules/.prisma/**` and `node_modules/@prisma/**` per the bundled `output.md` guide.

Per the Next.js 16 self-hosting guide, `output: "standalone"` produces `.next/standalone/server.js`, which serves `public/` and `.next/static/` once copied into place. A reverse proxy (nginx, already documented in `DEPLOYMENT.md`) remains recommended.

---

## 6. Environment variable strategy

| Variable | Build-time arg | Runtime env on server | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_APP_URL` | ✅ | — | Inlined into JS; QR links depend on it. Changing it requires a rebuild |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | ✅ | — | Inlined into JS for push subscriptions |
| `DATABASE_URL` | placeholder only | ✅ real value | Prisma client uses this at runtime |
| `DIRECT_URL` | placeholder only | ✅ real value | Used for migrations/direct connections |
| `AUTH_SECRET` / `NEXTAUTH_SECRET` | — | ✅ | NextAuth; keep one canonical name going forward |
| `VAPID_PRIVATE_KEY` | — | ✅ | Never in the image |
| `VAPID_SUBJECT` | — | ✅ | e.g. `mailto:...` |
| `CRON_SECRET` | — | ✅ | Bearer token for `/api/cron/daily-reset` |
| `PORT`, `HOSTNAME` | — | ✅ default | `3000` / `0.0.0.0` in the container |
| `IMAGE_TAG`, `GHCR_OWNER` | — | ✅ | Used by `docker compose` on the server only |

Secret storage:

- **GitHub repo secrets:** `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`, `SERVER_PORT` (if non-22), `GHCR_OWNER`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`. Build args containing public values are fine; the VAPID *private* key is never a build arg.
- **GitHub environment:** `home-server`, with required reviewers on `main` deploys (no reviewers needed on `dev` if we want fast iteration).
- **Server:** `/srv/menu-saas/.env` (or `~/app/.env`), owner `root:root`, mode `0600`, containing only runtime values. Compose reads it through `env_file`. It must never be committed.
- **GHCR auth on the server:** log in once with a dedicated read-only PAT via `docker login ghcr.io --username <bot> --password-stdin`; the credential lives in root's Docker config with `0600` perms. The CI deploy job then only needs SSH, not the registry token. Rotate the PAT periodically.

`GITHUB_TOKEN` with `packages: write` is enough for the CI job to push. No PAT is needed for pushing.

---

## 7. Deployment mechanics

### 7.1 GHCR setup (one-time)

1. Confirm the owner: personal account `AmanMahato2579` or a GitHub org. Package URL: `ghcr.io/<owner>/menu-saas`.
2. The first push from Actions creates the package automatically.
3. Set package visibility to **private**; link it to this repository so `GITHUB_TOKEN` has write access.
4. Create a fine-grained PAT with only `read:packages` for the server; store it as a root-owned secret on the server (§6).
5. Optionally enable tag protection / immutable tags for release tags.

### 7.2 Image tagging

Push these tags in one `docker build` step:

- `ghcr.io/<owner>/menu-saas:sha-<short-sha>` — **immutable**, the tag we actually deploy and roll back to
- `ghcr.io/<owner>/menu-saas:dev` or `:main` — mutable branch pointer, convenience only
- `ghcr.io/<owner>/menu-saas:latest` — only on `main`, optional

Compose on the server uses `${IMAGE_TAG}` and the deploy job writes `sha-<short-sha>` to `/srv/menu-saas/.env`. Never deploy a mutable tag: a rollback must be deterministic.

### 7.3 Server preparation (one-time)

1. Install Docker Engine + Compose plugin; ensure the deploy user can run `docker compose`.
2. Create `/srv/menu-saas` containing `docker-compose.yml` and the `0600` `.env`. Copy is manual/out-of-band — not part of the repo.
3. Put nginx in front on 443 with TLS (follow `DEPLOYMENT.md` Steps 9–10). Bind the app to `127.0.0.1:3000` only.
4. Open only ports 80/443 (and SSH from known IPs). Do not expose 3000 or 5432 publicly.
5. Verify `curl -fsS http://127.0.0.1:3000/api/health` after the first deploy.
6. Migrate/seed the database once if needed (§8). Do **not** seed a production DB blindly.
7. Rehome the Vercel cron. Options:
   - host crontab: `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<domain>/api/cron/daily-reset` at `15 19 * * *`, or
   - `docker exec` running `npm run daily-reset` inside a builder image / a small sidecar cron container.
   Pick one and document the chosen command in the runbook.

### 7.4 Deploy sequence (every push)

```text
CI job                          Deploy job (environment: home-server)
────────                        ───────────────────────────────────────
checkout
setup-node 22 + npm cache
npm ci
npm run lint
npm run typecheck
npm run build  (with public build args)
docker build / push by SHA
                        ────►  ssh <user>@<host>
                               cd /srv/menu-saas
                               write IMAGE_TAG=<sha-tag> to .env
                               docker compose pull app
                               docker compose up -d --no-deps app
                               wait for /api/health (retry ~30s)
                               docker image prune -f (keep last N tags)
```

Rollback is the same flow with a previous `sha-<sha>` value, exposed as `workflow_dispatch` with an `image_tag` input. Keep at least the last 5 tagged images available in GHCR and in the server's local cache.

Concurrency: `concurrency: { group: deploy-home-server, cancel-in-progress: false }` so two pushes cannot race on the same container.

---

## 8. GitHub Actions workflow outline

Illustrative structure only — no workflow files are created in this step.

### 8.1 `.github/workflows/ci.yml` (pull requests)

- Triggers: `pull_request` against `dev`/`main`.
- Steps: checkout → `actions/setup-node@v4` with `node-version: 22` and `cache: npm` → `npm ci` → `npm run lint` → `npm run typecheck` → `npm run build` with dummy DB URLs and test public values → `docker build` **without** push (validates Docker layer caching too).
- Cache `.next/cache` between builds per the bundled `ci-build-caching.md` guide, keyed on `package-lock.json` plus source hashes.

### 8.2 `.github/workflows/deploy.yml` (push to dev/main)

- Triggers: `push` to `dev`/`main`; `workflow_dispatch` with `image_tag` for manual redeploy/rollback.
- Permissions: `contents: read`, `packages: write`.
- Job `build-push`:
  - same checks as CI (fail fast before pushing anything)
  - `docker/login-action@v3` with `GITHUB_TOKEN` → `ghcr.io`
  - `docker/metadata-action@v5` for tags (`type=sha`, `type=ref,event=branch`)
  - `docker/build-push-action@v6` with `context: .`, `push: true`, `build-args` from repo variables/secrets, and GHA cache (`type=gha`)
- Job `deploy`:
  - `needs: build-push`
  - `environment: home-server` (approval gate on `main`)
  - SSH via `appleboy/ssh-action` or plain `ssh` with the key from secrets; run the sequence in §7.4
  - post-deploy `curl` health check; fail the workflow if it stays 503
  - no DB migration by default (§9)

---

## 9. Database migrations and data safety

This is the riskiest part of leaving Vercel, so it gets its own explicit policy.

1. **Phase 1 default: no automatic migrations.** The deploy job only pulls and runs the image. If a PR includes a Prisma migration, the deployer runs it manually after review:
   ```bash
   # from a trusted machine with the DB secrets in the environment
   npm ci
   npm run db:migrate       # prisma migrate deploy
   ```
2. **Optional phase 2:** add a separate `workflow_dispatch` job `migrate.yml` guarded by the `home-server` environment, which checks out the code and runs `npm run db:migrate` with `DATABASE_URL`/`DIRECT_URL` from GitHub secrets. It must never run automatically on every push.
3. **Do not use `scripts/prepare-db.mjs`** in this pipeline: it falls back to `prisma db push --skip-generate --accept-data-loss`, which can drop columns. It exists for Vercel's build-time constraints.
4. Take a backup before any migration. Existing `scripts/backup-db.mjs` / `restore-db.mjs` can be reused; if the DB stays on Supabase, use their snapshot/export path instead.
5. Seed (`npx prisma db seed`) only on a fresh database, never on live tenant data — it creates plans and demo records.
6. If we later move Postgres into the home server, adapt the `migrate` service from `DEPLOYMENT.md:400-411` to use a builder-stage image tag (e.g. `sha-<sha>-migrate`) because the standalone runner image does not contain the Prisma CLI.

---

## 10. Verification and rollback

**Post-deploy checks (automated):**

- `GET /api/health` → 200 with `db: ok` (it returns 503 on DB failure).
- HTTP 200 on `/login` and one known `/r/<slug>` route using a seeded slug supplied via a non-secret repo variable.
- Container is running: `docker compose ps app` shows `Up` and no restart loop.
- Image digest in the container equals the digest produced by the build job (log it in both jobs).

**Manual smoke test (after the first deploy):** run `node scripts/e2e-smoke.mjs` with `E2E_*` variables from §4 of the repo scan; it needs seeded demo data. This is a validation tool, not a CI gate yet.

**Rollback:**

1. Run `workflow_dispatch` with the previous `sha-<sha>` tag, or on the server set `IMAGE_TAG` back and `docker compose pull app && docker compose up -d --no-deps app`.
2. If the schema was also migrated, roll back the migration separately from a backup — image rollback alone does not revert data changes.
3. Record the incident (tag, commit, reason) in the deploy log.

**Failure handling:** the deploy job fails if the health check never passes; it does not automatically roll back in phase 1. Keep the previous container image cached so a human can roll back in seconds.

---

## 11. Later phase — load testing (not now)

Once the home-server deployment is stable:

1. Add `k6` (or Artillery) scripts under `tests/load/` with scenarios for `/login`, `/r/:slug`, and order creation against a dedicated test tenant.
2. Run in a separate workflow (`workflow_dispatch` only), pointed at a staging deployment or a maintained window — never against live customer data.
3. Define SLOs first: e.g. p95 < 500 ms on menu reads, error rate < 1%, and DB connections under the pooler limit. Note `src/lib/prisma.ts` sets `connection_limit=1` for Supabase pooler URLs; that setting must be reviewed before load testing.
4. Collect container CPU/RAM, nginx access logs, and `/api/health` during the run. An old laptop will have a hard ceiling — establish it before promising capacity.
5. Only after load results justify it: consider a second instance, shared cache, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` (set at build time), `deploymentId`, and a shared cache handler per the Next.js 16 self-hosting guide.

---

## 12. Known risks / open items

| Risk | Mitigation |
|---|---|
| Build-time public env differs from current Vercel values → wrong QR URLs | Confirm the home-server domain in §4 before the first image build; bake it as a build arg |
| `src/lib/push.ts` validates the VAPID keypair at module load and breaks builds with a fake public key | CI keeps `VAPID_PRIVATE_KEY` empty during build and uses a syntactically valid throwaway public key; the real private key stays on the server |
| `output: "standalone"` is missing today | Add it in phase 1; verify `.next/standalone/server.js` exists after `npm run build` |
| Prisma engine missing from standalone output | Check the runner image with a real DB connection; add `outputFileTracingIncludes` if needed |
| Migrations applied accidentally | Gated manual workflow; never run `prepare-db.mjs` |
| Secrets leaking into image | `.dockerignore` already blocks `.env*`; keep runtime env in `0600` server file |
| Tracked `dev-server.log` / `.dev-srv.pid` | Remove from git in phase 1 |
| No automated tests | Add lint + typecheck now; introduce Vitest/Playwright later |
| Vercel cron stops working | Rehome `/api/cron/daily-reset` as in §7.3 |
| SSH as a single point of failure | Key-only auth, restricted user, firewall, documented break-glass access |
| `latest` tag used as deploy target → non-deterministic rollback | Deploy immutable `sha-*` tags only |

---

## 13. Acceptance criteria for phase 1

### Repository work — done ✅

- [x] `output: "standalone"` added; `npm run build` emits `.next/standalone/server.js`.
- [x] `Dockerfile` created with build args, Prisma engine, and healthcheck (local build attempt was blocked by registry `ECONNRESET`, not by Dockerfile syntax).
- [x] `ci.yml` and `deploy.yml` written with lint/typecheck/build, GHCR push, SSH deploy, and manual tag dispatch.
- [x] `scripts/deploy-server.sh` created and syntax-checked.
- [x] Workflow YAML and `docker compose config` validate.
- [x] Runtime secrets exist only in the documented server `.env` / GitHub secrets; `.env*` stays out of the image.
- [x] Migration and cron responsibilities are documented and intentionally manual.
- [x] Tracked runtime logs/pid file untracked and ignored.

### Live verification — pending next session

- [ ] GHCR package exists, is linked to this repo, and CI pushes `sha-*` tags.
- [ ] Full Docker image build succeeds on GitHub runners; container serves `/api/health` = 200.
- [ ] Push to `dev` deploys to the home server automatically; push to `main` requires approval.
- [ ] Server runs the image pulled from GHCR and never builds locally.
- [ ] A rollback by `workflow_dispatch` with a previous tag succeeds.
- [ ] Open decisions in §4 are answered and recorded in `SERVER-SETUP.md`.

---

## 14. Suggested implementation order

1. Answer §4 decisions.
2. Repo prep (§5): standalone config, Dockerfile, ignores, typecheck script. ✅
3. Local Docker validation against a test DB (or Supabase staging URL held locally). ⏳ blocked locally by registry network; will run on GitHub runners
4. GHCR setup (§7.1) + server prep (§7.3). ⏳ tomorrow
5. Write `ci.yml` and `deploy.yml` from §8. ✅
6. First deploy from `dev`; verify with §10.
7. Test rollback.
8. Update `DEPLOYMENT.md` with the GHCR-based flow and deprecate its build-on-server instructions.
9. Only then start the load-testing phase (§11).
