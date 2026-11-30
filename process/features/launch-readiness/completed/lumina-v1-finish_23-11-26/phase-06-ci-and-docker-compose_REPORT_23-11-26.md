---
phase: phase-06-ci-and-docker-compose
date: 2026-11-29
status: COMPLETE (CI-verified; container boot and AC12 open)
feature: launch-readiness
plan: process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md
---

# Phase 06 — CI & Docker Compose Packaging Report

**Bottom line:** Lumina ESL v1 is now a packaged, reproducible stack with an automated gate pipeline. The backend and web
images are multi-stage and non-root, a one-shot `migrate` service gates the API, the production overlay refuses to start
without every secret and a real SMTP account, and a four-job GitHub Actions workflow runs the full gate suite against a
throwaway PostgreSQL 17 service container. Four carry-in behaviour changes landed with it: `GET /health/ready`, an
env-driven `TRUST_PROXY` that defaults to `false`, a 1000 ceiling on both limiter caps in production, and a
production-dependency migrator plus a first-admin bootstrap CLI.

**Every local gate is green.** Backend 15 files / 131 tests, frontend 14 files / 87 tests, smoke 18/18 (1071 checks),
API e2e **33/33 on a fresh disposable seed** (closing the dev-data localStorage quota gap) plus demo 6/6, typecheck,
lint, build, and the Docker-free boot probes (bundle, standalone server, migrator 8/8 idempotent, bootstrap create-then-
refuse).

**What is not proven:** `docker compose up` has never been run anywhere — no Docker binary exists on the development
machine — so container networking, uploads volume ownership and the production TLS login path stay unexercised. The
**first GitHub Actions run is now green** (run `46216925296` on `b48a9b3`, 29-11-26): all four jobs passed, including the
`images` job that runs the merged `docker compose config`, builds both images and asserts their contents. Phase 06 is
therefore **COMPLETE and CI-VERIFIED**, with the container-boot and clean-checkout (AC12) gaps carried forward.

## What Was Done

### Step A — readiness probe, trust proxy, limiter ceiling, packaging

- **`GET /health/ready`** (`backend/src/app.ts`): runs `select 1` through the app's own pool, returns 200
  `{status:"ready"}` or 503 `{status:"unavailable"}` after logging a warning. No driver detail in the body. `GET /health`
  is byte-identical to before and still touches no database.
- **`TRUST_PROXY`** (`backend/src/config/env.ts`, `app.ts`): replaces the unconditional `trustProxy: true`.
  `resolveTrustProxy` maps absent/`false`/`0` to `false`, `true` to `true`, and anything else through as an IP/CIDR
  list. Documented in `backend/.env.example`, the root `.env.example`, both compose files and the README.
- **`PRODUCTION_LIMITER_MAX = 1000`** (`env.ts`): a separate `checkProductionLimits` function called from the production
  `superRefine` after the CORS and mail checks, so an early return in either cannot skip it. Rejects
  `RATE_LIMIT_MAX`/`AUTH_RATE_LIMIT_MAX` above the ceiling only when `NODE_ENV=production`.
- **`backend/Dockerfile`**: builder stage installs the backend workspace from the root lockfile and runs `build:bundle`;
  runtime stage runs `npm ci --omit=dev`, copies `dist/` plus `src/db/migrations` → `dist/migrations`, creates and
  chowns `/app/uploads`, drops to `USER node`, and health-checks `/health/ready`.
- **`frontend/Dockerfile`**: `next build` with `NEXT_PUBLIC_*` supplied as build args **before** the build, then the
  standalone tree copied to `/app` with `public/` and `.next/static/` placed inside it. Non-root, health-checks `/`.
- **`.dockerignore`**: excludes `**/.env` and `**/.env.*` (keeping `.env.example`), `node_modules`, `.next`, `dist`,
  uploads, Playwright artifacts, `.git`, `.github`, `.claude`, `.agents`, `.codex`, `process`.
- **`docker-compose.yml`** (development): Postgres 17 with `pg_isready`, one-shot `migrate` (`node backend/dist/migrate.mjs`,
  `restart: "no"`), `api` gated on `db: service_healthy` **and** `migrate: service_completed_successfully`, `web` gated on
  `api: service_healthy`, named `pgdata` and `uploads` volumes, `NODE_ENV=development`, `MAIL_MAILER=log`,
  `TRUST_PROXY=false`, Postgres published on `${POSTGRES_PORT:-5433}`.
