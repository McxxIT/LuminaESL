---
name: context:all-tests
description: "Test and verification guide: backend vitest, browser parity suite (`npm run e2e`), per-domain API smoke, gates, and known gaps"
keywords: tests, testing, vitest, smoke, verification, gates, typecheck, lint, contract test, browser check, debugging failures
related: [context:all-context, context:all-auth]
metadata:
  read_when: testing, verification gates, or debugging runtime failures
date: 24-11-26
---

# lumina-esl - All Tests

Last updated: 2026-12-06

Attach this file first when the task involves testing, verification, or test debugging.

**BLUF:** The backend has automated tests (vitest, 139 tests, 16 files, no DB needed). The frontend has a
Vitest unit runner (142 tests, 19 files, no DB or browser) and a committed browser parity suite (`@playwright/test`, API 50 + demo 27 tests) run by
`npm run e2e`. `npm run smoke` is a separate hybrid per-domain API smoke (18 domains, 1154 checks; last green 2026-12-05). CI exists and is green
(`.github/workflows/ci.yml`, four jobs: `static` ∥ `integration` ∥ `e2e` ∥ `images`; run #1 `46216925296` passed on
29-11-26); authenticated business rules outside the parity suite are also verified by `npm run smoke` or by hand against
seeded local Postgres.

Do not load the whole `process/context/tests/` folder by default. Start here, then drill down.

## Read This When

- running tests after implementation
- choosing a verification path
- debugging a failing test or gate

## Quick Routing

| If you need... | Read next |
|---|---|
| Deeper test docs | None yet. This file is the whole test guide; add rows here if split later |
| Cutover verification history | `frontend/CUTOVER_PROGRESS.md` (dated verification log) |
| App-wide verification commands | `frontend/PROGRESS.md` ("Verification commands") |
| Mode flags, demo accounts | `process/context/auth/` group (via `all-context.md`) |
| Browser parity suite (API + demo) | "Parity Suite" section below (`frontend/e2e`, `npm run e2e`) |

## Quick Decision Guide

| Change is in | Use |
|---|---|
| `backend/src` routes, lib, config, plugins | `npm run test --workspace @lumina/backend` + typecheck + lint |
| Shared types in `frontend/app/lib/school/types.ts` | Backend contract test (it imports these types) + both typechecks |
| Frontend components, hooks, services | `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/frontend`, then `npm run e2e` (both modes) |
| Booking, credits, refunds, approvals, homework, uploads, notifications | `npm run e2e` (API suite asserts credit deltas, lesson/request status, byte parity, read/mute state) |
| Drizzle schema | `npm run db:generate`, review SQL, `npm run db:migrate` on a local DB, typecheck |

Vitest covers `backend/src` and the frontend local-branch services (`frontend/tests`); `@playwright/test` covers
the browser in both data modes. There is no jest. CI runs all of it in four parallel jobs.

## Default Verification Order

1. `npm run typecheck` (both workspaces)
2. `npm run lint`
3. `npm run test --workspace @lumina/backend`
4. `git diff --check`
5. For UI or behavior changes: `npm run e2e` (needs seeded Postgres; ~1 min)
6. Optional and slower: `npm run build`

## Commands

| Scope | Command | Needs Postgres / `.env`? | Notes |
|---|---|---|---|
| root | `npm run test` | No | Runs all workspaces `--if-present`; backend and frontend both have a test script |
| root | `npm run typecheck` | No | Frontend runs `next typegen && tsc --noEmit` |
| root | `npm run lint` | No | Both workspaces |
| root | `npm run build` | No | Frontend `next build`; backend `tsc --noEmit` (no emitted build) |
| root | `npm run dev` | Yes (backend) | web + api via concurrently |
| backend | `npm run test --workspace @lumina/backend` | No | `vitest run`: 16 files / 139 tests, incl. `app.test.ts` (`/health`, `/health/ready` 503 path), `db-types.test.ts` (TRUST_PROXY parsing, production limiter ceiling), `bootstrap-admin.test.ts` (pure first-admin guard) and `lesson-decisions.test.ts` (student `lessonDecisions` allow-list + `reviewNote` cutoff) |
| backend | `npm run test:watch --workspace @lumina/backend` | No | watch mode |
| root | `npm run build:bundle --workspace @lumina/backend` | No | esbuild emits `dist/{index,migrate,bootstrap-admin}.mjs`; `node dist/index.mjs` boots the API on production dependencies |
| backend | `npm run db:migrate:runtime` | Yes | Production-dependency migrator (`src/db/migrate.ts`); the container runs `dist/migrate.mjs` |
| backend | `npm run admin:bootstrap -- <email> [name]` | Yes | First admin only; refuses when an admin exists; prints no token, link or password |
| frontend | `npm run test --workspace @lumina/frontend` | No | `vitest run`: 19 files / 142 tests in `frontend/tests/` (node env, `@` alias, `helpers/{school,fixtures}.ts` build a seeded memory store); covers credits, bookings and rebook, approvals, homework, quality, notifications, permissions, library guards, upload validation, the manager team-edit rules (`people-edit-rules.test.ts`, `people-api-guard.test.ts`, `people-api-edit.test.ts`), and `credit-copy.test.ts` (guards "hours" wording in a fixed file list; extend it with new screens) |
| backend | `npm run typecheck --workspace @lumina/backend` | No | `tsc --noEmit` |
| backend | `npm run lint --workspace @lumina/backend` | No | `eslint src tests scripts` |
| frontend | `npm run typecheck --workspace @lumina/frontend` | No | |
| frontend | `npm run lint --workspace @lumina/frontend` | No | next core-web-vitals + typescript; ignores Playwright output |
| root | `npm run e2e` | Yes | API suite (:3000 + backend :4000), then demo (:3100); sequential |
| frontend | `npm run e2e:api --workspace @lumina/frontend` | Yes | `playwright test --config playwright.config.ts` |
| frontend | `npm run e2e:demo --workspace @lumina/frontend` | No backend | `playwright test --config playwright.demo.config.ts` |
| root | `npm run db:migrate` | Yes | Applies Drizzle migrations |
| root | `npm run db:seed` | Yes | Demo data |
| root | `npm run db:reset` | Yes | DESTRUCTIVE: truncates all tables. Never a gate |

Single file: `npm run test --workspace @lumina/backend -- tests/app.test.ts`.

## CI (GitHub Actions)

`.github/workflows/ci.yml` — four parallel jobs on push to `developing`/`main`, on PRs, and on `workflow_dispatch`.
`permissions: contents: read`, a `cancel-in-progress` concurrency group, and per-job timeouts.

