---
name: context:all-context
description: "Root context router: repo architecture, stack, structure, conventions, testing gates, and routing to the context groups"
keywords: context router, architecture, repository structure, technology stack, conventions, lumina esl, where to look, backend, frontend, postgres, cutover
related: [context:all-planning, context:all-tests, context:all-database, context:all-auth, context:all-uxui]
metadata:
  read_when: any substantial planning, research, review, or implementation task
date: 18-11-26
---
# lumina-esl - All Context

Last updated: 2026-12-06

**Lumina ESL is a real ESL (English as a second language) school management platform** for institution admins, managers, teachers, and students (parents act through the student account; they are not a login role). Lessons are **1:1 and 25 minutes**; each student is enrolled with one teacher in a curriculum course, and each booked lesson consumes the next lesson plan. No group classes. Billing is **credit-based**. Staff is two-level: admin creates managers and assigns teachers; each manager sees only their own teachers, students, and approvals; admin sees everything. Virtual classrooms use flexible meeting links (ClassIn / Zoom / Google Meet, no paid SDKs) stored in `lessons.roomCode`.

This file is the root context entrypoint for the repo.

Use it for two things:

1. quick routing to the right context pack or root file
2. broad architecture and repository understanding

Start here before loading deeper context files.

---

## How This File Works (the `all-*.md` Convention)

Every `process/context/` directory has one `all-*.md` entrypoint that acts as an attachable quick router for that domain. This root file (`all-context.md`) is the top-level router. Context groups each have their own `all-{group}.md` entrypoint.

**The pattern:**

```
process/context/
  all-context.md                      <-- THIS FILE: root router
  planning/
    all-planning.md                   <-- group router for planning
  tests/
    all-tests.md                      <-- group router for tests
  database/
    all-database.md                   <-- group router for database
  auth/
    all-auth.md                       <-- group router for auth
  uxui/
    all-uxui.md                       <-- group router for UI/UX
```

**How agents use it:**

1. Agent reads `all-context.md` first (this file)
2. Finds the relevant context group from the routing tables below
3. Reads that group's `all-{group}.md` entrypoint
4. Only then loads the specific deep doc needed

This layered routing keeps context windows small. Never load the whole `process/context/` tree.

**What each `all-{group}.md` must contain:**