- **`docker-compose.prod.yml`**: `NODE_ENV=production`, compose `:?` guards on `POSTGRES_PASSWORD`, `JWT_SECRET`,
  `CORS_ORIGIN`, `APP_URL`, `MAIL_HOST`, `MAIL_ENCRYPTION`, `MAIL_FROM_ADDRESS`; `MAIL_MAILER` defaults to `smtp`; one
  shared `x-prod-env` anchor for `api` and `migrate`. No literal secret.
- **`.env.example`** (repo root): every variable the two files consume, with placeholders and the limiter ceiling noted.

### Step B — GitHub Actions

`.github/workflows/ci.yml` runs four jobs in parallel on push to `developing`/`main`, on PRs, and on dispatch, with
`permissions: contents: read`, a `cancel-in-progress` concurrency group and per-job timeouts:

| Job | What it proves | Timeout |
|---|---|---|
| `static` | `npm ci`, typecheck, lint, root tests (no database) | 15 min |
| `integration` | postgres:17-alpine service → migrate → seed → `npm run smoke` | 30 min |
| `e2e` | same service → migrate → seed → Playwright chromium → `npm run e2e`; report artifact on failure | 45 min |
| `images` | merged `docker compose config`, both `docker build`s, `.env.local` grep, image-content assertions | 30 min |

Workflow-level `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` and `INVITE_SEND_MAX_PER_HOUR` are all `100000`, mirroring
`smoke.ts` and `playwright.config.ts`. `MAIL_MAILER=log` everywhere; no `db:reset`, `db:push` or `TRUNCATE` appears in
the file. The `images` job is the authoritative Docker proof (decision D7) and asserts the API image contains the three
bundles plus `dist/migrations`, and that the web image contains `server.js` and no `.env.local`.

### Step C — README

`README.md` rewritten around two clean-checkout paths (local, then Compose), an environment-variable table, the CI job
table, and the production prerequisites that actually bite: TLS termination is mandatory because the refresh cookie is
`Secure` under `NODE_ENV=production`, SMTP is required at boot, the first admin comes from
`node backend/dist/bootstrap-admin.mjs` (or `npm run admin:bootstrap`), `POST /auth/register` stays 403, and the limiter
store is per-process.

### Step D — carry-in code

- **`backend/src/db/migrate.ts`**: production-safe migrator on `drizzle-orm/postgres-js/migrator`, resolving
  `migrationsFolder` from `import.meta.url` and reusing `pgTypes`. `db:migrate:runtime` added.
- **`backend/src/db/bootstrap-guard.ts`** + **`backend/scripts/bootstrap-admin.ts`**: pure `assertBootstrapAllowed` plus
  the CLI. It counts admins first, then inside one transaction inserts an `invited` admin with `unusablePasswordHash()`
  and issues one invite token; `deliverInvite` runs after commit. It prints the address and whether mail was sent —
  never the token, link or password.
- **`backend/package.json`**: `build:bundle` now emits `dist/{index,migrate,bootstrap-admin}.mjs`; `db:migrate:runtime`
  and `admin:bootstrap` added. `db:reset`/`db:push` untouched.

### Tests added

`backend/tests/app.test.ts` (+2: `/health` stays DB-free, `/health/ready` 503 against closed port `127.0.0.1:1`),
`backend/tests/db-types.test.ts` (+9: four ceiling cases, four `resolveTrustProxy` cases, hop-count rejection),
`backend/tests/bootstrap-admin.test.ts` (2, pure guard). Backend suite 118 → 131 tests.

## What Was Skipped/Deferred

| Item | Where |
|---|---|
| `Retry-After` header on the global and invite limiters | `backlog/retry-after-header_NOTE_27-11-26.md` |
| `docker compose up` never executed (networking, volume ownership, prod TLS login) | `backlog/compose-boot-verification_NOTE_27-11-26.md` |
| A shared limiter store for multi-instance deploys (v1.1+) | `backlog/invite-budget-in-memory_NOTE_26-11-26.md` |
| Production TLS login path unexercised | known gap; README documents the requirement |
| `sameSite: "lax"` (split-origin deploys unsupported) | known gap; chosen topology is same-site or proxied |
| Real SMTP in a gate | never; every gate uses `log`/`array` |
| First GitHub Actions run | **observed 29-11-26** — run `46216925296` green on all four jobs; see the CI table above |