| Job | Runs | Needs | Timeout |
|---|---|---|---|
| `static` | `npm ci`, typecheck, lint, root `npm run test` | nothing | 15 min |
| `integration` | migrate, seed, `npm run smoke` | `postgres:17-alpine` service container | 30 min |
| `e2e` | migrate, seed, Playwright chromium, `npm run e2e` | same service container | 45 min |
| `images` | merged `docker compose config`, both `docker build`s, `.env.local` grep, image-content assertions | Docker (preinstalled on `ubuntu-latest`) | 30 min |

Workflow-level `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX` and `INVITE_SEND_MAX_PER_HOUR` are all `100000` — the same
raise `backend/scripts/smoke.ts` and `frontend/playwright.config.ts` apply locally, or the suites would hit 429.
`MAIL_MAILER=log` everywhere; no `db:reset`/`db:push`/`TRUNCATE` in the workflow.

**Status: green.** Run #1 (`46216925296`, push to `developing`, head `b48a9b3`, 29-11-26) completed **success** on all
four jobs — static 1.1 min, integration 1.2 min, e2e 2.8 min, images 2.5 min. The `images` job is the only Docker proof
in the project, and it passed: the merged `docker compose config` interpolated, both images built, and the content
assertions held. Docker is still not installed locally, so `docker compose up` has never run anywhere
(`process/features/launch-readiness/backlog/compose-boot-verification_NOTE_27-11-26.md`) — the images are verified to
*build*, not to *boot*. Runs are readable through the GitHub REST API (no `gh` CLI here); the record lives in
`process/features/launch-readiness/completed/lumina-v1-finish_23-11-26/harness/phase-06-ci-and-docker-compose/verification.json`.

## 4-Tier Map

| Tier | What | Exact commands |
|---|---|---|
| Fully-automated | No DB, no `.env`, no browser | `npm run typecheck`; `npm run lint`; `npm run test --workspace @lumina/backend`; `git diff --check`; optional `npm run build` |
| Hybrid | Needs local Postgres + `backend/.env` | `npm run smoke` (see Smoke Gate below); `npm run db:migrate`; `npm run db:seed`; `npm run e2e` (see Parity Suite below); API smoke: login and `GET /api/v1/auth/me` for the 5 demo accounts, `GET /api/v1/school/bootstrap` |
| Agent-probe | Agent drives or inspects a running stack | Use `vc-agent-browser` against `npm run dev` (demo mode is default; API mode needs `NEXT_PUBLIC_DEMO_MODE=false` + `NEXT_PUBLIC_DATA_SOURCE=api`); curl smoke against the seeded API; one-off investigations the suite does not cover |
| Known-gap | Not verified automatically | See Known Gaps below |

## Per-Test-File Coverage (backend/tests, 236 tests in 27 files)

