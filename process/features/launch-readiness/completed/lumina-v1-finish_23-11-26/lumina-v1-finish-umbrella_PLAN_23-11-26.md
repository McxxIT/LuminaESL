---
name: plan:lumina-v1-finish-umbrella
description: "Lumina ESL v1 Finish — umbrella/orchestration plan for the 6-phase launch-readiness program"
date: 23-11-26
metadata:
  node_type: memory
  type: plan
  feature: launch-readiness
  phase: umbrella
---

# Lumina ESL v1 Finish — Umbrella Plan

**Date:** 23-11-26
**Complexity:** COMPLEX
**Status:** ✅ COMPLETE (CI-verified) — all 6 phases done; first CI run green 29-11-26; container boot + AC12 open; program archived 29-11-26

- Program type: PHASE PROGRAM (6 phases, sequential with gated joins)
- Date: 23-11-26
- Feature folder: `process/features/launch-readiness/`
- Program folder (flat): `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/`

---

## Program Goal Charter

```
Lumina ESL v1 Finish — Program Goal Charter

North star:
- Take Lumina ESL from its completed local-MVP backend cutover to a hardened, feature-complete,
  CI-verified, Docker-runnable v1 release across all four roles.

Definition of done (an unattended agent or clean checkout must be able to do all of these):
1. Apply all Drizzle migrations (including 0004+) cleanly on dev `lumina` and fresh Postgres DBs,
   and run `npm run smoke` and `npm run e2e` directly without database overrides.
2. Enforce per-record upload download authorization and staff-only credit top-ups in API mode,
   plus hardened auth lifecycle (password change/admin reset, auth rate limits, token cleanup,
   production cookie/CORS).
3. Manage reusable Curriculum Library materials (admin/manager upload -> teacher attach to
   lesson/booking -> student/parent view/download) in both API and demo modes.
4. Pass parity polish (rebook semantics, "credits" copy, 390px mobile tabs) and automated frontend
   Vitest unit tests alongside backend Vitest, live smoke, and Playwright e2e suites.
5. Boot the full stack (Postgres + Fastify API + Next.js web) via `docker compose up` and run the
   full automated gate suite in GitHub Actions CI from a clean checkout.

What "verified" means (program level):
- Every phase has its own validate-contract written before EXECUTE, all in-blast-radius automated
  and hybrid gates green, regression checks recorded against overlapping prior surfaces, a durable
  phase report written, and separate execution vs. process commits on `developing`.
- validate-contract gates must be recorded alongside phase gates and regression evidence for a
  phase to reach VERIFIED. A phase without a validate-contract (or documented skip reason)
  cannot be marked VERIFIED.

Scope tiers -> phase mapping:
- Tier 1 Foundation & Data Integrity -> Phase 01 (Dev DB migration 0004 alignment)
- Tier 2 Security, Billing & Auth Hardening -> Phases 02, 03
- Tier 3 Product Completion & Test Depth -> Phases 04 (Curriculum Library), 05 (Polish + Vitest)
- Tier 4 Packaging & Automated CI -> Phase 06 (CI + Docker Compose)
- This program retires Tiers 1-4.

Explicitly out of scope (deferred tier — v1.1+):
- Cloud hosting deployment (Vercel / VPS / managed Postgres provisioning)
- External cloud object storage (S3 / R2) — v1 keeps persistent local/Docker `UPLOAD_DIR` volume
- Real payment provider integration (Stripe Checkout / webhooks) — v1 uses staff-managed credits
- External email delivery provider (SMTP / Resend) — v1 uses self-service password change +
  admin-issued password reset with a clean hook for future email delivery

Hard safety constraints (non-negotiable, per phase):
- NEVER run `db:reset`, `db:push`, or `TRUNCATE` as a verification gate or without explicit approval.
- NEVER silently delete or merge dev `lumina` rows; Phase 01 cleanup requires explicit user
  approval of the exact row IDs and a pre-change backup/snapshot.
- Keep `NEXT_PUBLIC_DEMO_MODE` (mock/local) strictly separate from real JWT/API auth; zero demo
  data leakage into API mode.
- Keep Drizzle migrations in `backend/src/db/migrations/` synced with `schema.ts`, API routes,
  `frontend/app/lib/school/types.ts`, and `backend/tests/contract.test.ts`.
- Commit directly on `developing` (solo-dev repo rule); commit each phase's execution changes
  before starting the next phase and keep process/plan/context commits separate.
```