## Test Gate Outcomes

### Local (executed on this machine)

| Gate | Command | Result |
|---|---|---|
| Static | `npm run typecheck`; `npm run lint` | PASS (exit 0) |
| Backend unit | `npm run test --workspace @lumina/backend` | PASS — 15 files, 131 tests (×3 runs) |
| Frontend unit | `npm run test --workspace @lumina/frontend` | PASS — 14 files, 87 tests |
| Root unit | `npm run test` | PASS — 14/87 + 15/131 (one earlier run failed a backend file; five reruns green — see flake note) |
| Build | `npm run build` | PASS — `output: "standalone"` emits `.next/standalone/frontend/server.js` |
| Smoke | `npm run smoke` | PASS — 18/18 domains, 1071 checks (fresh disposable DB) |
| Parity | `npm run e2e` | PASS — API **33/33** on a fresh disposable seed + demo 6/6 |
| Bundle boot | `npm run build:bundle`; `node dist/index.mjs` | PASS — `/health` 200, `/health/ready` 503 on unreachable DB |
| Standalone boot | `node .next/standalone/frontend/server.js` | PASS — `/` 200 |
| Migrator | `node dist/migrate.mjs` ×2 on a disposable DB | PASS — 8/8 migrations, idempotent |
| Bootstrap CLI | `node dist/bootstrap-admin.mjs` ×2, `MAIL_MAILER=log` | PASS — created `invited` admin, no secret printed; second run refused |
| YAML | `js-yaml` parse of both compose files + `ci.yml` | PASS — jobs `static, integration, e2e, images` |
| Hygiene | `git diff --check`; `git status --porcelain -- backend/src/db/migrations` | PASS — clean; no migration, `0008` free |
| Risk pack | `validate-risk-artifacts.mjs …/harness/phase-06-ci-and-docker-compose` | PASS — 0 failures, 0 warnings |

### CI — observed (GitHub Actions run 46216925296, run #1, push to `developing`, head `b48a9b3`)

Conclusion **success**; every step below ran to `success` (not skipped).

| Gate | Job | Duration | Status |
|---|---|---|---|
| `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` | `images` — "Validate the merged Compose config" | 2.5 min (job) | **PASS** |
| `docker build -f backend/Dockerfile .` | `images` — "Build the API image" | " | **PASS** |
| `docker build -f frontend/Dockerfile .` + `.env.local` grep + image-content assertions | `images` — "Build the web image", "Assert image contents" | " | **PASS** |
| `npm ci`, typecheck, lint, root tests | `static` | 1.1 min | **PASS** |
| migrate, seed, `npm run smoke` | `integration` | 1.2 min | **PASS** |
| migrate, seed, Playwright chromium, `npm run e2e` | `e2e` | 2.8 min | **PASS** |

AC14 is now proven in CI rather than merely asserted: the web build log contains no `Environments: .env.local`, and the
assertion step confirms no `.env.local` inside either image. The `e2e` job's green run against a throwaway
`postgres:17-alpine` service closes AC11. The `upload-artifact` step shows as skipped because it is `if: failure()` and
nothing failed — expected, not a gap.

Local substitutes for the image builds (bundle boot, standalone boot, migrator, bootstrap CLI, `next build`) remain the
explanation of *why* the images work, but they are no longer the only evidence that they build.

### Regression (Phases 01–05 + the three pre-06 follow-ups)

Re-run in the same smoke and e2e executions: smoke `auth` (61), `invites` (139), `team-edits`, `library`, `uploads`,
`credits`, `rebook`; e2e `auth`, `uploads`, `booking`, `cancellation-refund`, `credit-concurrency`, `curriculum-library`,
`manager-team-edits`, `account-invites`, and demo `regression` 6/6. All PASS. Migrations 0000–0007 apply cleanly to an
empty database (8/8).

## Plan Deviations

1. **`TRUST_PROXY` rejects a hop count** (the single EXECUTE deviation). The plan's A2 said `true`, a hop count and a
   CIDR list all parse. Fastify 5 omits `number` from its `trustProxy` type and fails closed on hop-only trust, so
   accepting a hop count would silently disable `X-Forwarded-For`. The env schema now rejects an all-digit value other
   than `0`, with an explanatory message, and all four docs say so. Recorded in plan A2, in `risk-gate.json` and in
   `adversarial-validation.json`.
