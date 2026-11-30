---
name: plan:lumina-v1-finish-phase-06-ci-and-docker-compose
description: "Lumina ESL v1 Finish — Phase 06: Docker Compose full-stack packaging and GitHub Actions CI pipeline"
date: 23-11-26
metadata:
  node_type: memory
  type: plan
  feature: launch-readiness
  phase: phase-06
---

# Phase 06 — CI & Docker Compose Packaging

**Program:** lumina-v1-finish
**Umbrella plan:** process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md
**Date**: 23-11-26 (supplemented 27-11-26)
**Status**: COMPLETE, CI-VERIFIED (29-11-26) — Steps A–D implemented, every local gate green, EVL done, first CI run green on all four jobs, program archived; `docker compose up` and AC12 still open
**Complexity**: COMPLEX (two Dockerfiles, two compose files, one workflow, four backend code changes, a new migrator and CLI, README)
**Phase status:** ✅ EXECUTE complete (28-11-26), ✅ EVL complete (29-11-26), ✅ UPDATE PROCESS complete (29-11-26), ✅ CI verified (run `46216925296`) — archived; only container boot and AC12 remain
**Report destination:** process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_REPORT_23-11-26.md (flat in the program task folder)

---

## Overview

The last phase of `lumina-v1-finish`: turn the verified application into a packaged, reproducible, automatically-verified stack. Four workstreams: (A) a DB readiness probe, an env-driven `TRUST_PROXY`, a production limiter ceiling, and the two-image Docker Compose packaging; (B) a four-job GitHub Actions pipeline; (C) the README and program closeout; (D) the two carry-in code items the packaged stack actually needs — a production-dependency migrator and a first-admin bootstrap CLI.

No schema change, no migration, no new runtime dependency. The one behavioural change outside packaging is `trustProxy` becoming env-driven with a `false` default.

**Environment constraint that shapes this phase:** Docker is not installed on the development machine, so image builds and `docker compose config` are proven by the CI `images` job and must be reported as CI-verified, never as locally verified.

## Phase Completion Rules

- `CODE DONE` = every checklist step applied and its own gate green.
- `VERIFIED` only when the Exit Gate passes locally, the EVL regression checks for Phases 01–05 are still green, the CI `images` and `e2e` jobs have been observed green, and the phase report is written.
- CI-only gates are recorded as **CI-verified**; the absence of Docker locally is a documented limitation, never a silent pass.
- Known gaps (see Acceptance Criteria) keep their gates CONDITIONAL and must have backlog stubs; they never count as PASS.
- No step may run `db:reset`, `db:push`, `TRUNCATE`, or any destructive operation against the dev `lumina` database, and no gate may send real mail.

## Purpose

Package Lumina ESL so anyone can boot the full stack cleanly in containers and run the complete verification suite automatically in CI:
1. Add production-ready `backend/Dockerfile`, `frontend/Dockerfile`, `.dockerignore`, and root `docker-compose.yml` running PostgreSQL 17, Fastify API (with `/health` + DB readiness probe, automatic migration command/entrypoint, persistent uploads volume), and Next.js web app in API mode (`NEXT_PUBLIC_DEMO_MODE=false`, `NEXT_PUBLIC_DATA_SOURCE=api`).
2. Add `.github/workflows/ci.yml` running `typecheck`, `lint`, backend + frontend unit tests, Drizzle `db:migrate` + `db:seed`, `npm run smoke`, and `npm run e2e` against a throwaway PostgreSQL 17 service container (closing `e2e-ci-wiring_NOTE_18-11-26.md` and `smoke-ci-and-fixtures_NOTE_18-11-26.md`).
3. Update `README.md` so a clean checkout can be set up and verified from the README alone (local dev or Docker Compose).

---

## Decision Summary (INNOVATE, 27-11-26)

### Research facts that forced these decisions

| Fact | Anchor | Consequence |
|---|---|---|
| `npm run build` is **green** (Next 16.4.6 Turbopack, 9.9 s compile, 13.6 s TS, 4/4 static pages) and prerenders only `/` and `/_not-found` | measured 27-11-26 | the web app is a client shell; no API reachability is needed at image build time |
| `backend` `build` is `tsc --noEmit` — **no emitted JS** | `backend/package.json` | a runtime image needs `tsx` (a devDependency) or the esbuild bundle |
| `db:migrate` is `drizzle-kit migrate` and **drizzle-kit is a devDependency** | `backend/package.json` | a production image cannot migrate through that script |
| `drizzle-orm/postgres-js/migrator` is a **production** dependency and `meta/_journal.json` lists all 8 entries | `node_modules/drizzle-orm/postgres-js/migrator.js`, `backend/src/db/migrations/meta/_journal.json` | `migrate()` applies `0000`–`0007` with prod deps only |
| `NEXT_PUBLIC_*` is read in exactly two files and inlined at build time | `frontend/app/lib/auth/mode.ts:7,16`, `frontend/app/lib/api/client.ts:4-6` | the image must receive the public values as **build args** |
| `next build` loads `frontend/.env.local` (currently `NEXT_PUBLIC_DEMO_MODE=true`) | build log, 27-11-26 | `.dockerignore` must exclude `.env*` or the image silently ships demo mode |
| `NODE_ENV=production` **requires** `MAIL_MAILER=smtp`, `MAIL_HOST`, `MAIL_FROM_ADDRESS`, `MAIL_ENCRYPTION` and `APP_URL`, plus an explicit non-`*` http(s) `CORS_ORIGIN` | `backend/src/config/env.ts:78-137` | a production stack cannot boot without a real mail account |
| `secure: env.NODE_ENV === "production"`, `sameSite: "lax"` | `backend/src/lib/refresh-tokens.ts:25-35` | a production stack over plain http cannot store the refresh cookie — login fails |
| `smoke` refuses `NODE_ENV=production` and non-local DB hosts | `backend/scripts/smoke.ts:44-57` | production-env assertions must be a separate step; a runner-mapped `localhost:5432` passes the host guard |
| `seed.ts` creates 5 users, profiles, settings, 1 course + unit, 2 lesson plans, credits, **slot openings**, 1 assignment, enrollments — all idempotent | `backend/src/db/seed.ts` | a fresh seed satisfies the e2e specs, which create and clean up their own lessons and library items |
| **No Docker of any kind is installed** (`docker`, `docker-compose`, `podman`, `nerdctl` absent) | measured 27-11-26 | even `docker compose config` is unavailable locally; image builds must happen in CI |
| `js-yaml@4.3.2` is present; `gh` is absent; remote is `McxxIT/LuminaESL` | measured 27-11-26 | Compose/workflow YAML can be syntax-validated locally; workflow runs cannot be driven from this machine |