---

## Stable Program Goal (copy-paste this to start autonomous execution)

```
SESSION GOAL: launch-readiness — Lumina ESL v1 Finish
Ref: process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md

TARGET: Complete Phases 01-06 until:
- Dev `lumina` is aligned on migration 0004+, upload downloads are scoped, student self-purchase
  is staff-managed in API mode, auth lifecycle is hardened, Curriculum Library + polish + Vitest
  are shipped, and Docker Compose + GitHub Actions CI are green.
- All phase exit gates, regression checks, and validators exit 0.
- Test tiers: automated (iterate-until-green) / hybrid (fix-if-in-blast-radius) / agent-probe (record-judgment)

AUTONOMY: Before ANY subagent spawn, read:
1. Umbrella ## Current Execution State -> loop step + validate-contract status
2. Phase plan ## Phase Loop Progress -> first unchecked box = next subagent to spawn

PER-PHASE LOOP (7-step inner loop `R -> I -> P -> PVL -> E -> EVL -> UP`, never skip, never reorder; SKIPS SPEC — SPEC runs once in the outer program loop):
  1. RESEARCH -> 2. INNOVATE -> 3. PLAN-SUPPLEMENT -> 4. PVL -> 5. EXECUTE -> 6. EVL -> 7. UPDATE-PROCESS
- PLAN-SUPPLEMENT: plan-agent writes research/innovate gaps into phase plan (or marks "n/a — clean")
- PVL NEVER skipped; contract must follow example-validate-output.md full format; partial contract = blocked
- Every subagent FIRST ACTION: vc-context-discovery + vc-plan-discovery
- Every phase-END: invoke vc-agent-strategy-compare for next step strategy recommendation

HARD STOPS (pause, wait for user):
- Any destructive DB mutation on dev `lumina` without explicit row-level approval (Phase 01)
- Irreversible/outward-facing action without explicit validate-contract instruction
- Net gate = BLOCKED with no backlog resolution path
- Validate-contract is placeholder and vc-validate-agent cannot run

SAFETY (never override):
- Never run `db:reset`, `db:push`, or `TRUNCATE` as a verification gate
- Keep demo mode strictly fenced from API mode; keep schema/migrations/types/contract tests synced
- Commit each phase on `developing` before advancing; execution and process commits separate

TEST GATES (every phase exit):
  npm run typecheck
  npm run lint
  npm run test --workspace @lumina/backend
  npm run smoke
  npm run e2e
  node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs
  node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs
  node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs
  node .claude/skills/vc-generate-phase-program/scripts/validate-umbrella-artifact.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md
  node .claude/skills/vc-generate-phase-program/scripts/validate-phase-stub.mjs

VALIDATE CONTRACT: Per-phase contracts written by vc-validate-agent into each phase plan before EXECUTE.

START: Phase 01, loop step RESEARCH (pending). Spawn vc-research-agent for Phase 01.
```

---

## Phase Ordering