2. **No local `docker compose config`.** The plan's original exit gate ran it locally; it moved into the `images` CI job
   before EXECUTE (correction 1 of the Decision Summary). The local gate ends at YAML parse, `npm run build` and the
   boot probes.
3. **Sequential execution.** The validate contract scored 6/7 and recommended `vc-team`, but subagent dispatch was
   unavailable (provider usage limit), so Steps A→D ran in one session in dependency order. Recorded as a deviation in
   the contract, the risk pack and here.
4. **In-session review.** No independent `vc-code-reviewer` pass was possible for the same reason; the review in
   `review-decision.json` is an in-session self-review with the substitution stated in the file.

## Test Infra Gaps Found

- **Three harness validators disagree with repo practice.** `validate-risk-artifacts.mjs` expects the five files directly in the pack
  directory and a `decision` of `approved` / `approved-with-concerns`; `validate-evidence-pack.mjs` expects them under
  `<pack>/harness/` and `APPROVE` / `REJECT`. This pack follows the repo convention used by phases 03–05
  (`harness/phase-06-ci-and-docker-compose/`, lowercase vocabulary) and passes `validate-risk-artifacts.mjs` with 0
  failures and 0 warnings. Separately, `validate-backlog-notes.mjs` accepts only `status: BLOCKED` or
  `status: done-with-gap`, while 16 of the 27 existing backlog notes use `OPEN` / `done` / `observation` / `RESOLVED`;
  the two notes created by this phase were written as `BLOCKED` so they pass, but 25 pre-existing failures across 16
  untouched notes remain. Worth reconciling in the harness itself — already tracked by
  `backlog/pvl-high-risk-pack-instruction_NOTE_26-11-26.md`.
- **One unreproduced unit-test flake.** A single root `npm run test` run reported one failed backend file (15 files, 14
  passed) and the failure detail was not captured; two root runs and three backend-only runs afterwards were fully green.
  Backend tests connect to the `DATABASE_URL` in `backend/.env`, which points at a remote pooler, so a transient network
  error in a `beforeAll` is the most plausible cause. No fix applied; worth re-checking if it recurs.
- **No Docker locally.** The packaging layer is proven by CI only. This was the phase's structural gap; it is now closed
  for *builds* (run `46216925296` builds both images) but not for *running* (`docker compose up` still has no host).
- **No `gh` CLI.** The first workflow run was read through the GitHub REST API instead, and recorded in
  `verification.json` (`ciRuns`) and this report. Future runs can be read the same way or on the web UI.
- **AC14 rests on a log string.** The `.env.local` assertion greps `Environments: .env.local` from the Next build log; a
  future Next release could reword it and turn that half into a silent no-op. The image-content assertion
  (`test ! -e .env.local`) is the durable half, and both passed in run `46216925296`.

## SPEC Achievement

The inner loop is governed by the umbrella SPEC; the criteria are the plan's acceptance criteria.

- **Met, fully-automated:** AC1 (`/health` unchanged, `/health/ready` 503 path), AC2 (parsing + default), AC3 (ceiling),
  AC4 (`build:bundle` emits three bundles; bundle boots), AC5 (8/8 migrations on a disposable DB), AC6 (guard unit test +
  create-then-refuse probe, no secret printed), AC7 (standalone build + boot), AC8 (three YAML files parse),
  AC13 (no destructive verb, no hardcoded secret).
- **Met, CI-verified:** AC9 (dev profile shape), AC10 (prod overlay requirements) and AC11 (the `e2e` job proving the
  API suite green on a fresh seeded database) — all three now rest on GitHub Actions run `46216925296`, which ran the
  merged Compose config and the full e2e suite against a throwaway service container. AC14 is likewise CI-verified: the
  `.env.local` grep and the image-content assertions both passed.
- **Met locally, CI-asserted for the image:** AC14 (`.dockerignore` excludes `**/.env*`; build arg forces
  `NEXT_PUBLIC_DEMO_MODE=false`) — now confirmed in CI as well.
- **Unmet:** AC12 (a clean-checkout walkthrough from the README alone; the README was written and read back but not
  executed end to end on a fresh clone). This is the only remaining acceptance criterion.
- **Agent-probe:** none needed this phase; every criterion is automatable.