- Scope (what the group covers and does NOT cover)
- Read-when rules (when an agent should load this group)
- Quick procedures or decision rules
- Source paths (list of deeper docs in the group)
- Update triggers (when to refresh this group's content)
- Routing to deeper docs within the group

---

## Quick Start

For most substantial tasks:

1. read this file first
2. choose the smallest relevant root file or context group from the tables below
3. only then load deeper files

---

## Current Root Entry Points

<!-- The two tables below (Root Entry Points + Context Groups) are GENERATED from each
     context doc's frontmatter by `discover-context.mjs --emit-routing`. Do NOT hand-edit
     between the GENERATED markers — your edits will be overwritten on the next rebuild.
     To change a row, edit the owning doc's frontmatter (description / keywords) and re-emit.
     `--check-routing` fails lint if this block drifts from the frontmatter on disk. -->

<!-- GENERATED:routing -->
| File | Read when |
|---|---|
| `process/context/all-context.md` | any substantial planning, research, review, or implementation task |
| `process/context/auth/all-auth.md` | JWT + refresh-cookie auth, role scoping, and demo-vs-API mode — the auth group entrypoint/router |
| `process/context/database/all-database.md` | Drizzle/PostgreSQL schema, migrations, seed/reset, and booking/credit integrity — the database group entrypoint/router |
| `process/context/planning/all-planning.md` | creating, resuming, or archiving a plan |
| `process/context/tests/all-tests.md` | testing, verification gates, or debugging runtime failures |
| `process/context/uxui/all-uxui.md` | Next.js 16 / React 19 / Tailwind 4 frontend: app shell, role components, school data layer, styling — the uxui group entrypoint/router |

## Current Context Groups

| Group | Entry point | Scope |
|---|---|---|
| `auth/` | `process/context/auth/all-auth.md` | JWT + refresh-cookie auth, role scoping, and demo-vs-API mode — the auth group entrypoint/router |
| `database/` | `process/context/database/all-database.md` | Drizzle/PostgreSQL schema, migrations, seed/reset, and booking/credit integrity — the database group entrypoint/router |
| `planning/` | `process/context/planning/all-planning.md` | Plan formats, task folders, and the existing cutover and feature plans |
| `tests/` | `process/context/tests/all-tests.md` | Test and verification guide: backend vitest, browser parity suite (`npm run e2e`), per-domain API smoke, gates, and known gaps |
| `uxui/` | `process/context/uxui/all-uxui.md` | Next.js 16 / React 19 / Tailwind 4 frontend: app shell, role components, school data layer, styling — the uxui group entrypoint/router |
<!-- /GENERATED:routing -->

## Task Routing Table

| Task type | Load first | Then load |
|---|---|---|
| schema change / migration | `all-context.md`, `database/all-database.md` | feature `curriculum` or `lessons-scheduling` plans |
| booking, slots, credits, refunds | `all-context.md`, `database/all-database.md` | `process/features/lessons-scheduling/`, `process/features/people-billing/` |
| auth, login, roles, demo-mode switching | `all-context.md`, `auth/all-auth.md` | `frontend/CUTOVER_PROGRESS.md` |
| role screens / UI components | `all-context.md`, `uxui/all-uxui.md` | `frontend/ADMIN_PLAN.md`, `frontend/PROGRESS.md` |
| data-layer service (local + api branches) | `all-context.md`, `uxui/all-uxui.md` | `process/features/backend-cutover/` |
| tests / verification / debugging | `all-context.md`, `tests/all-tests.md` | smallest domain doc for the failure |
| planning / new plan | `all-context.md`, `planning/all-planning.md` | `process/features/*/active/` |
| curriculum / lesson plans / Curriculum Library | `all-context.md`, `database/all-database.md` | `process/features/curriculum/` |
| context maintenance | `all-context.md` | run `vc-audit-context` after edits |

## Feature Folders

| Folder | Scope |
|---|---|
| `process/features/backend-cutover/` | Frontend local-store to backend API cutover (Steps A-D, B3 domain slices) |
| `process/features/curriculum/` | Courses, units, lesson plans, attachments; the Curriculum Library (built in launch-readiness Phase 04) is documented in the database, auth, and uxui groups |
| `process/features/launch-readiness/` | v1 finish program — **complete and archived** 29-11-26 (`completed/lumina-v1-finish_23-11-26/`): dev DB 0004 alignment, upload scoping & staff credits, auth hardening, Curriculum Library, polish/Vitest, CI & Docker Compose. Open carry-overs live in its `backlog/` |
| `process/features/lessons-scheduling/` | Bookings, slot openings, lessons, ratings, room codes, homework/assignments, notifications |
| `process/features/people-billing/` | Users/roles, managers, approvals/requests, enrollments, profiles, credits/billing |
| `process/features/school-settings/` | Settings integrity + school branding: server-persisted preferences, dark mode, compact/timezone display, admin-editable name + logo, and email notifications (program `settings-branding_11-12-26/`) |

## Context Group Lifecycle

Context groups are durable knowledge domains, not feature folders.

Create a group when:

- a topic has 3+ durable docs
- a single doc exceeds roughly 800 lines with separable subtopics
- multiple agents repeatedly need only one slice of a large context file
- the topic maps to a stable operational domain (tests, infra, database, auth, UI, workflows, etc.)

Do not create a group when:

- the content is a temporary report
- the content is a plan or execution artifact
- the topic is feature-specific and belongs in `process/features/...`

Move or split one group at a time. Use `all-{group}.md` entrypoints. Run the `audit-context` skill after every context organization change.

## Naming Convention

There are no `README.md` files inside `process/context/`.

Canonical entrypoints use `all-*.md`:

- root: `process/context/all-context.md`
- group: `process/context/{group}/all-{group}.md`

Each `all-{group}.md` file should act as the attachable quick router for that domain:

- tell the agent what the group covers
- give quick procedures and decision rules
- route to smaller deeper files

## Context Update Protocol

When durable project knowledge changes:

1. update the smallest relevant context file
2. update this file if routing, ownership, naming, or groups changed
3. update the owning `all-{group}.md` entrypoint when a group exists
4. run `audit-context`

---

## Repository Structure

```
esl/                          -- npm workspaces monorepo "lumina-esl"
  package.json                -- root scripts: dev, build, typecheck, lint, test, db:*
  docker-compose.yml          -- development profile: Postgres 17 + one-shot migrate + api + web
  docker-compose.prod.yml     -- production overlay: NODE_ENV=production, `:?` required secrets, SMTP/TLS
  .dockerignore               -- excludes **/.env* (frontend/.env.local must never reach an image build)
  .env.example                -- every variable the Compose files consume (placeholders only)
  .github/workflows/ci.yml    -- static / integration / e2e / images jobs
  frontend/                   -- @lumina/frontend (Next.js 16 App Router)
    Dockerfile                -- standalone output, NEXT_PUBLIC_* build args, non-root
    next.config.ts            -- output: "standalone"
    app/
      page.tsx, layout.tsx
      components/             -- LuminaApp.tsx shell + admin/ manager/ teacher/ student/ shared/
      lib/
        api/                  -- fetch client, ApiError, auth, types
        auth/                 -- mode.ts (demo/data-source flags), session.ts
        hooks/                -- useAuth, useCurrentUser, useSchool, ...
        school/               -- store, adapter, repositories, selectors, permissions, seed
          services/           -- ServiceResult services (local + api branches)
          api/                -- API-mode calls (bootstrap, bookings, credits, ...)
    ADMIN_PLAN.md, CUTOVER_PLAN.md, CUTOVER_PROGRESS.md, PROGRESS.md
  backend/                    -- @lumina/backend (Fastify 5, ESM)
    Dockerfile                -- builder (esbuild bundle) + runtime (npm ci --omit=dev, non-root)
    scripts/                  -- smoke.ts, bootstrap-admin.ts
    src/
      index.ts, app.ts        -- entry + buildApp({env}); GET /health (DB-free), GET /health/ready
      config/env.ts           -- Zod env schema, TRUST_PROXY, PRODUCTION_LIMITER_MAX
      plugins/                -- db.ts, auth.ts
      routes/                 -- auth users students teachers courses enrollments lessons
                                 bookings requests assignments credits notifications
                                 uploads settings school library
      lib/                    -- errors, roles, scope, time, password, pagination, activity
      db/                     -- schema.ts, migrations/, seed.ts, reset.ts, migrate.ts (prod), bootstrap-guard.ts
    tests/                    -- app / contract / password / db-types / bootstrap-admin vitest files
  process/
    context/                  -- this context system
    features/                 -- feature-scoped plans (4 folders)
    general-plans/            -- cross-cutting plans
    development-protocols/    -- RIPER-5 methodology docs
```

## Technology Stack

| Layer | Choice |
|---|---|
| Monorepo | npm workspaces, Node >=22, `package-lock.json` (npm) |
| Frontend | Next.js 16.4.6 (App Router), React 19.3.0, Tailwind 4.3.3 (`@tailwindcss/turbopack`), TypeScript 5, ESLint 9 + eslint-config-next |
| Backend | Fastify 5.2 with `@fastify/{cookie,cors,helmet,jwt,multipart,rate-limit}`, fastify-plugin, ESM |
| DB | PostgreSQL 15+ (local), drizzle-orm 0.38, drizzle-kit 0.30, `postgres` 3.4 driver |
| Validation | zod 3.24 (env, request bodies/query/params) |
| Runtime | `tsx` runs backend TS directly (no emitted build; backend "build" = typecheck) |
| Tests | vitest 3 (backend, `backend/tests`, 139 tests in 16 files; frontend, `frontend/tests`, 142 tests in 19 files, node env, drives the real local services on a memory store); Playwright 1.65 `@playwright/test` (browser parity suite in `frontend/e2e`: 50 API-mode tests + 27 demo tests, run by `npm run e2e`) |
| TS config | Backend: strict, noUncheckedIndexedAccess, verbatimModuleSyntax, noImplicitOverride, ES2022. Frontend: strict, bundler resolution |
| State (frontend) | `useState` + external store (`useSyncExternalStore`) + per-role hooks; no Redux/Zustand |
| Hosting | Local Windows dev; no cloud deploy yet (Vercel / VPS planned). **CI exists and is green**: `.github/workflows/ci.yml` runs four jobs (`static` ∥ `integration` ∥ `e2e` ∥ `images`) on push to `developing`/`main` and on PRs; run #1 (`46216925296`, 29-11-26) passed all four, including `docker compose config` and both image builds. **Container packaging exists**: `docker-compose.yml` (development profile) + `docker-compose.prod.yml` (production overlay) over multi-stage `backend/Dockerfile` and `frontend/Dockerfile` — but Docker is not installed here, so `docker compose up` has never run (see `backlog/compose-boot-verification_NOTE_27-11-26.md`). First outside service: an SMTP server for invite emails (nodemailer; real SMTP delivery verified 26-11-26). |

## Key Patterns and Conventions

**Backend route shape:** `export const xRoutes: FastifyPluginAsync = async (app) => { app.get(path, { preHandler: app.authenticate | app.requireRole([...]) }, handler) }`. Zod schemas at the top of the file; `schema.parse(request.body|query|params)`; claims via `request.user.sub` / `request.user.role`. Routes mount under `/api/v1` (see `backend/src/routes/index.ts`).

**Backend errors:** throw `AppError(statusCode, code, message, details)` via helpers `badRequest/unauthorized/forbidden/notFound/conflict(409)/unprocessable(422)`. Response shape `{error:{code,message,details?}}`; ZodError -> 400 `VALIDATION_ERROR`; 500 `INTERNAL_ERROR` (message hidden in production).

**Manager scoping:** `backend/src/lib/scope.ts` (`managerOwnsStudent`, `managerOwnsTeacher`, `managerTeam`, `canAccessAttachment`/`assertCanAccessAttachment`). A manager's team = `managerId` on teacher/student profiles. Every manager-reachable route must apply it.

**Backend bootstrap:** `GET /api/v1/school/bootstrap` returns the role-scoped dataset the frontend store hydrates from (19 collection keys: `libraryItems`/`lessonLibraryItems` added by the Curriculum Library; `lessonDecisions` added by request history — student-only, `{}` for staff).

**Frontend ServiceResult:** every service in `frontend/app/lib/school/services/` returns `ServiceResult<T> = {ok:true,value}|{ok:false,error}` (`ok()` / `fail()`; `run()` sync, `runAsync()` async convert ServiceError/PermissionError/ApiError).

**Dual-branch services:** each service branches on `isApiDataMode()`: API branch calls `frontend/app/lib/school/api/*`; local branch uses `updateSchool(draft => ...)` with `assertCan`, `changeCredits`, `recordActivity`. A change to one path usually needs the other mirrored.

**Naming:** role-prefixed PascalCase components (`StudentLessons.tsx`), hooks `useX.ts`, camelCase lib files; DB tables snake_case plural.

**Import aliases:** frontend `@/*` -> `./*`. Backend has no aliases (relative imports).

**Shared contract:** `frontend/app/lib/school/types.ts` is imported by a backend contract test; keep bootstrap collection/settings keys and `SCHOOL_SCHEMA_VERSION` in sync.

## Care Areas / Gotchas

**User-flagged risks (highest priority):**

| # | Area | Rule |
|---|---|---|
| 1 | Auth mode switching | Keep `NEXT_PUBLIC_DEMO_MODE` (mock/local) strictly separate from real JWT/API auth; mock data must never leak into production API calls |
| 2 | Scheduling and credits | Booking must be atomic (no double-booking); credit deductions and refunds on cancellation must be exact |
| 3 | DB migrations | Keep Drizzle migrations in `backend/` synced with `schema.ts` and the frontend/API types |

**Observed booking risks (status per line):**

- (Resolved in B3: the balance is now the numeric `getCreditBalance`; postgres `numeric` is parsed to a JS number in `plugins/db.ts`.)
- Backend `POST /lessons` (teacher/manager/admin schedules a lesson) now debits 1 credit like the demo add-lesson paths, and a cancellation refunds only a lesson that was actually debited (Nov 20, 2026). Plan selection is row-locked with `.for("update")` in `resolveLessonDefaults`, so concurrent bookings cannot claim the same plan. Backlog: `process/features/backend-cutover/backlog/booking-rules-followups_NOTE_18-11-26.md`.
- Resolved Nov 23, 2026 (Phase 02): credits are staff-managed in API mode. `POST /credits` is
  `requireRole(["admin", "manager"])`, so a student self-purchase returns `403`; the API-mode
  `StudentBilling` screen hides "Buy credits", the purchase modal, and the demo VISA/auto-renew card.
  Demo mode keeps local credit packages. Gate: `npm run smoke` (`credits` domain) +
  `frontend/e2e/api/uploads.spec.ts`.
- Resolved Nov 20, 2026: credit balance reads and debits are serialized per student by a
  transaction-scoped advisory lock (`lockStudentCredits` in `backend/src/lib/credits.ts`), taken first by
  all seven credit-mutating paths. Student cancel and teacher absence decide refunds inside the same
  transaction (`WHERE status = 'scheduled'`, `absences.lesson_id` unique, migration `0003`), so concurrent
  requests cannot double-refund or double-record. Gate: `frontend/e2e/api/credit-concurrency.spec.ts`.
- Active lesson slots are guarded by the partial unique index `lessons_active_teacher_date_time_uidx`
  (migration `0004`) on `(teacher_id, date, time)` where `status in ('scheduled','live')`; every writer maps
  that violation to `409 CONFLICT`. Dev `lumina` was aligned on Nov 23, 2026 (user-approved cancellation of
  13 test-residue duplicate rows after a `pg_dump` backup, followed by `npm run db:migrate`), so `smoke` and
  `e2e` run directly against default `backend/.env` with 0 active duplicate groups.
- Refund paths: student cancel refunds only a lesson with a `booking` debit row when hours-until >= `studentLateCancellationHours`; teacher absence refunds only if `refundTeacherCancellations` and the lesson was not already cancelled. Local-mode mirror uses `LESSON_CREDIT_HOURS` (1 credit per lesson; `SCHOOL_SCHEMA_VERSION` is 3 on both sides).

**Other gotchas:**

- Auth lifecycle (Phase 03, Nov 24, 2026; email-only reset, Dec 10, 2026): the password policy is 10-128 characters (length only) and passwords are only ever changed through an emailed single-use link — there is no in-app change-password route or screen. `POST /auth/forgot-password` (public) always answers `202 { success: true }`; `POST /auth/password-reset` (authenticated, no body) issues a 60-minute single-use `purpose='reset'` token (sha256 at rest, 60 s per-user cooldown, link returned only outside production with a non-smtp mailer); `POST /auth/password-reset/confirm` ({ token, password }) answers `204`, revokes every refresh token, and issues no session; every token miss is one `400 INVALID_OR_EXPIRED_TOKEN`. Admin reset is admin-only with no self-reset. Reset/pause/archive revoke refresh tokens but an issued access token lives up to 15 minutes. Open item (in `process/features/launch-readiness/backlog/`): admin-on-admin reset has no step-up. See `auth/jwt-cookie-flow.md`. Account creation (Nov 25-26, 2026): admin- and manager-created accounts are `invited` (migration `0007`) and set their own password through an emailed single-use 72 h link; no shared default password remains. Only admins ever see a copyable link; managers create and invite teachers and students on their own team only. See `auth/jwt-cookie-flow.md`.

- Self-registration is closed (public-self-register-disable fix, Nov 26, 2026): `POST /api/v1/auth/register` keeps its public URL but always answers `403 FORBIDDEN` (`Self-registration is disabled. Accounts are created by invitation only.`); the handler is a synchronous throw with no schema, body read, DB call, session or `Set-Cookie`, so there is no duplicate-email oracle. Accounts created through the old path before Nov 26, 2026 remain active, unmarked, with no manager and no enrollment — invisible to managers (backlog `legacy-self-registered-accounts_NOTE_26-11-26.md`). The admin-only `POST /users` optional-password path is unchanged and documented. Do not re-add anonymous sign-up: the school is invite-only.
- Team-member edits (manager-team-edits fix, Nov 26, 2026): `PATCH /users/:id` is one transaction with the target row locked (`lockUser` then `managerOwnsInTx`) and a pure policy module (`backend/src/lib/user-edit-policy.ts`, `userPatchAccess` / `planUserPatchEffects`). Admin keeps full control; self keeps today's rules; a manager may change ONLY the name of a teacher/student on their own team and pause/reactivate them — email, avatar colour, role, team and archive stay admin-only, denied with 403 before any database read, and an archived member can never be mutated by a manager. Unknown ids and foreign ids answer the same 403 body (no oracle). An admin email change on an ACTIVE person revokes refresh tokens in the same transaction; on an INVITED person it expires the old invite and mails a new one (cooldown 0); an unchanged email is a no-op; duplicates are 409 even under a race. Activity `user.email_changed` never contains an address. Frontend: both branches refuse a manager email change (API branch reads `getSchoolSnapshot()`), and a two-call edit whose profile PATCH fails returns `{ invite?, warning? }` so the invite modal still opens. See `auth/roles-and-scope.md`, `auth/jwt-cookie-flow.md`, `uxui/school-data-layer.md`. Known gap: an issued access token lives up to 15 minutes (a paused manager keeps team-write authority that long).

- `frontend/AGENTS.md` is auto-managed by `next dev` - do not edit or remove. Next 16 differs from training data; read `node_modules/next/dist/docs/` before writing Next code.
- `npm run db:reset` TRUNCATES all tables (refuses production). Destructive; never use it as a verification gate.
- Meeting links live in `lessons.roomCode` (max 40 chars), NOT `meeting_url`.
- Parents are not a login role: guardian fields on `student_profiles`; parent ratings go through the student account (`ratingSource: "parent"`).
- Curriculum Library (built Nov 24, 2026, Phase 04): one global school-wide library (`library_items`, `lesson_library_items`, migrations `0005`/`0006`) curated by admin and managers (edit/archive by creator or admin, archive-only); only admin and managers attach materials to lessons (managers on their team's lessons); teachers and students/parents see and download materials on their own non-cancelled lessons, including completed ones. Plan-attach (`POST` on a lesson plan) now takes only `{ attachmentId }` of an existing upload; downloads are contained to `UPLOAD_DIR` by `backend/src/lib/upload-path.ts`. Demo seed has an empty library and the import excludes library data. API mode stores bytes through `backend/src/lib/storage.ts` (Supabase Storage by default when `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set; local disk under `UPLOAD_DIR` only with `STORAGE_DRIVER=local`; required on serverless hosts, whose function filesystem is read-only) with metadata in `attachments` (4 MB cap, under Vercel's 4.5 MB body limit; pdf, images, Word, PowerPoint); demo keeps IndexedDB/localStorage behind `attachment-download.ts`. Profile pictures use the `avatars` bucket: `POST/DELETE /users/:id/avatar` (self or admin) store `users.avatar_key`, responses carry `avatarUrl` (public URL when `SUPABASE_AVATAR_PUBLIC=true`, else the authorized `/users/:id/avatar` route). Since Nov 23, 2026, `GET /uploads/:id{,/download}` re-derives per-record scope with `canAccessAttachment` (admin, uploader pre-attach, plan/course visibility, or request evidence); unreferenced uploads by another user return `403`.
- School settings + branding (Phase 04, Dec 11, 2026): `settings.school_name` is the live brand (sidebar, auth screens, `document.title`) and the invite/reset email name source (`readSchoolName`); the logo lives in the same `avatars` bucket under `branding/` keys, with `settings.logo_key`/`logo_updated_at` (migration `0014`). Admin-only `POST`/`DELETE /settings/logo` (PNG/JPEG/WebP, 1 MB, SVG rejected); public `GET /branding` metadata and `GET /branding/logo` bytes (ETag, `public, max-age=300`, `404` when unset), plus a public `GET /settings/logo` alias that serves the same bytes so stale clients that guessed that path stop 404ing. `logoKey` is never serialized; `logoUrl` is derived per driver. The public branding read tolerates a `404` (older deployment) by returning `null`, so first paint falls back to the default name instead of logging an error. Demo mode stores name + logo locally and re-seeds on reset. Logo-in-email and the remaining platform-copy sweep are backlog notes.
- Notification emails (Phase 05, Dec 14, 2026): lesson reminders (24 h + 1 h), teacher new-booking alerts, and the Monday weekly summary send through the existing mailer. `email_deliveries` (migration `0015`, unique `(user_id, kind, target_key)`) makes the job idempotent; a failed send writes no row and is retried. A pure planner resolves naive lesson wall clocks in `JOBS_TIMEZONE` (default `Asia/Singapore`) with 24 h `[now+23h, now+25h]` / 1 h `[now+30m, now+90m]` windows and a Monday-only weekly summary with a 6-day gap guard. Run `npm run jobs:notify -- --dry-run` (or `--limit`/`--kind`); `GET /api/v1/jobs/notify` is a `404` until `JOBS_SECRET` or `CRON_SECRET` is set and a `401` otherwise, accepting Bearer or `x-jobs-secret`. `backend/vercel.json` declares a daily cron (`0 0 * * *`) because Vercel Hobby rejects sub-daily schedules; the 1 h window is only `[now+30m, now+90m]`, so a daily run alone catches almost no lesson reminders. `.github/workflows/notify-hourly.yml` supplies the hourly tick (`5 * * * *`, guarded by `vars.LUMINA_API_URL` + `secrets.JOBS_SECRET`) and is safe to run alongside the daily cron because `email_deliveries` makes each send idempotent. Tests/smoke/e2e use only log/array mailers. Removed the never-rendered `productUpdates` and `studentMessages` preference keys; Settings copy now states the real email cadence.
- The bell is the activity feed merged with the role derivation (deduped by target, cap 30). Read ids and muted categories are per user in `notification_state` via `GET`/`PATCH /notifications/state`; demo mode still uses localStorage. Notification ids are stored server-side, so keep them short.
- Storage keys are split by mode: `lumina-school:v1` is local/demo only, `lumina-school:api-cache` is API mode's offline cache (`API_CACHE_KEY` in `frontend/app/lib/school/store.ts`), and API mode never writes `v1`. `hydrateSchool()` routes API saves to the cache key; writing the bootstrap over `v1` is what used to destroy local-only data before it could be imported.
- One-time import (D2): `POST /school/import` + `POST /school/import/preview`, admin only, `backend/src/lib/school-import.ts` (zod payload, pure `buildImportPlan`, `applyImportPlan`, one transaction). The browser captures `lumina-school:v1` into `lumina-school:pending-import` before the first bootstrap (`frontend/app/lib/school/import/capture.ts`), archives it to `lumina-school:imported:<seededAt>` after a run, and uploads attachment bytes through `POST /uploads` before the import (preview uploads nothing). Idempotency is one `activity` row `school.imported` / `targetId: source.seededAt`; a repeat is 409 unless `options.force`. Profiles are keyed by their user in the browser store, so profile ids are receipted but kept out of the flat `idMap`.
- Demo mode is the DEFAULT (`isDemoMode()` true unless `NEXT_PUBLIC_DEMO_MODE === "false"`). `LuminaApp.tsx` seeds `studentCredits` local state at 24 (matches the demo seed).
- Demo data is fenced out of API mode (D3): `store.ts` `upgrade()` fills a missing collection from the seed only when `dataSource === "local"` (an API cache starts empty), `resetSchool()` returns early with a console warning in API mode, the three Settings screens hide the reset control, and the two `lumina-account` writes in `LuminaApp.tsx` are demo-only. The local store, the `lumina-school:api-cache` outage path, and the import lane are intentionally untouched.
- Cutover work lands in committed slices, one per step; check `git status` before assuming a clean base.

## Environment and Configuration

**Config files:** root `package.json`, `backend/drizzle.config.ts`, `backend/vitest.config.ts`, per-workspace `tsconfig.json` and `eslint.config.mjs`, backend and frontend local env files (git-ignored; the frontend example env file is committed).

**Env var names (never values):**

- Backend: `NODE_ENV`, `HOST`, `PORT`, `LOG_LEVEL`, `DATABASE_URL` (required), `JWT_SECRET` (min 32 chars), `ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`, `CORS_ORIGIN` (comma list), `STORAGE_DRIVER` (`supabase`|`local`; unset auto-detects Supabase from the URL + service-role key), `UPLOAD_DIR` (local driver only), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (server-only), `SUPABASE_AVATAR_BUCKET` (default `avatars`), `SUPABASE_UPLOADS_BUCKET` (default `uploads`), `SUPABASE_SIGNED_URL_EXPIRES_SECONDS` (default 3600), `SUPABASE_AVATAR_PUBLIC` (default `true`; `false` serves avatars through the authorized API route), `TRUST_PROXY` (optional, default `false`: `X-Forwarded-For` is ignored unless `true` or a comma-separated IP/CIDR list is set — a hop count is rejected because Fastify 5 fails closed on hop-only trust), `RATE_LIMIT_MAX` (optional, default 300; raise only for smoke/load runs), `AUTH_RATE_LIMIT_MAX` (optional, default 30 per minute for login, refresh, and the password-reset routes; smoke and Playwright set 100000; `NODE_ENV=production` rejects either cap above `PRODUCTION_LIMITER_MAX` = 1000). In production `CORS_ORIGIN` must be an explicit http(s) list (empty, `*`, or non-http(s) fails startup). Mail and invite keys (names only): `MAIL_MAILER` (`smtp`|`log`|`array`), `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_ENCRYPTION` (`ssl`|`tls`), `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME`, `APP_URL` (invite and reset link base, never taken from request headers), `INVITE_RESEND_COOLDOWN_SECONDS` (default 30), `PASSWORD_RESET_TTL_MINUTES` (default 60), `PASSWORD_RESET_COOLDOWN_SECONDS` (default 60; smoke sets 2, Playwright sets 0), `INVITE_SEND_MAX_PER_HOUR` (optional, default 20 mail-sending invitations per actor per hour across create, resend and the admin email change; one shared in-memory bucket per actor, per process; smoke and Playwright set 100000). Job keys: `JOBS_SECRET` / `CRON_SECRET` (either enables `GET /api/v1/jobs/notify`; unset = `404`), `JOBS_TIMEZONE` (IANA zone, default `Asia/Singapore`). Production refuses to start unless `MAIL_MAILER=smtp` with host, from address, and `APP_URL` set; with no mail config non-production falls back to log; `smtp` is refused under `NODE_ENV=test`. Docker Compose consumes the same keys from a gitignored `.env` — see the root `.env.example` for the full list plus the Postgres and `NEXT_PUBLIC_*` values
- Frontend: `NEXT_PUBLIC_API_URL` (server-side proxy target for `/api/v1/*`; the browser calls the web origin), `API_PROXY_TARGET` (optional server-only override), `NEXT_PUBLIC_DEMO_MODE`, `NEXT_PUBLIC_DATA_SOURCE`

**Mode flag semantics (`frontend/app/lib/auth/mode.ts`):**

| Flag state | Result |
|---|---|
| `NEXT_PUBLIC_DEMO_MODE` unset or not `"false"` | Demo mode: local browser store (`lumina-school:v1`), any non-empty password |
| `NEXT_PUBLIC_DEMO_MODE="false"` and `NEXT_PUBLIC_DATA_SOURCE="api"` | API data mode (`isApiDataMode()`): JWT auth + backend |
| Demo off, data source not `"api"` | Real auth, local data store |

Demo accounts (`@lumina.school`): admin@, manager@, manager2@, teacher@, student@. API-mode password is documented in the seed/progress docs, not here.

**Dev commands:** `npm run dev` (web + api), `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/backend`, `npm run e2e` (browser parity suite, API + demo modes), `npm run db:migrate|generate|push|seed|reset|studio`, `npm run db:migrate:runtime` (production-dependency migrator, used by the container), `npm run admin:bootstrap -- <email> [name]` (first admin; refuses when one exists, prints no secret), `npm run jobs:notify` / `npm run jobs:notify:dry` (send or preview notification emails; prints counts only; `--limit`/`--kind` via the direct script), `npm run smoke` (per-domain API smoke; see `tests/all-tests.md`).

**Container commands:** `docker compose up --build` (development profile: Postgres + one-shot migrate + api + web, `log` mailer), `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d` (production overlay: requires `POSTGRES_PASSWORD`, `JWT_SECRET`, `CORS_ORIGIN`, `APP_URL` and the `MAIL_*` keys in a gitignored `.env`, and TLS termination in front of `web`). Docker is **not installed** on the development machine, so neither command has ever been executed here.

## Existing Planning Docs

These stay in place and remain the source of truth for cutover status.

| Doc | Status |
|---|---|
| `frontend/ADMIN_PLAN.md` | Admin/manager product plan; all phases done |
| `frontend/CUTOVER_PLAN.md` | File-level plan for local-store to API cutover |
| `frontend/CUTOVER_PROGRESS.md` | Live board: Steps A, B0.1-B0.4, B1, B2, B3, C, D1 (parity suite), D2 (one-time import) and D3 (demo-data removal) done; D2/D3 archived in `process/features/backend-cutover/completed/` |
| `frontend/PROGRESS.md` | App-wide state and verification commands |

## Workflow

- Solo developer. Agents commit directly on the `developing` branch (`main` is the later merge target). This overrides the harness default of branching first; see `CLAUDE.md` and `process/development-protocols/implementation-standards.md`.
- Local Windows dev: local PostgreSQL 15+, Next.js, Node backend. No cloud deploy yet (Vercel/VPS planned). No Docker binary and no `gh` CLI on this machine. First outside service: an SMTP server for invite emails.
- Fully-automated gates: `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/backend`, `npm run test --workspace @lumina/frontend`, `npm run build`, `npm run build:bundle`, `git diff --check`. Hybrid (needs Postgres + backend env file): `npm run db:migrate`, `npm run smoke` (18 domains, 1154 checks; temp backend on 127.0.0.1:4100, local DB only, never resets), `npm run e2e` (Playwright parity suite: 50 API tests on :3000 + backend :4000, then 27 demo tests on :3100; ports 3000/3100/4000 must be free; see `tests/all-tests.md`).
- CI (`.github/workflows/ci.yml`): four parallel jobs — `static` (typecheck, lint, root tests), `integration` (postgres:17-alpine service, migrate, seed, smoke), `e2e` (same service, migrate, seed, Playwright chromium, `npm run e2e`), `images` (merged `docker compose config`, both `docker build`s, `.env.local` grep, image-content assertions). Runs on push to `developing`/`main` and on PRs. **Green**: run #1 (`46216925296`, 29-11-26) passed all four jobs in ~3 minutes; read runs through the GitHub REST API since there is no `gh` CLI here.

## Validator Registry

Core regression validators (from `process/development-protocols/orchestration.md` Regression Gate Validators), run from repo root:

| Validator | Path |
|---|---|
| agent parity | `.claude/skills/vc-audit-vc/scripts/validate-agent-parity.mjs` |
| skills | `.claude/skills/vc-audit-vc/scripts/validate-skills.mjs` |
| kit portability | `.claude/skills/vc-audit-vc/scripts/validate-kit-portability.mjs` |
| context discovery | `.claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs` |
| plan inventory | `.claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs` |
| guide sync | `.claude/skills/vc-audit-vc/scripts/validate-guide-sync.mjs` |
| protocol wiring | `.claude/skills/vc-audit-vc/scripts/validate-protocol-wiring.mjs` |
| skill invocation wiring | `.claude/skills/vc-audit-vc/scripts/validate-skill-invocation-wiring.mjs` |
| agent frontmatter | `.claude/skills/vc-audit-vc/scripts/validate-agent-frontmatter.mjs` |
| all-context structure | `.claude/skills/vc-generate-context/scripts/validate-all-context.mjs` |

Behavior and artifact validators live in each skill's `scripts/` folder, with pass/fail `fixtures/` where present: `vc-audit-plans` (backlog-notes, eval-coverage, phase-plan-completeness, phase-reports, umbrella-state), `vc-audit-context` (protocol-discovery, skill-routing, skill-keywords, skill-cross-refs, skill-dependencies, confusable-skills), `vc-audit-vc` (seeds), `vc-autopilot`, `vc-autoresearch`, `vc-feasibility-test`, `vc-generate-closeout`, `vc-generate-phase-program` (phase-stub, umbrella-artifact), `vc-generate-plan` (plan-artifact), `vc-intent-clarify`, `vc-plan-discovery`, `vc-risk-evidence-pack`, `vc-test-coverage-plan`, `vc-validate-findings`, `vc-agent-strategy-compare`, `vc-context-discovery`. Run the change-type-relevant one before closing a phase.

## References

Key files: `backend/src/index.ts` (server/Vercel entrypoint), `backend/src/build-app.ts` (Fastify app factory), `backend/src/db/schema.ts`, `backend/src/routes/index.ts`, `frontend/app/lib/auth/mode.ts`, `frontend/app/lib/school/services/result.ts`, `frontend/app/components/LuminaApp.tsx`.

## Open Questions / Outstanding Work

- Cutover D1 (parity suite), D2 (one-time import) and D3 (demo-data removal, archived in `process/features/backend-cutover/completed/d3-fallback-removal_19-11-26/`) are done. D3 removed demo *leakage* rather than the store: `upgrade()` no longer seeds an API cache, `resetSchool()` is inert in API mode, the reset controls are hidden, and `lumina-account` is written only in demo mode. `NEXT_PUBLIC_DATA_SOURCE=local` stays as the documented rollback flag for one release.
- CI exists and is green (`.github/workflows/ci.yml`, four jobs; run #1 `46216925296` passed on 29-11-26). The parity suite, `npm run smoke`, the image builds and the fresh-seed e2e now all have a real remote gate. What is still missing is the *running* container: `docker compose up` has never executed (`backlog/compose-boot-verification_NOTE_27-11-26.md`), and the AC12 clean-checkout walkthrough is not done.
- Booking credit races are closed (per-student advisory lock, Nov 20, 2026) and active-slot uniqueness
  (`lessons_active_teacher_date_time_uidx`, migration `0004`) plus debit-only refunds (`isLessonCharged`)
  are applied and verified on default dev `lumina` (Nov 23, 2026). Launch-readiness program:
  **complete and archived** 29-11-26 in `process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/`
  (six phases: dev DB alignment, security & staff credits, auth hardening, Curriculum Library, polish + Vitest,
  CI & Docker Compose). Phase 05 (Nov 25, 2026) made rebook accept any
  non-live lesson with a fresh room code and the next plan, relabelled hours to credits in the UI, fixed 390px
  material-chip overflow, and added the frontend Vitest runner. Phase 04 (Nov 24, 2026) built the Curriculum Library and closed a pre-existing
  plan-attach path-traversal file read. Phase 03 (Nov 24, 2026) added password change and admin
  reset, refresh-token revocation and pruning, named auth rate limits, and the production CORS guard. Phase 06
  (Nov 28-29, 2026) added the two images, both compose profiles, the four-job workflow, `/health/ready`,
  `TRUST_PROXY`, the production limiter ceiling, the runtime migrator and the first-admin CLI. Open
  items live in `process/features/launch-readiness/backlog/`.
- Account-invites fix (Nov 25-26, 2026, commit 1940ea6): shared default password replaced by emailed single-use set-password links (`invited` status, `auth_tokens`, SMTP mailer); independent EVL green, review approved-with-concerns; real SMTP delivery verified on 26-11-26 (Step F passed, user-confirmed, AC-19 met); archived in `process/features/launch-readiness/completed/account-invites_25-11-26/`. Manager team edits (Nov 26, 2026): managers now rename and pause/reactivate own-team teachers/students through `PATCH /users/:id` (email/archive stay admin-only), the route is one transaction, and admin email changes sign out an active person or re-invite an invited one; review N1/N2 fixed and committed (`68c9c30`, `fe0cc49`, `5ee5f9f`); archived in `process/features/launch-readiness/completed/manager-team-edits_26-11-26/`. Public self-registration disabled (Nov 26, 2026): `POST /auth/register` is retained but always `403 FORBIDDEN` (no schema, session or account), so the school is invite-only end to end; archived in `process/features/launch-readiness/completed/public-self-register-disable_26-11-26/`. Per-sender invite limit (Nov 27, 2026): one shared in-memory 20/hour per-actor budget across create, resend and the admin email change, consumed inside the transaction; archived in `completed/per-sender-invite-limit_26-11-26/`. Production prerequisites are now code, not backlog: mail keys, no `db:seed` in production, and `npm run admin:bootstrap` for the first admin.
- Frontend unit tests exist (Vitest, 19 files / 142 tests; only the `createLibraryItem` happy path is uncovered, backlog `frontend-library-create-item-unit-test_NOTE_25-11-26.md`); the CI `static` job runs them. Remaining v1 gaps: the first CI run is unobserved, `docker compose up` has never executed (`backlog/compose-boot-verification_NOTE_27-11-26.md`), no `Retry-After` on 429 (`backlog/retry-after-header_NOTE_27-11-26.md`), and the limiter store is per-process (`backlog/invite-budget-in-memory_NOTE_26-11-26.md`). Library follow-ups (legacy `storage_key` audit, upload write-path hardening, `POST /requests` attachment ownership, orphaned uploads) are in `process/features/launch-readiness/backlog/`.

## Scan Metadata

- Generated: 2026-11-17
- HEAD: 0574d1f13844003b80e4ab97b5ad5ee26f0084b7
- Mode: fresh
- Package manager: npm