| Phase | Plan file | Scope summary | Depends on |
|---|---|---|---|
| 0 (pre-program) | this file | Confirm folder structure, baseline audit, create umbrella + 6 phase stubs + registry | — |
| 01 — Dev DB Migration 0004 Alignment | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-01-dev-db-migration-0004_PLAN_23-11-26.md` | Reviewed cleanup of 13 duplicate test-residue rows in dev `lumina`, apply migration `0004`, confirm default `smoke`/`e2e` pass | Phase 0 |
| 02 — Security & Staff-Managed Credits | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-02-security-and-credits-policy_PLAN_23-11-26.md` | Per-record authorization on `GET /uploads/:id{,/download}` + staff-only credits in API mode (disable student self-purchase) | Phase 01 |
| 03 — Auth & Account Lifecycle Hardening | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-03-auth-lifecycle-hardening_PLAN_23-11-26.md` | Password change + admin password reset, login/refresh rate limits, expired refresh-token cleanup, production cookie/CORS hardening | Phase 02 |
| 04 — Curriculum Library | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-04-curriculum-library_PLAN_23-11-26.md` | Reusable shared materials library (admin/manager upload -> teacher attach to lesson/booking -> student/parent view/download) | Phase 02 |
| 05 — Parity Polish & Frontend Unit Tests | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-05-parity-polish-and-unit-tests_PLAN_23-11-26.md` | Rebook enrichment, "credits" copy cleanup, 390px mobile tab fixes, and frontend Vitest runner for local school services | Phase 04 |
| 06 — CI & Docker Compose Packaging | `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md` | Dockerfiles + `docker-compose.yml` (Postgres + API + Web + volume + readiness) + GitHub Actions CI running full gates | Phases 01–05 |

### Join Conditions

- Phase 01 MUST NOT start until Phase 0 scaffold and validators pass.
- Phase 02 MUST NOT start until Phase 01 exit gate passes (default dev DB is migrated and green).
- Phase 03 MUST NOT start until Phase 02 exit gate passes.
- Phase 04 MUST NOT start until Phase 02 exit gate passes (Curriculum Library downloads build on Phase 02's upload scoping); sequential order runs Phase 03 before Phase 04.
- Phase 05 MUST NOT start until Phase 04 exit gate passes so unit tests and copy/UI polish cover the finished Curriculum Library too.
- Phase 06 MUST NOT start until Phases 01–05 exit gates all pass so CI and Docker package the final app and full test suite.

---

## Per-Phase Entry / Exit Gates

| Phase | Entry | Exit gate |
|---|---|---|
| 0 | User approval of kickoff recommendation | Umbrella + 6 phase stubs + blast-radius registry created; context feature list updated; umbrella & stub validators exit 0 |
| 01 | Phase 0 complete | User-approved cleanup executed on dev `lumina` after snapshot; `0004` applied; `npm run smoke` (14/14) and `npm run e2e` (23 API + 3 demo) pass without `DATABASE_URL` override |
| 02 | Phase 01 exit met | Unauthorized `/uploads/:id{,/download}` returns 403; authorized roles download identical bytes; student `POST /credits` purchase rejected in API mode (403) while admin/manager credits work; demo mode intact; smoke + e2e green |
| 03 | Phase 02 exit met | Self-service password change + admin reset verified (revokes old refresh tokens); login/refresh rate limits & expired-token cleanup tested; prod cookie/CORS config verified; unit + smoke + e2e green |
| 04 | Phase 03 exit met | Migration applied; admin/manager CRUD on library items; teacher attaches item to lesson/booking; student views/downloads via Phase 02 scoped download; unauthorized user gets 403; demo parity + smoke + e2e green |
| 05 | Phase 04 exit met | Rebook semantics aligned & asserted in smoke; visible "credit hours" copy updated to "credits"; 390px tab overflow fixed; `npm run test --workspace @lumina/frontend` passes Vitest service tests; e2e green |
| 06 | Phases 01–05 exits met | `docker compose up --build` boots Postgres + API + Web healthy with migrations/seed and persistent uploads; GitHub Actions workflow YAML valid and covers typecheck, lint, backend+frontend tests, migrate, seed, smoke, e2e; README clean-checkout steps verified |

**Phase 06 exit-gate amendment (29-11-26).** The row above was written before RESEARCH established that no Docker binary exists on this machine. Per decision D7 the exit gate became: YAML validity, `npm run build`, the Docker-free boot probes, the full local gate suite, and the CI `images` job as the authoritative Docker proof. As shipped, the workflow is valid YAML, the local gates are green, and **GitHub Actions run `46216925296` is green on all four jobs** — including the merged `docker compose config`, both image builds and the image-content assertions. `docker compose up --build` has still **never** been executed, so the gate is **MET for build and CI** and **open for boot** — see `phase-06-ci-and-docker-compose_REPORT_23-11-26.md` and `backlog/compose-boot-verification_NOTE_27-11-26.md`.

---

## Per-Phase Loop

Each phase executes the canonical 7-step inner loop `R → I → P → PVL → E → EVL → UP`. This inner loop SKIPS SPEC — the program charter governs all 6 phases.

1. **RESEARCH** — read phase plan, prior phase reports, context docs, and live code/DB state; document findings
2. **INNOVATE** — decide approach; write Decision Summary (chosen approach + rejected alternatives)
3. **PLAN-SUPPLEMENT** — update phase plan checklist/touchpoints from research/innovate (or mark `"n/a — research clean"`)
4. **PVL** — full V1–V7 validation; write `## Validate Contract` into the phase plan before EXECUTE
5. **EXECUTE** — implement approved phase scope only; run per-section test gates inline
6. **EVL** — independently verify phase test gates + regression checks against overlapping prior phases
7. **UPDATE-PROCESS** — write phase report to Durable Report Destinations, update context docs, commit execution & process changes separately, rewrite `## Current Execution State` below