| File | Tests | Covers |
|---|---|---|
| `app.test.ts` | 6 | `/health` 200 and DB-free; unknown route 404 `NOT_FOUND`; `/api/v1/lessons` without token 401; bad login body 400 `VALIDATION_ERROR`; **`/health/ready` 503 `{status:"unavailable"}` against a closed port (`127.0.0.1:1`, ECONNREFUSED in ~15 ms) while `/health` still answers 200** |
| `contract.test.ts` | 12 | Cross-workspace contract: `SCHOOL_SCHEMA_VERSION` match; `BOOTSTRAP_COLLECTION_KEYS` and settings keys match `SchoolCollections`/`SchoolSettings`; `app.hasRoute` for adapter command routes (including `uploads` and `notifications/state`); `/school/bootstrap` 401 without token; notification state + upload routes 401 without token; `POST /credits` 401 anonymous and 403 for a student token (staff-managed policy); the three reset routes exist (`forgot-password` and `password-reset/confirm` public, `password-reset` requires a session), the old `change-password` route is absent, and admin `reset-password` still exists and rejects anonymous callers; malformed reset bodies (bad email, short token/password, extra keys) answer 400 `VALIDATION_ERROR`; `PATCH /users/:id` exists and answers 401 anonymously; the 4 library routes exist and reject anonymous callers; bootstrap collection keys total 18; **`POST /auth/register` exists but always answers 403 `FORBIDDEN` with the fixed message, no `Set-Cookie`, no session, and byte-identical bodies for two different emails (no duplicate-email oracle)** |
| `password.test.ts` | 7 | scrypt hash/verify, salted uniqueness, `addMinutes` midnight wrap; password policy (min 10, max 128, strict reset schema that accepts only `newPassword`) |
| `db-types.test.ts` | 16 | DB-free: postgres `numeric` (OID 1700) parser registration and parsing; `RATE_LIMIT_MAX` env default 300; `AUTH_RATE_LIMIT_MAX` default 30; `INVITE_SEND_MAX_PER_HOUR` optional (absent/empty → undefined, `5` → 5, `0`/`-1` rejected); production `CORS_ORIGIN` guard rejects `*`, empty, and non-http(s); **production limiter ceiling (`PRODUCTION_LIMITER_MAX` 1000 accepted, 1001 rejected for both keys, dev/test still accept 100000); `resolveTrustProxy` (absent/empty/`false`/`0` → false, `true` → true, CIDR list passthrough); a hop count is rejected** |
| `bootstrap-admin.test.ts` | 2 | DB-free `assertBootstrapAllowed`: passes at 0 admins, throws when any admin exists (the first-admin CLI's refusal, proven without a database) |
| `auth-lifecycle.test.ts` | 8 | DB-free: `refreshCookieOptions` (`secure` only in production); total limiter key generators (login, refresh, forgot-password, signed-in reset, reset-confirm); 429 after `AUTH_RATE_LIMIT_MAX` with per-email buckets and a per-IP ceiling; signed-in reset keyed by `user.sub`; forgot-password bucketed by IP+email; reset-confirm bucketed by IP and rejecting a weak payload before any query; refresh limited by cookie |
| `password-reset.test.ts` | 14 | DB-free reset contracts: TTL/cooldown defaults and overrides, expiry, 7-day row retention, fragment link building (no query string), the full link-exposure matrix (production/smtp/send-failure), email render (expiry, sign-out warning, sanitised greeting, escaped HTML) and `deliverPasswordReset` (one message, dev link, never throws, redacted warn with only the error code) |
| `school-import.test.ts` | 13 | D2 one-time import: zod payload and pure `buildImportPlan` |
| `upload-path.test.ts` | 17 | DB-free: `resolveUploadPath` containment (traversal, absolute paths, NUL, `:` drive letters and alternate data streams, the upload directory itself), with Windows path semantics injected so they run on any OS |
| `invites.test.ts` | 11 | DB-free: token generation/hash (sha256-only), invite lifecycle helpers, spy-logger assertion that tokens and links are never logged; `sanitizeDisplayName` (CRLF/`Bcc:` injection, NUL/SHY/bidi/zero-width, `http(s)://`/`www.`/`mailto:` tokens, 120 → 80 code points, empty → `there`, accented names unchanged) and `renderInviteEmail` (sanitised greeting, escaped HTML, unchanged subject) |
| `invite-budget.test.ts` | 3 | DB-free per-actor invite budget: default 20 + `resolveInviteSendMax` override, total `inviteBudgetKey` (`invite:{sub}` / `invite:anonymous`); direct helper at max 1 (second call → `429 RATE_LIMITED` with the `Too many invitations, retry in N seconds` message, second actor unaffected); injected HTTP route at max 2 (200, 200, 429, other actor 200) |
| `mailer.test.ts`, `invite-email.test.ts`, `env-mail.test.ts` | new | Mailer modes (smtp/log/array, smtp refused under `NODE_ENV=test`), email content, mail env parsing and the production mail guard |
| `seed-guard.test.ts` | new | `assertSeedAllowed` refuses `NODE_ENV=production` |
| `user-edit-policy.test.ts` | 12 | DB-free policy for the manager team-edit path: `userPatchAccess` matrix (admin any key set, manager name + active/paused only, restricted keys and archive denied, self rules kept, teacher/student non-self denied, empty parsed key set), `planUserPatchEffects` (effective email change, revoke/expire/reinvite flags, paused/archived/invited cases) and `emailChangeSummary` (never contains an address) |

(`password.test.ts`, `school-import.test.ts`, `contract.test.ts`, `db-types.test.ts` were extended: unusable-hash helpers, invited import status, new routes, production mail keys, the public-register 403 lock, and the invite-budget env key.) Per-file counts for the older files are not itemised; the suite total is 236 tests in 27 files (`password-reset.test.ts` was added on 10-12-26).

(`app.test.ts` and `contract.test.ts` hardcode an Env that includes `RATE_LIMIT_MAX` and `AUTH_RATE_LIMIT_MAX`. `backend/scripts/` is excluded from `npm test`.)

## Smoke Gate (`npm run smoke`)

- Command: `npm run smoke` (root alias of `npm run smoke --workspace @lumina/backend`; `backend/scripts/smoke.ts`). Needs local Postgres and the backend env file; about 1 minute.
- Starts a temporary backend on `127.0.0.1:4100` (`SMOKE_PORT`), creates its own fixtures (`smoke-{runId}-*@smoke.lumina.test`), and checks 18 domains (settings, slots, booking, on-behalf, rebook, lessons, requests, credits, refunds, homework, quality, profile, uploads, notifications, auth, library, invites, team-edits): allowed role OK, denied roles 403, cross-team manager 403, exact credit deltas, exactly one activity row per mutation, refund evidence on uncharged/reversed/charged lessons, upload 5 MB/MIME rules plus the full attachment access matrix (pre-attach uploader/admin 200, cross-team/student 403; published plan enrolled roles 200, unrelated 403; draft course owner/admin 200, others 403; request evidence target teacher/manager 200, cross-team/student 403), staff-managed credits (student self-purchase 403 with unchanged balance, admin purchase 201, 101 still 400), notification feed scoping and state roundtrip, and the `auth` domain (on a dedicated fixture user: the public register URL answers 403 `FORBIDDEN` and the same credentials cannot log in (401, no account created); a signed-in reset request returns the dev link, captures exactly one array-outbox message, and stores a `purpose=reset` row with a ~60-minute TTL; a second request inside the cooldown is 429 `RATE_LIMITED`; a short password is 400 and leaves the token unused; confirm marks it used, revokes every refresh token, and audits `user.password_reset`; the old password is 401 and the new one 200; a replayed token and an invite-purpose token are 400 `INVALID_OR_EXPIRED_TOKEN`; public forgot-password answers 202 `{ success: true }` with no link for both an unknown and a known address (mail only for the known active one); the fixture user has exactly two `user.password_reset_requested` rows; admin reset adds a second `password_reset` row, self-reset 400, non-admin 403, unknown 404, extra fields 400, pause/archive revoke refresh, prune keeps fresh and 1-day-old revoked rows and deletes expired and 8-day-old revoked rows). The last green total before the 10-12-26 reset rewrite was 1154 checks (uploads 61, library 170, credits 68, auth 61, rebook 64, invites 139, team-edits 224; the total also includes the request-history `requests`-domain additions); re-measure on the next green run. Last green: 2026-12-05 (isolated throwaway Postgres). The `invites` domain also proves the render-time name sanitiser: a create with a hostile display name (CRLF + `Bcc:`, `http://`, raw `<script>`) is captured once in the array outbox, its greeting starts `Hello Evil`, carries no Cc/Cf character and no link token, stays within 88 code points, and its HTML body is escaped with the subject unchanged. The `team-edits` domain (manager-team-edits fix) creates `smoke-{runId}-te*` fixtures through the existing create/invite helpers: manager rename of an own-team teacher and student plus an enrolled-only student, byte-identical 403 scope checks, restricted-key denies with no partial write, archived-target denies, pause/reactivate with refresh revocation, admin email change on active (revoke) and invited (old link dead, one open invite, one mail to the new address, cooldown bypass, failNext committed), duplicate/race 409s, and activity summaries scanned for `@`. The `invites` domain (account-invites fix) uses an injected array mailer and `INVITE_RESEND_COOLDOWN_SECONDS=2` (each legitimate resend waits about 2.1 s): admin and manager create + accept, token edge cases (expired, used, unknown) and parallel accept, resend with cooldown and parallel resend, manager create and resend never returning a link, mail failure, admin-only password, status safety (invited cannot log in, reset-password 409), forced profile-insert rollback, and three rounds each of set-password racing resend and PATCH archived (no 500, consistent end state). The `rebook` domain (Phase 05) covers rebook of scheduled, completed and cancelled originals (fresh `ESL-####` room code, next lesson plan distinct from every other active lesson of the student, `planAttachedBy`, enrollment, exactly one credit debit and one `lesson.booked` activity), the 0.5-credit refusal, and a live original returning 400 with the balance unchanged and the slot still open. The room-code inequality check can collide about 1 time in 9000; rerun once before treating it as a defect. The `library` domain (Phase 04) covers staff-only create/edit/archive (creator-or-admin edit), strict bodies and limits, attach/detach on own-team versus other-team lessons, cancelled-lesson and archived-item denial, the attach race (one winner, 409 for the rest), the `canAccessAttachment` library branch (student and teacher on their own non-cancelled lessons, including completed, get 200; other students and unattached published items get 403 for students and teachers), the plan-attach strict `{attachmentId}` contract (uploader or admin; request evidence 422), download containment (a poisoned `storage_key` returns 404), and that the manager bootstrap carries `createdByName` but no other managers' user rows. Smoke archives the library items it creates in `finally`. `loadEnv` sets `AUTH_RATE_LIMIT_MAX=100000`.
- Guards: never resets/pushes/truncates; refuses `NODE_ENV=production`, non-local DB hosts (unless `SMOKE_ALLOW_REMOTE=1`), and port 4000; restores settings in `finally`/SIGINT; archives its users. Fixture rows stay behind in the dev DB (backlog: `smoke-ci-and-fixtures_NOTE_18-11-26.md`).
- Not in CI. Port 4100 must be free. Next 16 allows one dev server per project folder, so browser checks cannot run next to `npm run dev` (use a temporary frontend copy inside the repo root).

## Parity Suite (`frontend/e2e`, 84 tests: 52 API + 32 demo)

- Command: `npm run e2e` (root alias) = `e2e:api` then `e2e:demo`. Needs local Postgres, the backend
  env file, and a seeded DB; ports 3000, 3100, and 4000 must be free (the API config reuses an
  existing backend on 4000 unless `CI` is set, but never reuses an existing frontend on 3000). About
  75 s total on a fresh DB (longer on a large dev DB); last fully green on `2026-12-05` (50/50 on an isolated seeded DB). **Current dev caveat (2026-12-11):** the dev `lumina` bootstrap (~5.6 MB) exceeds the browser's localStorage quota, so `cache-keys.spec.ts` and `no-demo-seed.spec.ts` fail with `QuotaExceededError` on `lumina-school:api-cache`; with those two excluded the other 16 files ran 47/48 on 11-12-26, the one failure being the pre-existing `credit-concurrency` absence test that conflicts with the 2026-12-09 past-slot guard (`backlog/e2e-absence-past-lesson-guard_NOTE_11-12-26.md`). Apart from that spec this is environmental; Phase 06 CI must prove the suite on a fresh seeded database (`backlog/e2e-api-cache-quota_NOTE_26-11-26.md`). If `backend/.env` holds real Google OAuth credentials, `/auth/google/status` reports configured and the one-time Meet dialog blocks teacher specs — `frontend/playwright.config.ts` clears those variables for the suite. `auth.spec.ts` covers the emailed reset flow on a disposable manager (the signed-in request returns the dev link, the link opens the reset screen in a fresh context, the confirm revokes every session including the requesting browser, a replayed link is rejected, and public forgot-password answers identically for known and unknown addresses) plus the admin `ResetPasswordModal` from the `AdminManagers` card; `manager-team-edits.spec.ts` adds the manager edit/pause path and the admin invited-email change; the demo regression spec asserts the Settings/Profile password explainer with no password inputs, no Change password page, and zero `/api/v1/` requests. Disposable-account helpers: `createDisposableUser` / `archiveUser` in `frontend/e2e/support/api.ts`.
- Two configs, not two projects: `frontend/playwright.config.ts` runs the app on :3000 with
  `NEXT_PUBLIC_DEMO_MODE=false` + `NEXT_PUBLIC_DATA_SOURCE=api`; `frontend/playwright.demo.config.ts`
  runs it on :3100 with demo defaults and no backend. `e2e/serve.mjs` injects that env and spawns
  `next dev`, because Next inlines `NEXT_PUBLIC_*` when the dev server starts — one server per mode is
  the only honest split. Runs are sequential (`workers: 1`).
- `npm run e2e:demo --workspace @lumina/frontend` needs no Postgres.

| Spec | Tests | Covers |
|---|---|---|
| `e2e/api/auth.spec.ts` | 5 | API login + bootstrap 200; no token/JWT in `localStorage`; wrong password keeps the form; logout then reload does not resume the session; the emailed reset flow on a disposable manager (Settings Security has no password inputs, the request returns the dev link, the link sets a new password in a fresh context, the original browser is signed out, old password 401 / new 200, the link cannot be replayed, forgot-password answers the same for known and unknown addresses) and the admin reset modal |
| `e2e/api/account-invites.spec.ts` | 3 | Invite lifecycle: an invited user sets a password through the emailed link and signs in; an admin sees the copyable link only in log mail mode; an invalid/expired token gets the generic error (also covers the closed public register path indirectly — accounts only arrive by invite) |
| `e2e/api/uploads.spec.ts` | 2 | Test 1: `POST /uploads` 201 for a unique PDF, plan row appears, authenticated download returns byte-identical content. Test 2 (Phase 02): unattached manager upload is 200 for uploader/admin and 403 for another manager/student; student `POST /credits` is 403; API-mode Student Billing shows "School-managed credits", no "Buy credits" button, and no demo VISA card |
| `e2e/api/notifications.spec.ts` | 2 | Mark-all-read persists to `/notifications/state` and survives reload; muting a category persists per user; original state restored in `finally` |
| `e2e/api/curriculum-library.spec.ts` | 1 | Phase 04: a manager uploads a PDF, creates a library item, and attaches it to a lesson in the Materials dialog; the student and the teacher of that lesson download byte-identical content; credits restored and created items archived in `finally`. The demo regression spec gained `runs the Curriculum Library locally` (local happy path plus UI negatives: picker excludes archived items, no Materials on cancelled lessons, no teacher attach control) |
| `e2e/api/booking.spec.ts` | 1 | Teacher opens a fresh future slot, student books it, credit balance delta is exactly `-1`, lesson reads `scheduled` for the right teacher; `finally` cancels the lesson (freeing the teacher/date/time key for the next run) and restores the balance so repeat runs never drain the seeded student |
| `e2e/api/booking-collision.spec.ts` | 5 | Occupied-key 409s with no state change: student booking on a reopened slot (balance, lesson count, slot claim unchanged), reschedule onto an occupied time (lesson keeps its old time/status), reactivating a cancelled lesson into an occupied key, two concurrent `POST /lessons` (one 201 + one 409, one active row), and collision vs validation (400 `VALIDATION_ERROR`) vs insufficient credit (400 `BAD_REQUEST`) |
| `e2e/api/cancellation-refund.spec.ts` | 1 | Manager books on behalf, teacher files a cancellation with PNG evidence, manager sees the evidence as a blob URL, approves, credit delta is exactly `+1`, lesson reads `cancelled` |
| `e2e/api/homework.spec.ts` | 1 | Teacher assigns homework, student submits it, teacher reviews it (status `Reviewed`, no Review button left) |
| `e2e/api/cache-keys.spec.ts` | 2 | An API sign-in leaves `lumina-school:v1` byte-identical, caches to `lumina-school:api-cache`, and captures the local school into `lumina-school:pending-import` before the bootstrap (a second boot does not replace it); a UUID-only payload is treated as an API cache, not local data, and is not captured |
| `e2e/api/import.spec.ts` | 2 | Seeds a synthetic local school, previews it (no writes, no marker), imports it, and asserts through `/school/bootstrap`: created student with hex avatar and recorded `createdAt`, lesson `endTime`/`createdAt`/`createdBy`, approved request with its reviewed state and attachment, credit sign/amount, byte-identical attachment download, marker row, `v1` untouched; a repeat is 409 and a forced run is 201. Second test: anonymous 401, manager/teacher/student 403 |
| `e2e/api/no-demo-seed.spec.ts` | 2 | D3: an API account boots over a stale offline cache (no `assignments`) plus a real `lumina-school:v1`; no demo homework/course title renders, the stale marker row is replaced, `v1` stays byte-identical, and no "Reset demo" control exists in admin/student/teacher settings. Second test is a Node store probe: `configureSchoolDataSource("api")` + `resetSchool()` leaves the snapshot untouched and logs the warning |
| `e2e/api/credit-concurrency.spec.ts` | 3 | Ledger serialization, API-only (no UI): two concurrent `POST /bookings` on a 1-credit balance -> exactly one 201 + one 422, balance 0, one lesson; two concurrent student cancels -> one 200 `refunded:true` + one 409, +1 once; two concurrent absences -> one 201 + one 409, one refund. `freeTime()` skips both open slots and keys with an active lesson; `finally` restores the balance, closes leftover slots, and cancels the lessons it booked |
| `e2e/api/manager-team-edits.spec.ts` | 3 | Manager edits and pauses/reactivates a team teacher, then a team student (locked Email with `email-locked-note`, `PATCH /users/:id` body carries only `["name"]`, status polled through the admin bootstrap); an admin changing an invited teacher's email sees the invite-result modal and the old link is dead. Fixtures via `apiPost('/users', adminToken, ...)`, `archiveUser` in `finally` |
| `e2e/demo/regression.spec.ts` | 6 | Demo login with any password, local snapshot present, IndexedDB upload + byte-identical download, bell read state and mute survive reload, zero `/api/v1/` requests; an older local snapshot still gains the seeded `assignments`; Settings still resets the demo school and re-seeds `v1`; invitation links are ignored with no invite controls; a demo manager edits a team member with the Email locked and the admin-only note |

| `e2e/api/manager-weekly-schedule.spec.ts`, `e2e/demo/manager-weekly-schedule.spec.ts` | api+demo | 01-12-26: manager/admin per-teacher week grid, slot inspector actions, book-on-behalf modal, cancelled list and team summary (AC1/2/4/5/8). Also teacher-weekly specs cover the shared WeekToolbar |**Known gap (01-12-26): the API e2e suite is not idempotent on the shared dev DB.** Killed or timed-out runs leave residue (open slots, booked lessons) and can drain Mia Chen's credits (restore via admin API `setCreditBalance`, seeded 12). Run `e2e:api` and `e2e:demo` separately and never let a tool timeout kill a run. At 01-12-26 `e2e:api` had 12 unattributed failures on the dev DB (2xx write not visible to next read; baseline not run): see `process/general-plans/backlog/manager-week-calendar-e2e-pending_NOTE_01-12-26.md` and `e2e-spec-residue-hardening_NOTE_01-12-26.md`.
- Safety: the suite never migrates, seeds, resets, truncates, or pushes. `e2e/support/preconditions.ts`
  verifies `/health`, the seeded admin login, the four seeded accounts, and a non-empty lesson
  collection, then fails loudly with the command a human should run (probe: point `E2E_API_URL` at a
  dead port and the `beforeAll` fails every test in the file).
- Residue per run (unavoidable without a disposable DB): one uploaded plan file per upload spec (plus
  one unattached manager upload from the Phase 02 scoping test), one
  booked-then-cancelled lesson, one booked+cancelled lesson with an approved request, one reviewed
  assignment, `notification_state` churn that is restored, and - from `import.spec.ts` - one imported
  student with profile, a course/unit/plan chain, an enrollment, one completed lesson dated 2031-03-05, an
  approved cancellation request, an uploaded PDF, one `school.imported` marker plus a second marker from
  the forced run. `credit-concurrency.spec.ts` adds probe lessons (two future dates, one past date) and
  restores the ledger with `adjustment` entries; it closes the slot it failed to book and cancels the
  lessons it booked. `booking.spec.ts` and `booking-collision.spec.ts` cancel every lesson they create, so
  no *active* row accumulates at a reused teacher/date/time key (cancelled history rows remain by design).
  `booking.spec.ts` also restores the credit it spends via `setCreditBalance` (`e2e/support/api.ts`), so the
  suite no longer drains the seeded student run over run. Unique `runId` markers keep rows attributable; the
  archived D2 execute report
  (`process/features/backend-cutover/completed/d2-one-time-import_19-11-26/d2-one-time-import_EXECUTE_19-11-26.md`)
  lists the residue. Migrations `0003` (`absences.lesson_id` unique) and `0004`
  (`lessons_active_teacher_date_time_uidx`) are applied on default dev `lumina` (as of Nov 23, 2026), so
  `npm run smoke` and `npm run e2e` run directly against `backend/.env` without overrides.
- Failure artifacts: `frontend/test-results/{api,demo}/<test>/` gets `test-failed-1.png`, `video.webm`,
  `trace.zip` (`npx playwright show-trace <zip>`), and `error-context.md`; the HTML report goes to
  `frontend/playwright-report/`. All three folders are gitignored and excluded from ESLint.
- Backend `webServer` uses `npm run start` (no `--watch`): a `tsx watch` child outlived a failed boot on
  Windows and held port 4000. It also runs with `RATE_LIMIT_MAX=100000` and `AUTH_RATE_LIMIT_MAX=100000` (matching `smoke.ts`; without the auth override login volume hits the 30/min auth limit); at the default
  300/min the suite's own volume rejected later specs with `429` on `/health`. Not in CI — see
  `process/features/backend-cutover/backlog/e2e-ci-wiring_NOTE_18-11-26.md`.

### Playwright API CORS pitfall (durable, 2026-12-05)

The API Playwright leg runs the browser app on `:3000` and the backend on `:4000`. If the backend inherits
`CORS_ORIGIN` from `backend/.env` (often a deployed origin), it returns no `Access-Control-Allow-Origin` for
`http://localhost:3000`, every cross-origin call fails, and the suite shows ~12 unrelated failures (teacher
weekly, request history, booking, credit concurrency, account invites, team edits). The root cause was the
origin, not test residue. `frontend/playwright.config.ts` pins `CORS_ORIGIN` and `APP_URL` to
`http://localhost:3000` in the `webServer` env — do not remove them, and do not "fix" downstream failures by
editing specs.

### Isolated throwaway Postgres for DB-backed gates (durable recipe)

When `backend/.env` may point at a real/remote Supabase DB, never run DB-backed gates against it and never
read or edit the env file. Provision a throwaway Postgres 17 on a spare port, migrate + seed it, override
`DATABASE_URL` per command, then tear it down:

```bash
# 1. throwaway cluster on a spare port with a temp data dir (127.0.0.1:5433 used on 05-12-26)
initdb -D "$TMP/pgdata" -U postgres --auth=trust
pg_ctl -D "$TMP/pgdata" -o "-p 5433" -l "$TMP/pg.log" start
createdb -h 127.0.0.1 -p 5433 -U postgres lumina_e2e

# 2. migrate + seed THAT database (never db:reset)
DATABASE_URL="postgresql://postgres@127.0.0.1:5433/lumina_e2e" npm run db:migrate
DATABASE_URL="postgresql://postgres@127.0.0.1:5433/lumina_e2e" npm run db:seed

# 3. run DB-backed gates with the override on each command (Playwright's webServer inherits it)
DATABASE_URL="postgresql://postgres@127.0.0.1:5433/lumina_e2e" npm run smoke
DATABASE_URL="postgresql://postgres@127.0.0.1:5433/lumina_e2e" npm run e2e:api

# 4. stop and delete the temp cluster
pg_ctl -D "$TMP/pgdata" stop -m immediate
rm -rf "$TMP/pgdata"
```

Rules: never set `SMOKE_ALLOW_REMOTE=1` (smoke must run on a local host such as `127.0.0.1`); never run
`db:reset`; `backend/.env` is never modified; `DATABASE_URL` is overridden per command only. This is how the
05-12-26 verification proved `npm run smoke` (18/18, 1154 checks) and `npm run e2e:api` (50/50 twice on the
same dirty DB) without touching the configured Supabase DB.

## Debugging Quick Reference

- **No DB needed:** tests build the app via `buildApp({env})` and use `app.inject`. The `postgres` driver connects lazily, so no query runs.
- **No `.env` loaded:** `app.test.ts` hardcodes its `Env` (a `lumina_test` DATABASE_URL and a test JWT secret of 32+ chars). Do not rely on `backend/.env` in tests.
- **Contract test imports frontend types:** `contract.test.ts` imports `../../frontend/app/lib/school/types`. Changing `SchoolCollections`, `SchoolSettings`, bootstrap keys, or the schema version in the frontend can fail a backend test (this is the point).
- **Error shape:** `{error:{code,message,details?}}`; ZodError becomes 400 `VALIDATION_ERROR`.
- **`db:reset` is destructive** (truncates all tables, refuses production). Never use it as a gate.
- **Smoke credentials:** demo accounts `admin@`, `manager@`, `manager2@`, `teacher@`, `student@` at `lumina.school`. API mode password `Password123!`; demo UI accepts any non-empty password.
- **Mode flags (frontend):** `isDemoMode()` is true unless `NEXT_PUBLIC_DEMO_MODE === "false"`; `isApiDataMode()` needs `NEXT_PUBLIC_DATA_SOURCE === "api"` and demo off. Demo store is browser localStorage key `lumina-school:v1`; Settings "Reset demo workspace" reseeds it.
- **Services branch twice:** each frontend service has a local and an API branch; verify both modes when changing one.
- **Next 16:** `frontend/AGENTS.md` says to read `node_modules/next/dist/docs/` before writing Next code.

## Known Gaps

- No frontend component tests (the Vitest suite covers services, permissions and copy guards, not rendered screens); browser coverage is the Playwright parity suite (50 API tests
  across auth, uploads, notifications, booking, booking collisions, cancellation/refund, credit races,
  homework, manager team edits, manager/teacher weekly schedules, request history, API boot with no demo data, import, and the Curriculum Library, plus 27 demo tests).
- Phase 05 closed the Phase 04 gaps: the library service guards are unit-tested (`frontend/tests/library.test.ts`) and the API-mode visual probe plus Phase 03 P3-13 passed at 390px. Still open: the `createLibraryItem` happy path needs a FileReader/IndexedDB shim (`backlog/frontend-library-create-item-unit-test_NOTE_25-11-26.md`); smoke has no rebook 409 or other-student 403 case (`backlog/phase-05-review-residuals_NOTE_25-11-26.md`); one e2e webServer 240 s startup timeout was seen once in Phase 04 and not reproduced (`backlog/e2e-startup-timeout-flake_NOTE_24-11-26.md`, Phase 06).
- Authenticated business rules not in the parity suite (course ownership, publish/archive, absences,
  ratings) are covered by `npm run smoke` and by hand only (rebook has its own smoke domain).
- Credit races are covered: `e2e/api/credit-concurrency.spec.ts` fires two concurrent bookings, cancels, and
  absences and asserts exactly one winner. The balance read and debit are serialized per student by
  `lockStudentCredits` (advisory transaction lock, Nov 20, 2026). `POST /lessons` debits 1 credit and refunds
  only lessons that still carry a matching `booking` debit for the same student (`isLessonCharged`); plan
  selection is row-locked (`.for("update")`); smoke asserts the debit delta and the uncharged/reversed cases.
- Any new spec that spends credits must restore the balance with `setCreditBalance` in `finally`; the seeded
  student had been drained to 0.25 credits by repeated `booking.spec.ts` runs and was topped back up to 24 on
  20-11-26.
- Active teacher/date/time uniqueness is enforced by `lessons_active_teacher_date_time_uidx` (migration
  `0004`, now applied on default dev `lumina` as of Nov 23, 2026) and proved by `booking-collision.spec.ts`
  (five cases) plus a DB duplicate query after each run. Any new spec must still avoid a teacher/date/time
  that already has an active lesson, and cancel what it books in `finally`.
- CI exists and is green (`.github/workflows/ci.yml`, four jobs; run #1 `46216925296` passed 29-11-26); backend "build" is
  typecheck only. The parity suite's CI wiring (`e2e-ci-wiring_NOTE_18-11-26.md`) is done and proven: the `e2e` job runs
  a `postgres:17-alpine` service, `db:migrate`, `db:seed`, then `npm run e2e`.
- The parity suite runs against a shared database and leaves fixture rows behind by design; until a
  disposable test database exists, residue is documented rather than cleaned. Today the nearest thing is
  `lumina_review`, a disposable clone used for migration and collision work.

## Last Verified Test Run

2026-12-11 (email-only password reset, local `lumina` DB with `DATABASE_URL`/`NODE_ENV` overridden per command; ports 3000/3100/4000/4100 checked free afterwards): `npm run typecheck` and `npm run lint` exit 0 (4 known `<img>` warnings); backend vitest **236 tests / 27 files** (new `password-reset.test.ts` 14, `password.test.ts` 7, `auth-lifecycle.test.ts` 8); frontend vitest **200 tests** (new `password-reset.test.ts`); `npm run smoke` **17/18 domains / 1153 checks**, auth domain **78 checks** green — only `lessons` failed: the run began 09:05 and `nextSlot(0)` schedules today at 08:00, so the API correctly rejected a past time (fixture, not the diff); `npm run e2e:api` on the 16 non-quota files **47/48** (auth.spec 5/5 including the emailed reset lifecycle; the single failure is the pre-existing `credit-concurrency` absence test, see `backlog/e2e-absence-past-lesson-guard_NOTE_11-12-26.md`), with the two localStorage-quota specs excluded (`cache-keys`, `no-demo-seed`); `npm run e2e:demo` **32/32**; `git diff --check` clean. Local env gotcha: `backend/.env` holds real Google OAuth credentials, so the one-time Meet dialog appeared for teacher sign-ins and produced five 3-minute timeouts; `frontend/playwright.config.ts` now clears `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET`/`GOOGLE_REDIRECT_URI` for the suite. Validators: context-discovery only the accepted `.agents/skills` deviation; plan-inventory 0 failures (before archiving this plan).

2026-12-05 (teacher-weekly-schedule + request-history DB verification, isolated throwaway Postgres 17 on `127.0.0.1:5433`; `backend/.env` never read or edited, `DATABASE_URL` overridden per command): `db:migrate` + `db:seed` on the throwaway DB; `npm run smoke` **18/18 domains / 1154 checks** (incl. request-history `requests`-domain role shapes, sentinel scans, `reviewNote` cutoff, deleted-lesson row); `npm run e2e:api` **50/50 twice in a row** on the same (dirty) DB (2.2m, 2.1m), including `teacher-weekly-schedule.spec.ts` (15 tests), `manager-weekly-schedule.spec.ts`, `request-history`, `cancellation-refund` and `curriculum-library`; demo Playwright 27/27. DB-free gates from the same closeout: `npm run typecheck`, `npm run lint`, `npm run build`, `npm run build:bundle --workspace @lumina/backend`, `git diff --check` all exit 0; backend vitest 16 files / **139 tests**; frontend vitest 19 files / **142 tests**; G-GUARD empty; risk-artifact validator 0 warnings / 0 failures. The earlier ~12 API-suite failures were a missing `Access-Control-Allow-Origin` (CORS root cause), now pinned in `frontend/playwright.config.ts`.

2026-11-29 (Phase 06 CI & Docker Compose, EVL plus the first GitHub Actions run): local — `npm run typecheck` and `npm run lint` exit 0; backend vitest 15 files / **131 tests** (`app.test.ts` 6, `db-types.test.ts` 16, `bootstrap-admin.test.ts` 2); frontend vitest 14 files / 87 tests; `npm run build` green with `output: "standalone"`; `npm run build:bundle` emits three bundles and each boots; migrator 8/8 idempotent; bootstrap CLI creates an `invited` admin then refuses; `npm run smoke` 18/18 domains / **1071 checks**; `npm run e2e` API **33/33** on a fresh disposable seed + demo 6/6; three YAML files parse; `git diff --check` clean; migrations untouched (`0008` free). CI — run `46216925296` (run #1, `developing`, head `b48a9b3`) **success on all four jobs**: `static` 1.1 min, `integration` 1.2 min (migrate + seed + smoke), `e2e` 2.8 min (migrate + seed + Playwright, closing AC11), `images` 2.5 min (merged `docker compose config`, both `docker build`s, `.env.local` grep, image-content assertions — closing the Docker-build half of AC9/AC10/AC14). `docker compose up` still never executed; AC12 (clean-checkout walkthrough) still open. Risk pack 0 failures / 0 warnings; plan-inventory 0/0 (0 active, 18 completed); umbrella state 0/0; all-context 0/0.

2026-11-27 (per-sender-invite-limit, pre-Phase-06 follow-up #3; EVL re-run with a per-process `DATABASE_URL` pointing at the local `lumina` DB, because `backend/.env` pointed at a remote pooler and the smoke guard correctly refuses non-local hosts): `npm run typecheck` and `npm run lint` exit 0 (lint needed the literal control-character range replaced with `\p{Cc}\p{Cf}`); backend vitest 14 files / **118 tests** (`invite-budget.test.ts` 3, `invites.test.ts` 11, `db-types.test.ts` 7); frontend vitest 14 files / 87 tests (unchanged); `npm run smoke` 18/18 domains, **1071 checks** (invites 139, auth 61, team-edits 224, library 170, credits 68); `npm run e2e` API 31/33 (the same two dev-data localStorage quota failures) + demo 6/6; low-cap live probe on a fresh backend at `PORT=4300` with `INVITE_SEND_MAX_PER_HOUR=2` and `MAIL_MAILER=log` → 201, 201, 429 `RATE_LIMITED` (`Too many invitations, retry in 3581 seconds`), listing exactly 2, both fixtures archived 200; `git diff --check` clean; `backend/src/db` and dependency diffs empty; plan artifact strict 0/0, plan-inventory `failures: []`, all-context clean, context-discovery and skills only the accepted `.agents/skills` deviation.

2026-11-26 (public-self-register-disable, pre-Phase-06 follow-up #2; EVL re-run on default `backend/.env`): `npm run typecheck` and `npm run lint` exit 0; backend vitest 13 files / **112 tests** (`contract.test.ts` 12); frontend vitest 14 files / 87 tests; `npm run smoke` 18/18 domains, **1063 checks** (auth 61, team-edits 224, invites 131, library 170, credits 68); `npm run e2e` API 31/33 (2 failures are the dev-data localStorage quota gap, not the diff) + demo 6/6; live probe: `POST /auth/register` → 403 `FORBIDDEN`, no `Set-Cookie`, identical bodies for two emails, login after → 401, 0.7-3.1 ms; `git diff --check` clean; plan-inventory and all-context validators clean, context-discovery only the accepted `.agents/skills` deviation.

2026-11-26 (manager-team-edits, pre-Phase-06 fix, executor run plus independent vc-tester EVL, then the review follow-up fix; default `backend/.env`): `npm run typecheck` and `npm run lint` exit 0; backend vitest 13 files / 111 tests; frontend vitest 14 files / 87 tests (after the N1/N2 follow-up); `npm run smoke` 18/18 domains, 1060 checks (team-edits 224, profile 19, invites 131, auth 58); `npm run e2e` 33 API + 6 demo with ports 3000/3100/4000 verified free first; `git diff --check` clean; `git status --porcelain -- backend/src/db` empty; dependency diff empty; logging grep 0 matches. The follow-up re-ran typecheck, lint, frontend vitest and e2e only (no backend file changed).

2026-11-25 (Phase 05 Parity Polish and Unit Tests, independent vc-tester EVL, default `backend/.env`): `npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 7 files, 61 tests; `npm run test --workspace @lumina/frontend`: 10 files, 54 tests; `npm run smoke`: 16/16 domains, 705 checks (rebook 64), exit 0; `npm run e2e`: 27/27 API + 4/4 demo with no startup timeout; `git diff --check` clean; `git status --porcelain -- backend/src/db` empty; `npm ci` then typecheck and frontend tests green.

Previous: 2026-11-24 (Phase 04 Curriculum Library, independent vc-tester EVL #2 after the Step F review fixes, default `backend/.env`): `npm run db:migrate` no-op (`0005`, `0006` applied; `0005` hash unchanged); `npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 7 files, 61 tests passed; `npm run smoke`: 16/16 domains, 656 checks (uploads 61, library 170, credits 68, auth 58), exit 0; `npm run e2e`: 27/27 API + 4/4 demo; `git diff --check` clean. One e2e webServer startup timeout (240 s) was seen once during execute and passed on rerun.

2026-11-24 (Phase 03 auth lifecycle hardening, independent vc-tester EVL, default `backend/.env`): `npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 6 files, 43 tests passed; `npm run smoke`: 15/15 domains, 463 checks (auth 58), exit 0; `npm run e2e`: 26/26 API + 3/3 demo, no 429; `git status --porcelain -- backend/src/db` empty. Known gap: the agent-probe visual check of `PasswordChangeCard` / `ResetPasswordModal` at 390px was not run. Limiter behavior at the real default (30/min) is proven by vitest only.

2026-11-23 (Phase 02 security & staff-managed credits, default `backend/.env` with no overrides):
`npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 5 files, 31
tests passed; `npm run smoke`: 14/14 domains, 405 checks, settings restored, exit 0; `npm run e2e`: 24/24
API + 3/3 demo passed; post-run DB check: 0 active duplicate groups.

2026-11-23 (Phase 01 dev `lumina` migration `0004` alignment, default `backend/.env` with no overrides):
`npm run db:migrate` (5 migrations, `lessons_active_teacher_date_time_uidx` live on `lumina`),
`npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 5 files, 30
tests passed; `npm run smoke`: 14/14 domains, 375 checks, settings restored, exit 0; `npm run e2e`: 23/23
API + 3/3 demo passed; post-run DB check: 0 active duplicate groups.

2026-11-23 (booking collision + refund policy, on the disposable `lumina_review` database): `npm run
typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 5 files, 30 tests passed;
`npm run smoke`: 14/14 domains, 375 checks, settings restored, exit 0; `npm run e2e:api` 23/23 twice back
to back (no cleanup between runs); `npm run e2e:demo` 3/3; `git diff --check` exit 0. DB check after both
runs: 0 active duplicate groups. Migration `0004` applied to `lumina_review` only; dev `lumina` untouched.

2026-11-20 (D3 closeout): `npm run e2e` twice back to back on the final code: run 1 API 15/15 (58.0 s) +
demo 3/3 (13.5 s), run 2 API 15/15 (53.9 s) + demo 3/3 (11.8 s), exit 0 both times, no cleanup between
runs. `npm run typecheck` and `npm run lint` exit 0; `npm run test --workspace @lumina/backend`: 5 files,
30 tests passed; `npm run smoke`: 13/13 domains, 353 checks, settings restored, exit 0; `git diff
--check` exit 0.

2026-11-18 (D1): `npm run e2e` twice back to back: API 9/9 (41.0 s, then 40.6 s) + demo 1/1 (10.0 s each),
exit 0 both times, no leftover node processes or bound ports afterwards. Same day: deliberate red run
(screenshot/video/trace written, exit 1, reverted); precondition probe against a dead API base failed
every test in the file with an actionable message and repaired nothing; `npm run test --workspace
@lumina/backend`: 4 files, 17 tests passed; `npm run smoke`: 13/13 domains, 343 checks, exit 0 (plus a
deliberate red run that exited 1).

## Mail Harness Guards (account-invites fix)

- Tests never send real mail. Smoke injects an array mailer and sets `MAIL_MAILER=array` with `NODE_ENV=test` (startup assertion); the Playwright backend runs `MAIL_MAILER=log`, `NODE_ENV=development`, `INVITE_RESEND_COOLDOWN_SECONDS=0`. `smtp` is refused under `NODE_ENV=test`, and CI must keep `MAIL_MAILER` unset or `log`.
- Check ports 3000, 3100, and 4000 are free before `npm run e2e` (`netstat -ano | findstr ":3000 :3100 :4000"`).
- A combined run (typecheck/lint in parallel with vitest) once timed out `beforeAll` hooks in app/contract/auth-lifecycle; isolated runs were green. Do not run them concurrently.
- Real SMTP delivery (AC-19) was verified manually on 26-11-26 (user-gated Step F, passed): automated gates never send real mail, so a future change to the mail transport needs another user-approved manual send.

2026-11-26 (account-invites fix, independent vc-tester EVL after review fix cycle 1, default `backend/.env`): `npm run db:migrate` no-op (`0007` applied); `npm run typecheck` and `npm run lint` exit 0; backend vitest 12 files / 98 tests; frontend vitest 11 files / 62 tests; `npm run smoke` 17/17 domains, 835 checks (invites 130, no 500s); `npm run e2e` 30 API + 5 demo; `git diff --check` clean; literal-removal and logging gates clean; `npm ci` + typecheck with a lockfile diff of only nodemailer.