### Decisions

| # | Decision | Chosen | Rejected and why |
|---|---|---|---|
| D1 | Backend runtime | Multi-stage: builder runs `npm ci` + `build:bundle`; runtime runs `npm ci --omit=dev`, copies `dist/*.mjs`, runs as non-root | `tsx` + full deps — ships TypeScript/ESLint/Vitest/drizzle-kit to production and depends on a devDependency at runtime. Node native type stripping — the code uses extensionless relative imports (`import { buildApp } from "./app"`), which it cannot resolve |
| D2 | Migrations | New `backend/src/db/migrate.ts` on `drizzle-orm/postgres-js/migrator`'s `migrate()`, bundled | `drizzle-kit migrate` inside the image — needs the whole dev toolchain |
| D3 | Frontend image | `output: "standalone"` in `next.config.ts`, copy `public/` and `.next/static/` into the standalone tree, run `node server.js` | `next start` with full `node_modules` — much larger image for no benefit |
| D4 | Compose `NODE_ENV` | Two files. `docker-compose.yml` = `development` + `MAIL_MAILER=log` so `docker compose up` boots anywhere; `docker-compose.prod.yml` = `production`, requires SMTP and TLS | Production-only — unbootable on a fresh checkout. Development-only — the production guards are never exercised. A `COOKIE_SECURE` escape hatch — lets a real deploy weaken the cookie by accident |
| D5 | Migration hook | One-shot `migrate` service; `api` gated on `depends_on: migrate: condition: service_completed_successfully` | `migrate && start` in the API entrypoint — every replica migrates and concurrent starts race on the migrations table. Manual documented step — easy to forget, produces a confusing 500 |
| D6 | CI job split | Four jobs: `static` (no DB) ∥ `integration` (smoke) ∥ `e2e` (API + demo) ∥ `images` (both Docker builds + `compose config`) | Single job — a lint typo burns the full 15–20 min before reporting and nothing runs in parallel |
| D7 | Docker proof | The `images` CI job is authoritative: `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` plus `docker build` for both images. No local `docker compose up` | Installing Docker Desktop — strongest proof but requires a machine change; offered and declined. Static validation only — ships Docker completely unproven (and the original plan's CI never built an image at all) |
| D8 | Carry-in scope | Absorb `/health/ready`, `TRUST_PROXY` (default `false`), a production ceiling on `RATE_LIMIT_MAX`/`AUTH_RATE_LIMIT_MAX`, and the first-admin bootstrap CLI. Defer `Retry-After` to the backlog | Minimal (readiness + trust proxy only) — leaves the production profile with no login path. Packaging-only — same problem, plus the unconditional `trustProxy: true` stays spoofable |

### Derived scope

- **New files:** `backend/Dockerfile`, `frontend/Dockerfile`, `.dockerignore`, `docker-compose.yml`, `docker-compose.prod.yml`, `.github/workflows/ci.yml`, `backend/src/db/migrate.ts`, `backend/scripts/bootstrap-admin.ts`.
- **Modified files:** `frontend/next.config.ts` (`output`), `backend/src/app.ts` (`/health/ready`, `TRUST_PROXY`), `backend/src/config/env.ts` (`TRUST_PROXY`, production limiter ceiling), `backend/package.json` (three bundle entries, `db:migrate:runtime`, `admin:bootstrap`), `backend/.env.example`, `README.md`.
- **New tests:** `/health/ready` in `backend/tests/app.test.ts`; `TRUST_PROXY` parsing and the production limiter ceiling in `backend/tests/db-types.test.ts`; a pure `assertBootstrapAllowed` guard test (mirroring `seed-guard.ts`) so the refusal is proven without a database.
- **Backlog notes retired:** `trust-proxy-and-limiter-store_NOTE_24-11-26.md`, `production-first-admin-bootstrap_NOTE_25-11-26.md`, and `auth-rate-limit-config_NOTE_24-11-26.md` **except** its `Retry-After` item, which stays open.
- **Closed by CI, not by code:** `e2e-api-cache-quota_NOTE_26-11-26.md` — the `e2e` job proves the 33-case API suite on a fresh seed, where the bootstrap payload is far below the localStorage quota.

### Corrections to this plan's earlier text

1. The original exit gate ran `docker compose config` **locally**. That is impossible here: no Docker binary exists. The check moves into the `images` CI job; the local gate ends at YAML syntax validation, `npm run build`, and a bundle-boot probe.
2. The original plan had no CI step that builds a Docker image, so the Docker deliverables would have shipped unproven. Step B now includes the `images` job.
3. The original plan treated `default-account-password` as an open Phase 06 prerequisite; it was resolved by `account-invites` (commit `1940ea6`) and needs no work here. The real prerequisite is the **first-admin** path, which Step D now delivers.
4. Step letters keep their original meaning (A = readiness + Compose, B = CI, C = README + closeout). The carry-in code items are a new **Step D**.

### Probe obligations for EXECUTE (no Docker required)

- `npm run build:bundle` then `node dist/index.mjs` against the local database with `MAIL_MAILER=log` and a free port — proves the bundle boots and `/health` answers; stop the process afterwards.
- `next build` with `output: "standalone"` then `node .next/standalone/server.js` — proves the standalone server starts. Windows junction points are a documented Next caveat and do not affect the Linux image.
- `js-yaml` parse of both compose files and the workflow — proves syntax.
- `docker compose config` and both image builds happen only in CI; the phase report must record them as CI-verified, never as locally verified.

---

## Carried in from Phase 03

Pointers only (24-11-26); details live in `process/features/launch-readiness/backlog/`. Resolution status after PLAN-SUPPLEMENT (27-11-26):

- `trust-proxy-and-limiter-store_NOTE_24-11-26.md`: **absorbed** as Step A2. `TRUST_PROXY` defaults to `false`; the Compose topology has no reverse proxy, so `false` is the correct default and a proxied deployment must opt in. A shared limiter store stays v1.1+ (single API container).
- `auth-rate-limit-config_NOTE_24-11-26.md`: **mostly absorbed** — Step A3 adds the production ceiling, and the two compose files assert `NODE_ENV` explicitly (D4). `sameSite: lax` is accepted because the topology is same-site (web and API on one host, different ports) or reverse-proxied. **`Retry-After` is deferred** to the backlog (D8); it stays open.
- `default-account-password_NOTE_24-11-26.md`: **already resolved** by commit `1940ea6` (emailed set-password links) and verified with real SMTP on 26-11-26. No work here; the prerequisite it masked is the first-admin path, now Step D2.
- `production-first-admin-bootstrap_NOTE_25-11-26.md`: **absorbed** as Step D2 (`npm run admin:bootstrap`).
- `e2e-startup-timeout-flake_NOTE_24-11-26.md` (from Phase 04): keep the 240 s frontend timeout and `retries: 1` under `CI`; if it flakes in the `e2e` job, raise the timeout rather than pre-building, and record it.
- CI env: smoke and Playwright set `RATE_LIMIT_MAX`/`AUTH_RATE_LIMIT_MAX`/`INVITE_SEND_MAX_PER_HOUR` to `100000` (`backend/scripts/smoke.ts:63-76`, `frontend/playwright.config.ts:54-61`); Step B2 requires the workflow to do the same or auth and invite routes return 429.

---

## Entry Gate

- Phases 01–05 all complete and verified (final schema, security, auth, Curriculum Library, polish, and Vitest suites all in place)

---

## Blast Radius

- `backend/src/app.ts` (`GET /health/ready`, `trustProxy` from env)
- `backend/src/config/env.ts` (`TRUST_PROXY`, production limiter ceiling)
- `backend/src/db/migrate.ts` (new — runtime migrator)
- `backend/scripts/bootstrap-admin.ts` (new — first-admin CLI)
- `backend/package.json` (three bundle entries, `db:migrate:runtime`, `admin:bootstrap`)
- `backend/.env.example` (`TRUST_PROXY` documentation)
- `backend/tests/{app,db-types,bootstrap-admin}.test.ts`
- `backend/Dockerfile` (new)
- `frontend/Dockerfile` (new)
- `frontend/next.config.ts` (`output: "standalone"`)
- `docker-compose.yml` (new)
- `docker-compose.prod.yml` (new)
- `.dockerignore` (new)
- `.github/workflows/ci.yml` (new)
- `.env.example` (new, repo root — the variables the Compose files consume)
- `README.md`

---

## Acceptance Criteria (criterion ↔ gate, bidirectional)

| # | Criterion | Gate |
|---|---|---|
| AC1 | `GET /health` keeps its exact shape and stays DB-free; `GET /health/ready` returns 200 when Postgres answers `SELECT 1` and 503 when it does not | `backend/tests/app.test.ts`; live probe on a real process |
| AC2 | `TRUST_PROXY` defaults to `false`, so `X-Forwarded-For` is ignored unless configured; `true`, a hop count and a CIDR list all parse | `backend/tests/db-types.test.ts` (parsing) + `app.test.ts` (default) |
| AC3 | `NODE_ENV=production` rejects `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` above the ceiling; development still accepts `100000` | `backend/tests/db-types.test.ts` |
| AC4 | `npm run build:bundle` emits `dist/{index,migrate,bootstrap-admin}.mjs`; `node dist/index.mjs` boots with prod deps only and answers `/health` | bundle-boot probe (Docker-free) |
| AC5 | `db:migrate:runtime` applies all 8 migrations to an empty database using production dependencies only | run against a **disposable** database, never dev `lumina` |
| AC6 | `npm run admin:bootstrap` refuses when any admin exists, creates an `invited` admin otherwise, and prints no token, link or password | unit test on the pure guard + one run against a **disposable** database with `MAIL_MAILER=log` |
| AC7 | `next build` with `output: "standalone"` succeeds and `node .next/standalone/server.js` serves the app | standalone probe (Docker-free) |
| AC8 | `docker-compose.yml`, `docker-compose.prod.yml` and `.github/workflows/ci.yml` are valid YAML | `js-yaml` parse |
| AC9 | The Compose dev profile defines Postgres 17 + healthcheck, one-shot `migrate`, `api` gated on it, `web` in API mode, and a named uploads volume, with no SMTP requirement | CI `images` job `compose config` + review; local YAML parse |
| AC10 | The prod override sets `NODE_ENV=production`, requires SMTP/TLS/`APP_URL`, and contains no dev mailer | CI `images` job `compose config` + the env-guard unit test |
| AC11 | The CI `e2e` job proves the API suite green on a fresh seeded database (closing `e2e-api-cache-quota`) | CI run, recorded in the phase report |
| AC12 | A clean checkout can reach a running stack and a green gate suite from the README alone | manual walkthrough against the README checklist |
| AC13 | No new file contains `db:reset`, `db:push`, `TRUNCATE`, a real SMTP send in a gate, or a hardcoded secret | grep of the new files + review |
| AC14 | The `.dockerignore` excludes `**/.env*` so `frontend/.env.local` (`NEXT_PUBLIC_DEMO_MODE=true`) cannot reach an image build | inspect the built image args / `docker build` log in the `images` job |

---

## Implementation Checklist

### Step A — Readiness Probe, Trust Proxy & Docker Compose Packaging

- [x] A1. `GET /health/ready` added in `backend/src/app.ts` (`app.db.execute(sql\`select 1\`)`, `200 {status:"ready"}` / `503 {status:"unavailable"}` with no driver detail). `GET /health` unchanged. Evidence: `backend/tests/app.test.ts` +2 tests (unreachable DB at `127.0.0.1:1` → 503, `/health` still 200); backend suite 131 tests green.
- [x] A2. `TRUST_PROXY` added (`false` by default; `true` or a comma-separated IP/CIDR list) and passed to `Fastify({ trustProxy })`. **Deviation from this plan's original wording:** a hop count is *rejected* by the env schema — Fastify 5 omits `number` from its `trustProxy` type and its runtime fails closed on hop-only trust, so accepting one would silently disable `X-Forwarded-For`. Documented in `backend/.env.example`. Evidence: `resolveTrustProxy` tests + env rejection test.
- [x] A3. `PRODUCTION_LIMITER_MAX = 1000` enforced by `checkProductionLimits` inside `superRefine`; development/test stay unconstrained. Evidence: 4 new tests (ceiling accepted, ceiling+1 rejected for both keys, dev/test accept 100000).
- [x] A4. `backend/Dockerfile` (multi-stage esbuild bundle + `npm ci --omit=dev`, root lockfile and both workspace manifests, `dist/` + `dist/migrations`, non-root `node` user, uploads `chown`, `/health/ready` healthcheck) and `frontend/Dockerfile` (standalone output, `public/` + `.next/static/` copied, `NEXT_PUBLIC_*` build args, non-root). Local proof: `next build` emits `.next/standalone/frontend/server.js`; `node .next/standalone/frontend/server.js` served `/` 200 on a verified-free port. Image builds are CI-only (no Docker on this machine).
- [x] A5. `.dockerignore` excludes `**/node_modules`, `**/.next`, `**/dist`, `**/.env` and `**/.env.*` (keeping `**/.env.example`), uploads, test artifacts, `process/`, `.claude/`, `.agents/`, `.codex/`, `.git/`. The `images` CI job asserts `.env.local` is absent from the web image and that the build log never prints `Environments: .env.local`.
- [x] A6. `docker-compose.yml` (Postgres 17 + `pg_isready`, one-shot `migrate`, `api` gated on `service_completed_successfully`, `web` with explicit `NEXT_PUBLIC_*` build args, named `uploads` volume, `development` + `MAIL_MAILER=log`, `TRUST_PROXY=false`) and `docker-compose.prod.yml` (production env block shared by `api` and `migrate`, `:?` required secrets, SMTP/TLS, `TRUST_PROXY` default `false`). No literal secrets.
- [x] A7. Root `.env.example` documents every variable the two files consume, with placeholders only.
- [x] A8. `js-yaml` parsed all three YAML files; `npm run build` green with `output: "standalone"`; bundle-boot probe `node backend/dist/index.mjs` → `/health` 200, `/health/ready` 503 on an unreachable DB, port verified free before start and after stop.

### Step B — GitHub Actions CI Pipeline

- [x] B1. `.github/workflows/ci.yml` created with the four jobs, pinned `actions/checkout@v4` / `actions/setup-node@v4` (Node 22, `cache: npm`) / `actions/upload-artifact@v4`, a `cancel-in-progress` concurrency group, and timeouts 15/30/45/30. The `images` job additionally asserts the API image contains the three bundles plus `dist/migrations`.
- [x] B2. Workflow-level `RATE_LIMIT_MAX=100000`, `AUTH_RATE_LIMIT_MAX=100000`, `INVITE_SEND_MAX_PER_HOUR=100000`; `MAIL_MAILER=log`; no `db:reset` or `db:push` anywhere in the workflow.
- [x] B3. `UPLOAD_DIR` points at `${{ github.workspace }}/backend/uploads`; smoke keeps its `127.0.0.1:4100` bind and accepts the runner-mapped `localhost:5432` service as local.
- [x] B4. Workflow YAML parsed locally with `js-yaml` (`on`, `permissions`, `jobs: static,integration,e2e,images`). **The workflow itself is unproven until pushed** — no `gh` CLI on this machine; the first GitHub run must be recorded in the phase report.

### Step C — README Clean-Checkout Verification & Final Program Closeout

- [x] C1. `README.md` rewritten: local quick-start, Compose dev/prod quick-start, environment-variable table, CI job table, TLS/SMTP/first-admin prerequisites, `Secure`-cookie warning, retained-but-403 `/auth/register`, per-process limiter note.
- [x] C2. Full local gate suite run against a disposable database: `typecheck`, `lint`, `test` (backend 131, frontend 87), `build`, `smoke` (18/18, 1071 checks), `e2e` (API **33/33** on a fresh seed + demo 6/6), `git diff --check` clean, `backend/src/db` migrations untouched (`0008` still free).

### Step D — Migrations, First-Admin Bootstrap & Carry-In Code

- [x] D1. `backend/src/db/migrate.ts` on `drizzle-orm/postgres-js/migrator`, reusing `loadEnv` and the `postgres()` options incl. `pgTypes`; `migrationsFolder` from `import.meta.url`; `db:migrate:runtime` added; the Dockerfile copies `src/db/migrations` → `dist/migrations`. Evidence (disposable DB): `dist/migrate.mjs` applied **8/8** migrations, second run idempotent at 8 rows.
- [x] D2. `backend/scripts/bootstrap-admin.ts` + `admin:bootstrap`, with pure `assertBootstrapAllowed` (2 unit tests). Disposable-DB probe with `MAIL_MAILER=log`: first run created an `invited` admin with a `!unset$` hash, issued one invite token, printed no link/token/password; second run refused with exit 1 and created nothing.
- [x] D3. `build:bundle` emits `dist/index.mjs`, `dist/migrate.mjs`, `dist/bootstrap-admin.mjs`; the bundle-boot probe still passes.

---

## Exit Gate

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
npm run smoke
npm run e2e
git diff --check
# Docker-less local checks (Docker is NOT installed on this machine):
node -e "require('js-yaml').load(require('fs').readFileSync('docker-compose.yml','utf8'))"
node -e "require('js-yaml').load(require('fs').readFileSync('docker-compose.prod.yml','utf8'))"
node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/ci.yml','utf8'))"
# Expected: all exit 0
```

CI-only gate (recorded as CI-verified, never as locally verified):

```text
docker compose -f docker-compose.yml -f docker-compose.prod.yml config   # images job
docker build -f backend/Dockerfile .                                     # images job
docker build -f frontend/Dockerfile .                                    # images job
```

- All checklist items checked
- Full regression check across all v1 surfaces passes
- The `e2e` CI job proves the API suite green on a fresh seeded database (closing `e2e-api-cache-quota`)
- Phase report written to report destination above, stating plainly which gates were local and which were CI-only; umbrella ready for program-level archive

---

## Blockers That Would Justify BLOCKED Status

- Any of Phases 01–05 not yet verified
- **Not** a blocker: Docker being absent locally. Per decision D7 the images are proven by the `images` CI job; the local gate is YAML syntax, `npm run build` and the bundle-boot probe. The phase report must state this distinction rather than implying a local container boot.
- A genuine blocker would be the `images` CI job failing to build an image, or the `e2e` job failing on a fresh seed for a reason that is not dev-data volume.

---

## Phase Loop Progress

Orchestrator reads this before deciding which subagent to spawn next. The canonical 7-step inner loop
`R → I → P → PVL → E → EVL → UP` SKIPS SPEC (SPEC runs once in the outer program loop).

- [x] 1. RESEARCH — 27-11-26: measured the environment (no Docker of any kind, Node 24.2.0, no `gh`), read `package.json` ×3, `next.config.ts`, `app.ts`, `env.ts`, `refresh-tokens.ts`, `seed.ts`/`seed-guard.ts`, `smoke.ts`, both Playwright configs, `serve.mjs`, `README.md`, the migrations journal and the Next self-hosting/`output` docs. Ran `npm run build` (first time in the program) — green. Findings and the eight decision inputs are in `## Decision Summary`.
- [x] 2. INNOVATE — 27-11-26: D1–D8 decided with the user (bundle runtime, prod migrator, standalone web, two compose files, one-shot migrate service, four CI jobs, CI as the Docker proof, four carry-ins absorbed).
- [x] 3. PLAN-SUPPLEMENT — 27-11-26: checklist refined to Steps A (7) / B (4) / C (2) / D (3); blast radius, exit gate and blocker list corrected; probe obligations recorded.
- [x] 4. PVL — 27-11-26: full V1–V7 in-session (subagent fan-out unavailable). 11 concerns, 0 FAILs; 8 applied to this plan (P1–P8), 3 as execute-agent instructions, 4 accepted known gaps; 8 known gaps recorded. `## Validate Contract` written: **CONDITIONAL PASS**. Gate emit: plan updates 8, execute instructions 11, high-risk pack required, 2 new backlog artifacts.
- [x] 5. EXECUTE — 28-11-26: Steps A–D implemented. Backend 131 tests, frontend 87, smoke 18/18 (1071 checks), API e2e 33/33 on a fresh disposable seed + demo 6/6, typecheck/lint/build green, `git diff --check` clean. Docker and CI remain CI-only (no Docker/`gh` locally). One deviation: `TRUST_PROXY` rejects hop counts (Fastify 5 fails closed).
- [x] 6. EVL — 29-11-26: in-session (subagent dispatch unavailable). Re-ran typecheck, lint, root tests (14/87 frontend + 15/131 backend), `git diff --check`; reused the 28-11-26 executor evidence for build, bundle/standalone boot, migrator 8/8, bootstrap create+refuse, smoke 18/18 (1071 checks), e2e API 33/33 + demo 6/6. High-risk pack written (`harness/phase-06-ci-and-docker-compose/`, 5 files, `validate-risk-artifacts.mjs` 0/0). Report written. **CI-only gates (compose config, both image builds, the workflow run) are NOT OBSERVED** — no Docker, no `gh`. One unreproduced backend-file test flake recorded.
- [x] 7. UPDATE PROCESS — 29-11-26: report written; two backlog notes created (`retry-after-header`, `compose-boot-verification`); `trust-proxy-and-limiter-store` and `production-first-admin-bootstrap` resolved and moved into this folder; `auth-rate-limit-config` trimmed to its `Retry-After` scope; registry claims appended; `process/context/` refreshed; umbrella state rewritten; program archived to `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/`; execution and process commits made separately.

**Validate-contract required before execute.** If step 4 (PVL) is unchecked or `## Validate Contract`
reads "(placeholder — vc-validate-agent writes this section before EXECUTE)", orchestrator must
spawn vc-validate-agent first. A partial contract missing Plan updates applied / Execute-agent
instructions / Test gates sections is treated as a placeholder.

---

## Touchpoints

- `backend/src/app.ts`, `backend/src/config/env.ts`, `backend/src/db/migrate.ts`, `backend/scripts/bootstrap-admin.ts`, `backend/package.json`, `backend/.env.example`
- `backend/tests/{app,db-types,bootstrap-admin}.test.ts`
- `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/next.config.ts`, `docker-compose.yml`, `docker-compose.prod.yml`, `.dockerignore`
- `.github/workflows/ci.yml`
- `README.md`

---

## Public Contracts

- New optional probe `GET /health/ready` (200/503); existing `GET /health` unchanged in shape and still DB-free.
- New optional env key `TRUST_PROXY` (default `false`). **Behaviour change:** the API no longer trusts `X-Forwarded-For` unless configured. A deployment behind a proxy must set it or every client shares one IP bucket.
- `NODE_ENV=production` now rejects `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` above the documented ceiling; existing production deployments with a test override will fail to boot (intended).
- New scripts: `db:migrate:runtime` (prod-deps migrator) and `admin:bootstrap` (first admin, refuses when one exists, prints no secrets).
- Existing `npm run dev`, `npm run db:migrate`, `npm run smoke` and `npm run e2e` local workflows remain unchanged.
- Docker/Compose and CI are new surfaces with no effect on the local dev loop.

---

## Verification Evidence

```powershell
npm run typecheck
npm run lint
npm run test
npm run build
npm run smoke
npm run e2e
git diff --check
# Expected: exit 0
```

Plus, locally and Docker-free:

```powershell
npm run build:bundle
node dist/index.mjs                     # backend/ cwd; MAIL_MAILER=log, free PORT, local DATABASE_URL; then stop
node .next/standalone/server.js         # frontend/ cwd after a standalone build; then stop
node -e "require('js-yaml').load(...)"  # both compose files + ci.yml
```

And in CI only (`images` job): `docker compose -f docker-compose.yml -f docker-compose.prod.yml config`, `docker build -f backend/Dockerfile .`, `docker build -f frontend/Dockerfile .`.

---

## Resume and Execution Handoff

- **Primary execute anchor:** this file is the only execute anchor for Phase 06. The umbrella plan and `phase-blast-radius-registry.md` are context only and must never be treated as the plan to execute.
- **Supporting phase files:** the umbrella (`lumina-v1-finish-umbrella_PLAN_23-11-26.md`) for program state, `phase-blast-radius-registry.md` for overlap claims, and `phase-06-ci-and-docker-compose_REPORT_23-11-26.md` as the durable output destination.
- Selected plan file path: `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md`
- Last completed step: step 7 UPDATE PROCESS (29-11-26) — report, harness pack, backlog notes, registry, context and umbrella state done; program archived. Phase 06 is complete with CI-only gaps.
- Validate-contract status: **CONDITIONAL PASS** — see `## Validate Contract`. 8 plan updates applied, 11 execute-agent instructions, 4 CI-only gates, 8 known gaps. One EXECUTE deviation: `TRUST_PROXY` rejects a hop count (Fastify 5 fails closed on hop-only trust); recorded in A2 and in the report.
- Supporting context files loaded: `process/context/all-context.md`; `process/context/tests/all-tests.md`; `process/context/auth/jwt-cookie-flow.md`; `backend/src/{app.ts,config/env.ts,lib/refresh-tokens.ts,db/seed.ts,db/seed-guard.ts,db/migrations/meta/_journal.json,plugins/db.ts,routes/uploads.ts}`; `backend/{package.json,scripts/smoke.ts}`; `frontend/{package.json,next.config.ts,playwright.config.ts,playwright.demo.config.ts,e2e/serve.mjs}`; `README.md`; `node_modules/next/dist/docs/01-app/{02-guides/self-hosting.md,03-api-reference/05-config/01-next-config-js/output.md}`; backlog notes `trust-proxy-and-limiter-store`, `auth-rate-limit-config`, `default-account-password`, `production-first-admin-bootstrap`, `e2e-api-cache-quota`; `phase-blast-radius-registry.md`.
- Next step for a fresh agent: nothing inside Phase 06. The first GitHub Actions run is recorded (run `46216925296`, green on all four jobs). Close `backlog/compose-boot-verification_NOTE_27-11-26.md` on a Docker host and do the AC12 clean-checkout walkthrough. Do not claim a local container boot.
- Execute-agent start instruction: this phase is finished; do not re-implement. Docker is **not installed** — `docker compose config` and both image builds belong to the `images` CI job. Never run `db:reset`/`db:push`/`TRUNCATE`, never seed or migrate the dev `lumina` database destructively, and never send real mail (log/array mailers only).

**Next instruction:** none for this phase. The program is archived; open a new plan if the CI-observation or container-boot follow-ups are to be tracked as work.

---

## Validate Contract

Status: CONDITIONAL
Date: 27-11-26
Gate: CONDITIONAL — 0 FAILs, 11 concerns resolved (8 applied to this plan, 3 as execute-agent instructions, 4 accepted known gaps)

### Parallel strategy

Choice: **sequential** (1 agent)
Signals: **6/7** — S1 multi-package (frontend + backend + root infra), S2 API/auth surface, S3 3+ directions per decision, S4 phase 6 of 6, S6 container/gateway + secrets + auth, S7 15+ files. S5 absent (no explicit depth request).
Raw threshold would be `vc-team` at 4+, but subagent dispatch is unavailable in this environment (provider usage limit), so EXECUTE runs sequentially in one session. This is a **recorded deviation**, not a judgement that the plan is simple. Steps A → B → C → D are dependency-ordered anyway: the compose files consume the migrator and CLI from Step D, so most of the parallelism would have been illusory.

### Plan updates applied

- [x] P1 — Added root `.env.example` to Blast Radius and as Step A7 (the compose files consume variables that had no documented template).
- [x] P2 — Step D1 now states the `src/db/migrations` → `dist/migrations` copy and the `fileURLToPath(new URL("./migrations", import.meta.url))` resolution; without it the bundled migrator cannot find the journal.
- [x] P3 — Step A4 now states that the runtime stage needs root `package.json`, `package-lock.json` and both workspace `package.json` files for `npm ci --omit=dev` to work in a workspace install.
- [x] P4 — Steps A6 now set `TRUST_PROXY=false` explicitly in both compose files (Compose has no reverse proxy, so trusting `X-Forwarded-For` would be spoofable).
- [x] P5 — Step D2 pins the CLI gate to a **disposable** database with `MAIL_MAILER=log`; the original wording could have run it against dev `lumina` or smtp.
- [x] P6 — Step A3 fixes the ceiling at `PRODUCTION_LIMITER_MAX = 1000` for both keys so EXECUTE cannot improvise a different bound.
- [x] P7 — Step B1 pins action versions, the Node version, a `concurrency` cancel group and per-job `timeout-minutes`; B4 now requires recording a first-push failure instead of claiming a green.
- [x] P8 — Step A6 and the `images` job both require explicit `NEXT_PUBLIC_*` build args, so the frontend image can never fall back to `.env.local` demo defaults.

### Execute-agent instructions

- **A1 entry** — `/health/ready` must not break `/health`. Read `backend/tests/app.test.ts` first: if it asserts an exact response shape for `/health`, leave that route untouched and add the readiness route beside it.
- **A1 test** — prove the 503 path by pointing `DATABASE_URL` at a closed local port (for example `127.0.0.1:1`) rather than mocking. If postgres.js retries long enough to slow the suite, add an explicit short `connect_timeout` for the probe path only and record it.
- **A2** — `trustProxy` accepts `boolean | number | string | string[]`. Parse `TRUST_PROXY` as: `"false"`/unset → `false`, `"true"` → `true`, all-digits → `Number`, otherwise the raw string (Fastify parses comma-separated CIDRs). Add the key to `backend/.env.example` next to `HOST`.
- **A3** — apply the ceiling inside the existing `superRefine`, next to `checkProductionCors`/`checkProductionMail`, as a separate `checkProductionLimits` function so an early CORS return can never skip it (the file already documents that pattern).
- **A4 backend image** — do **not** copy `src/` into the runtime stage; copy `dist/` and `dist/migrations/` only. Run as a non-root user and `chown` the uploads volume path, or the first upload fails with `EACCES`.
- **A4 frontend image** — pass `NEXT_PUBLIC_*` as `ARG`/`ENV` **before** `next build`. Verify the build log does not print `Environments: .env.local`; if it does, the `.dockerignore` exclusion failed — stop and fix it before continuing.
- **A5** — `.dockerignore` must exclude `**/.env*` but keep `.env.example`. This is AC14 and the single most likely silent failure in the whole phase.
- **A6** — no literal secrets in either compose file. Every credential is `${VAR}` sourced from a gitignored `.env`; the prod override must fail loudly (compose `:?` syntax) when `JWT_SECRET`, `POSTGRES_PASSWORD`, `MAIL_*` or `APP_URL` are unset.
- **B1** — do not add a `docker compose up` step. D7 chose CI image builds, not a container boot; adding one would make the pipeline slow and flaky and is out of scope.
- **C1** — README must state plainly that the dev profile runs `NODE_ENV=development` with the `log` mailer, and that production requires TLS termination (the refresh cookie is `Secure` in production), SMTP, and `npm run admin:bootstrap` for the first admin.
- **D1** — `migrate()` is `migrate<TSchema>(db: PostgresJsDatabase<TSchema>, { migrationsFolder })`. Reuse `pgTypes` from `plugins/db.ts`; do not introduce a second parser config.
- **D2** — use `unusablePasswordHash()` from `lib/password`, not a real hash. `issueInvite(tx, userId, { now, cooldownSeconds })` and `deliverInvite({ mailer, env, log, user, token, actorRole })` are the reuse points; `actorRole` is `"admin"`.
- **Every step** — never run `db:reset`, `db:push`, `TRUNCATE`, or any destructive statement against dev `lumina`. Never send real mail. If a probe needs a database, use a disposable one created for the probe and drop it afterwards.

### Test gates

**Area 1 — backend health, trust proxy, limiter ceiling (`backend/src/app.ts`, `backend/src/config/env.ts`)**

- fully-automated: `npm run test --workspace @lumina/backend` exits 0
  Proves: `/health` unchanged and DB-free; `/health/ready` route exists and answers 503 on an unreachable DB; `TRUST_PROXY` parses `false`/`true`/number/CIDR; production rejects a limiter cap above 1000 and development accepts 100000.
  Does not prove: behaviour behind a real reverse proxy.
- hybrid: start a real backend on a free port against the local DB, `GET /health/ready` → 200 `{status:"ready"}`, then stop it. Port must be verified free before start and after stop.
- known-gap: proxy hop trust and real client-IP attribution — no proxy exists in the topology.

**Area 2 — bundle, migrator, first-admin CLI (`backend/package.json`, `backend/src/db/migrate.ts`, `backend/scripts/bootstrap-admin.ts`)**

- fully-automated: `npm run build:bundle` exits 0 and emits three `dist/*.mjs` files; the pure `assertBootstrapAllowed` test passes in the backend suite.
- hybrid: `node dist/index.mjs` with a free `PORT`, local `DATABASE_URL`, `MAIL_MAILER=log` → `/health` 200, then stop.
- hybrid: `db:migrate:runtime` against a **disposable** empty database → all 8 migrations applied; `__drizzle_migrations` has 8 rows.
- hybrid: `admin:bootstrap` twice against the same disposable database → first creates an `invited` admin and prints no secret; second refuses. `MAIL_MAILER=log` throughout.
- known-gap: migration runtime against a production-sized database.

**Area 3 — frontend standalone (`frontend/next.config.ts`)**

- fully-automated: `npm run build` exits 0 with `output: "standalone"` and emits `.next/standalone/server.js`.
- hybrid: `node .next/standalone/server.js` on a free port → the app root returns 200; then stop.
- regression: `npm run e2e:demo` still 6/6 (it uses `next dev`, so standalone must not change dev behaviour).
- known-gap: container-layer serving, image size, non-root permissions.

**Area 4 — Compose and CI (`docker-compose*.yml`, `.github/workflows/ci.yml`, `.dockerignore`)**

- fully-automated: `js-yaml` parse of all three files exits 0.
- CI (`images` job): `docker compose -f docker-compose.yml -f docker-compose.prod.yml config` succeeds; both `docker build` commands succeed; the frontend build log shows the expected `NEXT_PUBLIC_*` values.
- CI (`integration` + `e2e` jobs): migrate + seed + smoke green; API e2e green on the fresh seed.
- known-gap: `docker compose up` boot, container networking, volume ownership, and the production profile's real TLS login path. Not verifiable on this machine (no Docker) and deliberately out of the CI pipeline (D7).

**Area 5 — regression suite (after all steps)**

- `npm run typecheck` exits 0
- `npm run lint` exits 0
- `npm run test` exits 0
- `npm run build` exits 0
- `npm run smoke` exits 0 (18/18 domains; invites 139; baseline 1071 checks)
- `npm run e2e` exits 0 locally for demo; API may still show the 2 accepted dev-data quota failures, which the CI `e2e` job must prove green
- `git diff --check` clean; `backend/src/db` diff empty (no migration, `0008` stays free)

### High-risk pack

Required: **yes** — container/gateway, secrets, auth (first-admin bootstrap), and rate limiting are all touched.

Location: `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/harness/phase-06-ci-and-docker-compose/` (moves with the task folder on archive).

- `risk-gate.json` — classes: container/gateway, secrets, auth/identity, rate-limit; `mustStopBeforeFinalize: true`.
- `context-snippets.json` — every changed region with line anchors.
- `verification.json` — each gate above with command, exit code, and whether it was **local** or **CI-only**.
- `adversarial-validation.json` — at minimum: `.env.local` leaking into a build, missing `TRUST_PROXY` behind a proxy, a `100000` limiter cap reaching production, bootstrap run twice, migrate run twice, uploads volume unwritable, prod profile booted without SMTP.
- `review-decision.json` — verdict plus findings; `decision` and `userDecision` filled in by the user.

The phase report must state which gates were local and which were CI-only. Claiming a local container boot is a report defect.

### Backlog artifacts to create during durable capture

- `process/features/launch-readiness/backlog/retry-after-header_NOTE_27-11-26.md` — the deferred `Retry-After` item for both the global and invite limiters (carried from `auth-rate-limit-config`).
- `process/features/launch-readiness/backlog/compose-boot-verification_NOTE_27-11-26.md` — `docker compose up` has never been executed; record the untested surfaces (networking, volume ownership, prod TLS login) and the trigger to test them.
- Resolve and move `trust-proxy-and-limiter-store_NOTE_24-11-26.md` and `production-first-admin-bootstrap_NOTE_25-11-26.md` into the phase task folder; trim `auth-rate-limit-config_NOTE_24-11-26.md` to its remaining `Retry-After` scope.

### Known gaps on record

1. **No local Docker.** Compose and both images are CI-verified only. Accepted by the user at D7.
2. **No `gh` CLI.** The workflow's first green must be observed on GitHub; the phase report records the run reference.
3. **`Retry-After` deferred** — both limiters still return 429 without the header. Backlog note above.
4. **Production TLS login path not exercised** — `secure: NODE_ENV === "production"` means the prod profile requires TLS termination; the README documents it, no gate proves it.
5. **`sameSite: "lax"`** — split-origin deployments remain unsupported; the chosen topology is same-site or reverse-proxied.
6. **In-memory limiter store** — per-process by design; correct for the single API container this phase ships. `invite-budget-in-memory_NOTE_26-11-26.md` already tracks it.
7. **No real SMTP in any gate** — every gate uses `log` or `array`.
8. **`docker compose up` never executed** — see the backlog note above.

### Accepted by

**User — 28-11-26.** The user selected "ENTER EXECUTE MODE — approve Steps A–D" in the orchestrator session, accepting the CONDITIONAL gate, the eight applied plan updates (P1–P8), the eleven execute-agent instructions, the four CI-only gates, and known gaps 1–8 as written. Recorded 28-11-26 (approved 27-11-26 in session).

**Next instruction:** await explicit `ENTER EXECUTE MODE — approve Steps A–D`, then execute sequentially A → B → C → D.