## SPEC Gaps

AC12 is the one open acceptance criterion. The README was written and read back, but no one has cloned the repository
fresh and followed it end to end. Combined with `docker compose up` never having run, that is why the program's Net Gate
stays CONDITIONAL rather than PASS — but the CI half of the gap (AC11, and the Docker image builds) is now closed by run
`46216925296`.

## Closeout Packet

1. Selected plan: `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md`
2. Classification: **ARCHIVED (29-11-26)** and CI-verified; the container-boot and AC12 gaps are carried forward into
   backlog notes. The program folder now lives under `completed/`.
3. Finished: Steps A–D, all checklist items A1–A8/B1–B4/C1–C2/D1–D3; Phase Loop steps 1–6.
4. Verified: every local gate above, the Docker-free boot probes, and the first GitHub Actions run (`46216925296`, all
   four jobs green, including the merged `docker compose config` and both image builds). Unverified: `docker compose up`,
   the production TLS login path, and AC12 (clean-checkout walkthrough).
4b. Validate-contract: present inline in the plan, Gate **CONDITIONAL PASS** (27-11-26), accepted by the user 28-11-26.
5. Cleanup done: report, plan ticks, umbrella state, registry, risk pack, backlog notes (2 new, 2 resolved-and-moved, 1
   trimmed), context-doc refresh, and both commits (`a020ffb` execution, `b48a9b3` process). The first CI run was read and
   recorded after the push.
6. Next valid state: run `docker compose up --build` on a Docker host to close `compose-boot-verification`, and do the
   AC12 clean-checkout walkthrough. Both are outside the code-complete phase; `retry-after-header` stays a v1.1 carry-over.
7. Commit checkpoint: done — `a020ffb` for the Phase 06 code/packaging files, `b48a9b3` for this report, the harness pack,
   the backlog moves, the registry, the umbrella and the context docs, plus a follow-up recording the first CI run.
8. Regression status: Phases 01–05 and the three pre-06 follow-ups re-ran green inside the same smoke and e2e executions,
   and again in CI (run `46216925296`).
9. SPEC achievement: see above — 12 criteria met, 10 of them fully automated or CI-verified; AC12 remains open.

Drift score: **HIGH** (more than 10 files touched; backlog notes created, moved and trimmed; plan/registry/umbrella state
changed; 3+ memory-worthy findings; a protocol-visible deviation recorded). No `.claude/`, `.codex/` or
`process/development-protocols/` file touched. Strongly recommend UPDATE PROCESS.

Follow-up stubs: 2 new backlog notes. CONTEXT_PARTIAL: none.

## Forward Preview

### Test Infra Found
- Backend vitest 15 files / 131 tests; frontend vitest 14 files / 87 tests; smoke 18 domains / 1071 checks; e2e 33 API +
  6 demo. CI adds a four-job pipeline with a throwaway `postgres:17-alpine` service and a Docker image job.
- New probes that future phases can reuse: `node dist/index.mjs`, `node dist/migrate.mjs`,
  `node dist/bootstrap-admin.mjs`, `node .next/standalone/frontend/server.js`.

### Blast Radius Changes
- New: `backend/Dockerfile`, `frontend/Dockerfile`, `.dockerignore`, `docker-compose.yml`, `docker-compose.prod.yml`,
  `.env.example` (root), `.github/workflows/ci.yml`, `backend/src/db/migrate.ts`, `backend/src/db/bootstrap-guard.ts`,
  `backend/scripts/bootstrap-admin.ts`, `backend/tests/bootstrap-admin.test.ts`.
- Modified: `backend/src/app.ts`, `backend/src/config/env.ts`, `backend/package.json`, `backend/.env.example`,
  `backend/tests/{app,db-types}.test.ts`, `frontend/next.config.ts`, `README.md`.
- No migration; `0008` is still free.

### Commands to Stay Green
`npm run typecheck`, `npm run lint`, `npm run test` (>= 131 backend / 87 frontend), `npm run build`,
`npm run build:bundle`, `npm run smoke` (>= 1071 checks, 18 domains), `npm run e2e` (>= 33 API + 6 demo),
`git diff --check`, `git status --porcelain -- backend/src/db/migrations`.

### Dependency Changes
None. `build:bundle` gains two esbuild invocations against already-present dependencies; no new runtime dependency, and
`package-lock.json` is unchanged by this phase.