**PVL is NEVER skipped.** A placeholder `## Validate Contract` = blocked.

---

## Global Constraints

- Never run `db:reset`, `db:push`, or `TRUNCATE` as a verification gate.
- Never silently mutate or delete dev `lumina` data; require explicit user approval and snapshot first.
- Keep `NEXT_PUBLIC_DEMO_MODE` strictly separated from API/JWT auth (`isApiDataMode()`).
- Keep `backend/src/db/schema.ts`, generated Drizzle migrations, `backend/src/routes/*`, `frontend/app/lib/school/types.ts`, and `backend/tests/contract.test.ts` strictly in sync.
- Commit directly on `developing` after each phase; keep execution commits separate from process/context commits.
- Blast-radius ownership across phases is tracked in `phase-blast-radius-registry.md`.

---

## Durable Report Destinations

| Phase | Report path (flat inside program task folder) |
|---|---|
| 0 (pre-program) | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md` (this file) |
| 01 — Dev DB Migration 0004 Alignment | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-01-dev-db-migration-0004_REPORT_23-11-26.md` |
| 02 — Security & Staff-Managed Credits | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-02-security-and-credits-policy_REPORT_23-11-26.md` |
| 03 — Auth & Account Lifecycle Hardening | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-03-auth-lifecycle-hardening_REPORT_24-11-26.md` |
| 04 — Curriculum Library | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-04-curriculum-library_REPORT_23-11-26.md` |
| 05 — Parity Polish & Frontend Unit Tests | `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-05-parity-polish-and-unit-tests_REPORT_23-11-26.md` |
| 06 — CI & Docker Compose Packaging | `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_REPORT_23-11-26.md` |

**Archive note (29-11-26):** the program folder moved from `active/` to `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/`. Every path in this file is written relative to the program folder, so prefix the new location when resolving one.

---

## Program Status Table

| Phase | Status |
|---|---|
| 0 — Pre-program (scaffold & baseline) | ✅ COMPLETE |
| 01 — Dev DB Migration 0004 Alignment | ✅ VERIFIED |
| 02 — Security & Staff-Managed Credits | ✅ VERIFIED |
| 03 — Auth & Account Lifecycle Hardening | ✅ VERIFIED (with gaps: P3-13; review approved-with-concerns) |
| 04 — Curriculum Library | ✅ VERIFIED (with gaps: AC-11 API-mode visual probe pending; review approved-with-concerns) |
| 05 — Parity Polish & Frontend Unit Tests | ✅ VERIFIED (with gaps: residuals tracked in `backlog/phase-05-review-residuals_NOTE_25-11-26.md`; review approved-with-concerns) |
| 06 — CI & Docker Compose Packaging | ✅ COMPLETE, CI-VERIFIED (29-11-26) — local gates green (backend 131, frontend 87, smoke 18/18, e2e API 33/33 + demo 6/6, bundle/standalone/migrator/bootstrap probes) and GitHub Actions run `46216925296` green on all four jobs, including `docker compose config`, both image builds and the image-content assertions; review approved-with-concerns (in-session); `docker compose up` and AC12 still open; program archived to `completed/lumina-v1-finish_23-11-26/` |

Status values: ⏳ PLANNED | 🔨 CODE DONE | 🧪 TESTING | ✅ VERIFIED | 🚧 BLOCKED | ✅ COMPLETE

---

## Touchpoints

- Phase 01: dev PostgreSQL `lumina` (backup + reviewed cleanup + `db:migrate`), `process/context/{all-context.md,database/*,tests/all-tests.md}`, `booking-credit-concurrency_NOTE_18-11-26.md`
- Phase 02: `backend/src/routes/{uploads,credits}.ts`, `backend/src/lib/scope.ts`, `backend/scripts/smoke.ts`, `backend/tests/contract.test.ts`, `frontend/app/components/student/StudentBilling.tsx`, `frontend/e2e/api/{uploads,booking,credit-concurrency}.spec.ts`
- Phase 03: `backend/src/routes/{auth,users}.ts`, `backend/src/plugins/auth.ts`, `backend/src/config/env.ts`, `backend/src/app.ts`, `frontend/app/lib/api/auth.ts`, `frontend/app/components/{manager,teacher,student}/*Settings.tsx`, `backend/tests/*`, `frontend/e2e/api/auth.spec.ts`
- Phase 04: `backend/src/db/{schema.ts,migrations/0005_*.sql}`, `backend/src/routes/{library,lessons,school,uploads}.ts`, `frontend/app/lib/school/{types,store,seed,services/*,api/*}.ts`, `frontend/app/components/{manager,teacher,student}/*`, `backend/scripts/smoke.ts`, `frontend/e2e/api/*`
- Phase 05: `backend/src/routes/lessons.ts`, `backend/scripts/smoke.ts`, `frontend/package.json`, `frontend/vitest.config.ts`, `frontend/tests/*`, `frontend/app/{globals.css,lib/data.ts,components/**/*}`
- Phase 06: `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.github/workflows/ci.yml`, `README.md`, `backend/src/app.ts` (readiness probe)

---

## Public Contracts

- Existing API routes under `/api/v1` keep backward-compatible response shapes unless explicitly noted per phase (Phase 02 changes unauthorized `/uploads/:id{,/download}` from `200` to `403` and student `POST /credits` purchase from `201` to `403` in API mode; Phase 03 adds password change/reset routes; Phase 04 adds Curriculum Library endpoints and optional `libraryItemIds` on lessons).
- Demo mode (`NEXT_PUBLIC_DEMO_MODE !== "false"`) remains fully offline with zero `/api/v1/` calls.

---

## Blast Radius

Full phase-by-phase ownership and overlap rules are maintained in:
- `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-blast-radius-registry.md`

---

## Verification Evidence

```powershell
# Baseline repo + harness validators (Phase 0)
node .claude/skills/vc-generate-phase-program/scripts/validate-umbrella-artifact.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md
node .claude/skills/vc-generate-phase-program/scripts/validate-phase-stub.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-01-dev-db-migration-0004_PLAN_23-11-26.md
node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs
node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs
node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs
# Expected: 0 failures on umbrella, all 6 phase stubs, plan inventory, and all-context
```

---

## Resume and Execution Handoff

- Selected plan file path: `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md`
- Last completed phase: Phase 06 (CI & Docker Compose Packaging), 29-11-26 — all six phases of the program are done and the folder is archived to `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/`
- Validate-contract status: Phase 01 PASS, Phase 02 PASS, Phase 03 PASS, Phase 04 PASS, Phase 05 PASS, Phase 06 CONDITIONAL PASS (accepted 28-11-26); follow-ups #1, #2 and #3 PASS (all archived)
- Next step for a fresh agent: the program is closed and CI-verified. Read `completed/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_REPORT_23-11-26.md` first. Two things remain outside the program: (a) the first GitHub Actions run is **done** — run `46216925296` on `b48a9b3`, success on all four jobs, recorded in `harness/phase-06-ci-and-docker-compose/verification.json` (`ciRuns`) and the report; (b) `docker compose up` has never executed anywhere (`backlog/compose-boot-verification_NOTE_27-11-26.md`) and AC12 (clean-checkout walkthrough) is not done. Do not describe the stack as "verified running" until (b) exists — the images are verified to *build*, not to *boot*.
- Current phase: none — program complete
- Next action: none inside this program; open a new plan for the CI-observation and container-boot follow-ups if they are to be tracked as work
- Execute-agent start instruction: the program is finished; do not re-implement. Never run `db:reset`/`db:push`/`TRUNCATE`, never touch dev `lumina` destructively, never send real mail (log/array only), and never claim a local container boot — Docker is not installed on this machine.

---

## Current Execution State

Last updated: 29-11-26
Program status: ✅ COMPLETE (with CI-only gaps) — all 6 phases done; folder archived to `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/`
Phase 06 name: CI & Docker Compose Packaging
Phase 06 status: ✅ COMPLETE, CI-VERIFIED (29-11-26) — Steps A-D shipped: `/health/ready`; env-driven `TRUST_PROXY` (default `false`, hop counts rejected because Fastify 5 fails closed on hop-only trust); `PRODUCTION_LIMITER_MAX = 1000`; multi-stage `backend/Dockerfile` (esbuild bundle + prod deps, non-root) and standalone `frontend/Dockerfile`; `.dockerignore` (excludes `**/.env*`); `docker-compose.yml` (dev, log mailer) + `docker-compose.prod.yml` (required secrets, SMTP/TLS); root `.env.example`; `src/db/migrate.ts` + `db:migrate:runtime`; `scripts/bootstrap-admin.ts` + `admin:bootstrap`; four-job `.github/workflows/ci.yml`; rewritten `README.md`
Phase 06 EVL: green locally 29-11-26 (in-session; subagent dispatch unavailable): typecheck, lint, root tests 14/87 frontend + 15/131 backend, build (standalone), bundle boot, standalone boot, migrator 8/8 idempotent, bootstrap create+refuse probe, smoke 18/18 (1071 checks), e2e API 33/33 on a fresh disposable seed + demo 6/6, three YAML files parsed, `git diff --check`, migrations untouched (`0008` free), risk pack 0 failures / 0 warnings
Phase 06 unproven: `docker compose up` has never run (no Docker binary here, so container networking, uploads volume ownership and the production TLS login path are unexercised) and AC12 (clean-checkout walkthrough) is not done. `docker compose config`, both image builds, the image-content assertions and the fresh-seed e2e suite **are** proven — GitHub Actions run `46216925296` on `b48a9b3` completed success on all four jobs on 29-11-26
Phase 06 report: process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_REPORT_23-11-26.md
Phase 06 review: approved-with-concerns, in-session self-review (subagent dispatch unavailable — recorded in the pack); 0 Critical/High/Medium findings, 7 non-blocking
Next phase: none — the program is complete and CI-verified. Follow-ups live outside it: `docker compose up` (`backlog/compose-boot-verification_NOTE_27-11-26.md`), the AC12 clean-checkout walkthrough, `Retry-After` (`backlog/retry-after-header_NOTE_27-11-26.md`), shared limiter store (`backlog/invite-budget-in-memory_NOTE_26-11-26.md`)
Current loop step: none — Phase 06 Step 7 UPDATE PROCESS complete 29-11-26
Validate-contract status: Phase 01 PASS; Phase 02 PASS; Phase 03 PASS; Phase 04 PASS (Step F supplement PASS); Phase 05 PASS (inner PVL, 24-11-26); follow-up #1 PASS; follow-up #2 PASS; follow-up #3 PASS; Phase 06 CONDITIONAL PASS (27-11-26), accepted by the user 28-11-26
Program Net Gate: CONDITIONAL PASS — every phase verified with recorded gaps. Phase 06's AC11 (CI fresh-seed e2e) is now MET by GitHub Actions run `46216925296`; AC12 (clean-checkout walkthrough) and `docker compose up` remain open, which is what keeps the gate CONDITIONAL rather than PASS
Latest validator run: 29-11-26 — Phase 06 UPDATE PROCESS: plan-inventory 0 failures / 0 warnings (0 active, 18 completed), umbrella state 0/0 (completed path), phase-reports 0/0, risk-artifacts 0/0, all-context 0/0, context-discovery only the accepted `.agents/skills` non-symlink deviation, `git diff --check` clean. `validate-backlog-notes.mjs` reports 25 pre-existing failures in 16 untouched notes (they use `OPEN`/`done`/`observation`/`RESOLVED`; the contract wants `BLOCKED`/`done-with-gap`) — both notes created by this phase were written as `BLOCKED` and pass. `validate-plan-artifact.mjs --strict` no longer applies: the plan is archived, and the validator only accepts `process/features/*/active/` paths.
Carry-ins after the program: CI keeps the fresh-seed e2e proof (`backlog/e2e-api-cache-quota_NOTE_26-11-26.md`); `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` / `INVITE_SEND_MAX_PER_HOUR` stay at 100000 in the workflow only, and production rejects limiter caps above 1000; production needs TLS termination, SMTP and `admin:bootstrap` before first use; keep the retained-but-403 README wording; unscheduled backlog — legacy self-registered accounts, frontend createLibraryItem unit test, upload write-path hardening, POST /requests attachment ownership, orphaned uploads, lesson-plan-attach items 2-4, the two-validator mismatch in the high-risk pack harness, invite-budget-in-memory, compose-boot-verification, retry-after-header

Loop step values: RESEARCH | INNOVATE | PLAN-SUPPLEMENT | PVL | EXECUTE | EVL | UPDATE-PROCESS
Orchestrator rule: read "Current loop step" and "validate-contract status" before spawning any subagent. Never spawn execute-agent when loop step is RESEARCH, INNOVATE, PLAN-SUPPLEMENT, or PVL.

Note: The Stable Program Goal above is fixed. This section is the only part that changes — update-process-agent rewrites it after every phase closeout (overwrite, not append — git history is the audit log).

---

## Validate Contract

(placeholder — per-phase validate-contracts live inside each `phase-0N-*_PLAN_23-11-26.md` and are written by vc-validate-agent before each phase's EXECUTE)
