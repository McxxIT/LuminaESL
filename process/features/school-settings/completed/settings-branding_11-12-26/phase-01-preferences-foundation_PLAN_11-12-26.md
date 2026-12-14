---
name: plan:settings-branding-phase-01-preferences-foundation
description: "Settings Integrity and Branding — Phase 01: server-persisted user preferences foundation"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: phase-01
---

# Phase 01 — Preferences Foundation

**Date**: 11-12-26
**Complexity**: MEDIUM
**Status**: ✅ COMPLETE (code commit `d3663e6`)
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/completed/settings-branding_11-12-26/phase-01-preferences-foundation_REPORT_11-12-26.md

---

## Overview

Student and teacher settings only exist in `localStorage` today
(`lumina-student-workspace:<email>` / teacher equivalent), so they do not survive a device change
and the server cannot gate email delivery on them. This phase adds a server-side preference store
with a dual-mode client (API mode = server, demo mode = local), migrates existing browser settings
once, and wires the two Settings screens to it. Every later phase reads preferences from this
layer.

## Research Findings

Recorded 11-12-26 before execution (read-only pass over the listed touchpoints):

- **Schema/migrations**: `backend/src/db/schema.ts` holds 27 tables; migrations run `0000`–`0012`
  with the journal at `backend/src/db/migrations/meta/_journal.json`. `npm run db:generate` produced
  exactly one new `0013` that only creates `user_preferences` (no ALTER/DROP of an existing table).
- **Bootstrap**: `backend/src/routes/school.ts` loads tables through `runLimited` (4 concurrent, because
  the postgres.js pool is 10) and returns `{version, seededAt, settings, collections}`. The contract test
  imports the frontend types and asserts `BOOTSTRAP_SETTINGS_KEYS.length === 7`.
  `SCHOOL_SCHEMA_VERSION` is duplicated in `frontend/app/lib/school/types.ts`; both must move together.
- **Current persistence**: student/teacher settings live only in per-account localStorage
  (`lumina-student-workspace:<email>`, `lumina-teacher-workspace:<email>`); demo data lives in
  `lumina-school:v1` / API cache in `lumina-school:api-cache`. Settings saves were fire-and-forget and
  always showed "Settings saved."
- **Service pattern**: every frontend service branches on `isApiDataMode()` and returns `ServiceResult`
  (`ok/value` or `ok:false/error`); API mode uses `request()` from `lib/api/client`.
- **Auth/activity**: protected routes use `preHandler: app.authenticate` with `request.user.sub`;
  `logActivity` accepts a closed `ActivityAction` union, so the new action must be added to
  `backend/src/lib/activity.ts` (TypeScript error otherwise).
- **Scope**: `PATCH /settings` is admin/manager school-wide settings; per-user preferences need a
  separate self-only route (no `:id`) so a user can never read/write another user's row.

## Decision Summary

| Decision | Chosen | Rejected alternative | Why |
|---|---|---|---|
| Storage shape | One `jsonb` column `user_preferences.preferences` | One column per preference | Phases 02–05 add fields; jsonb avoids three more migrations and keeps the API shape identical to the client type |
| Row model | One row per user, `userId` PK/FK cascade | Append-only history rows | Preferences are latest-value state; activity log already records that a change happened |
| Validation | Per-field `catch(default)` on read, `.strict()` on PATCH | Whole-object reject on read | A corrupt single value must not blank every preference |
| Read path | Returned inside `/school/bootstrap` **and** via `GET /preferences` | Separate fetch only | One round trip on sign-in; the route still exists for targeted refresh |
| Schema version | `SCHOOL_SCHEMA_VERSION` 3 → 4, client accepts 1..4 | Hard equality check | An older cached/backend payload must still hydrate (defaults applied) |
| Client source of truth | API mode = server row; demo mode = `lumina-preferences:v1:<email>` | Keep writing the workspace key | Server must own API-mode state; demo must stay fully local |
| Legacy migration | One-time PATCH when `preferencesUpdatedAt` is null, guarded by `lumina-preferences:migrated:v1:<email>` | Continuous sync | Prevents overwriting later server-side changes |
| Field set | Superset of student + teacher settings (`studentMessages`, `productUpdates` retained) | Trim to today's visible controls | Avoids a migration when later phases remove/re-add toggles; hidden fields stay inert |



- Phase 0 (plan creation) complete: this file, the umbrella, and the other four phase plans exist.
- Baseline recorded: `npm run typecheck`, `npm run lint`, `npm run test` all exit 0 at program start.
- Research pass done: current schema/migration numbering, bootstrap contract, student/teacher
  workspace persistence, and the service dual-branch pattern confirmed.

## Blast Radius

- `backend/src/db/schema.ts` — new `userPreferences` table
- `backend/src/db/migrations/0013_*.sql` + `meta/0013_snapshot.json` + `_journal.json` (additive)
- `backend/src/lib/preferences.ts` (new) — zod schema, defaults, pure merge/normalize
- `backend/src/routes/preferences.ts` (new) — `GET` / `PATCH`
- `backend/src/routes/index.ts`, `backend/src/routes/school.ts` — mount + bootstrap key
- `backend/tests/preferences.test.ts` (new), `backend/tests/contract.test.ts` (update)
- `frontend/app/lib/school/types.ts`, `frontend/app/lib/types.ts` — preference types
- `frontend/app/lib/school/store.ts` — preference slice + API cache handling
- `frontend/app/lib/school/api/bootstrap.ts` — accept the new key, bump schema version
- `frontend/app/lib/school/services/preferences.ts` (new) — dual-branch service
- `frontend/app/lib/hooks/usePreferences.ts` (new)
- `frontend/app/components/student/useStudentWorkspace.ts`, `teacher/useTeacherWorkspace.ts`
- `frontend/app/components/student/StudentSettings.tsx`, `teacher/TeacherSettings.tsx`
- `frontend/tests/preferences.test.ts` (new); `frontend/e2e/api/settings.spec.ts` (new or extend)

## Implementation Checklist

### Step A — Schema and pure policy

- [x] A1. Added `userPreferences` to `schema.ts`: `userId` uuid PK/FK users (cascade), `preferences` jsonb not null default `'{}'`, `updatedAt` timestamptz default now not null.
- [x] A2. Generated the additive migration `0013_public_sasquatch.sql` with `npm run db:generate --workspace @lumina/backend`; it only creates `user_preferences` + its FK (no ALTER/DROP of existing tables).
- [x] A3. Created `backend/src/lib/preferences.ts` with `DEFAULT_PREFERENCES`, a per-field `.catch(default)` read schema, and a strict patch schema covering `theme`, `compactSchedule`, `showLocalTimezone`, `emailNotifications`, `lessonReminders`, `newBookingAlerts`, `weeklySummary`, `productUpdates`, `autoJoinReminder`, `autoAcceptBookings`, `studentMessages`, `bufferMinutes`, `defaultDuration`, `language`.
- [x] A4. Unit-tested normalization in `backend/tests/preferences.test.ts` (6 tests): defaults for unusable input, unknown keys dropped, per-field fallback, partial merge, strict patch rejection.

### Step B — API routes

- [x] B1. `GET /preferences` (`authenticate`) returns normalized preferences for `request.user.sub`; absent row yields defaults with `updatedAt: null`.
- [x] B2. `PATCH /preferences` (`authenticate`) validates a partial body, upserts one row (`onConflictDoUpdate`), logs `user.preferences_updated` with only the changed key names.
- [x] B3. Mounted under `/api/v1/preferences` in `routes/index.ts`; no `:id` path exists.
- [x] B4. Contract test asserts both routes exist and return 401 unauthenticated; `preferences.test.ts` covers unknown-key/enum rejection; the upsert path was exercised by the live probe (no separate concurrent-PATCH test — see Deviations).

### Step C — Bootstrap and client contract

- [x] C1. `GET /school/bootstrap` now returns `preferences` and `preferencesUpdatedAt` for the signed-in user, sourced from the same normalized row.
- [x] C2. Added `SchoolPreferences` to `frontend/app/lib/school/types.ts` and `SchoolData.preferences` / `preferencesUpdatedAt`; keys mirror the backend zod output.
- [x] C3. Bumped `SCHOOL_SCHEMA_VERSION` 3 → 4 on both sides; `parseSchoolData` accepts versions `1..4` and defaults/sanitizes missing preferences.
- [x] C4. Backend contract test asserts the backend and frontend preference key sets are equal.

### Step D — Store, service, hook

- [x] D1. Added the `preferences` slice to the school store with `applySchoolPreferences`; demo mode persists to `lumina-preferences:v1:<email>` seeded once from the legacy workspace key; API mode hydrates from bootstrap.
- [x] D2. Added `services/preferences.ts` with the `ServiceResult` + `isApiDataMode()` pattern (API branch PATCHes; demo branch is handled by the hook).
- [x] D3. Added `usePreferences()` returning `{ preferences, updatedAt, saving, error, update, reset }` with optimistic update and rollback on API failure.
- [x] D4. One-time migration: in API mode, if `preferencesUpdatedAt` is null and a legacy workspace key holds settings, PATCH once and set `lumina-preferences:migrated:v1:<email>`; the legacy key is never deleted in demo mode.

### Step E — Wire the Settings screens

- [x] E1. `StudentSettings` / `TeacherSettings` read and write through `usePreferences`; workspace hooks derive `StudentSettings` / `TeacherSettings` from the shared preference set.
- [x] E2. Demo mode still saves locally and shows the same success notice.
- [x] E3. Manager notification mutes remain on `notification_state`; no bell code was touched.
- [x] E4. The screen awaits the save and shows "Settings saved." only on `ok`; a failed write surfaces the service error instead.

### Step F — Verification

- [x] F1. Backend tests cover defaults, merge, validation, auth. The live probe additionally proved GET → PATCH → GET persistence, the DB row, the activity row, self-only isolation (teacher sees own defaults), and bootstrap v4 carrying preferences.
- [x] F2. Frontend unit tests cover the normalizer, both role mappings, and bootstrap fallbacks. Hook rollback is verified by code review, not an automated React test (see Deviations).
- [x] F3. UI e2e for reload/relogin is explicitly deferred to Phase 02/03 when the theme/display UI lands; the API persistence half was proven by the live probe (see `phase-01-e2e-deferral_NOTE_11-12-26.md`).
- [x] F4. Full backend/frontend suites, typecheck, lint, and build are green; settings screens render from defaults in the build and workspace mappings.


## Phase Completion Rules

- All checklist items are checked or explicitly deferred with a backlog note in the program folder.
- Every step's test gate is green before moving to the next step (no batching to the end).
- `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` exit 0.
- The phase report records commands, outcomes, deviations, and regression results.

## Acceptance Criteria

- A signed-in student/teacher can change a preference, reload, and see it preserved in API mode.
- A second browser/device sees the same preference after login.
- Demo mode still works with no API calls and preserves preferences locally.
- A browser that already had legacy settings has them migrated once, without data loss.
- `GET/PATCH /preferences` are self-only and validated.
- The bell/manager mutes are unaffected.

## Exit Gate

```bash
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend
npm run test --workspace @lumina/frontend
npm run build
# Expected: all exit 0

npm run smoke
# Expected: 18 domains green (hybrid; record result)

npx playwright test --config frontend/playwright.config.ts frontend/e2e/api/settings.spec.ts
# Expected: pass (or documented environment blocker)
```

- Preferences survive reload + relogin in API mode.
- Legacy localStorage migration proven once with a seeded legacy key.
- Phase report written to the destination above.

## Blockers That Would Justify BLOCKED Status

- Migration numbering collides with an unmerged migration in the worktree.
- Bootstrap contract change breaks the shared `types.ts` contract test in a way that requires a
  frontend/backend design decision (record and pause).
- Postgres unavailable for the hybrid gate (record; code gates may still pass).

## Phase Loop Progress

Orchestrator reads this before deciding which subagent to spawn next. The canonical 7-step inner loop
`R → I → P → PVL → E → EVL → UP` SKIPS SPEC.

- [x] 1. RESEARCH — schema/migration state, bootstrap contract, persistence paths, drift checked (see Research Findings)
- [x] 2. INNOVATE — storage shape (jsonb vs columns) and migration strategy decided; Decision Summary written
- [x] 3. PLAN-SUPPLEMENT — gaps folded into the checklist (bootstrap keys, schema version tolerance, activity action, self-only route)
- [x] 4. PVL — full V1-V7 written into Validate Contract below
- [x] 5. EXECUTE — all checklist items done; per-section gates green; deviations recorded
- [x] 6. EVL — code + hybrid gates green (smoke 17/18 known fixture; live probe green); EVL summary in report
- [x] 7. UPDATE PROCESS — report + deferral note written, umbrella state updated, code commit `d3663e6`

**Validate-contract required before execute.** A placeholder or partial contract blocks EXECUTE.


## Touchpoints

- `backend/src/db/schema.ts`
- `backend/src/db/migrations/0013_*.sql` (+ meta)
- `backend/src/lib/preferences.ts`
- `backend/src/routes/preferences.ts`
- `backend/src/routes/index.ts`
- `backend/src/routes/school.ts`
- `backend/tests/preferences.test.ts`
- `backend/tests/contract.test.ts`
- `frontend/app/lib/types.ts`
- `frontend/app/lib/school/types.ts`
- `frontend/app/lib/school/store.ts`
- `frontend/app/lib/school/api/bootstrap.ts`
- `frontend/app/lib/school/services/preferences.ts`
- `frontend/app/lib/hooks/usePreferences.ts`
- `frontend/app/components/student/useStudentWorkspace.ts`
- `frontend/app/components/teacher/useTeacherWorkspace.ts`
- `frontend/app/components/student/StudentSettings.tsx`
- `frontend/app/components/teacher/TeacherSettings.tsx`
- `frontend/tests/preferences.test.ts`
- `frontend/e2e/api/settings.spec.ts`

## Public Contracts

- `GET /api/v1/school/bootstrap` gains `preferences`; existing collection keys unchanged.
- `GET|PATCH /api/v1/preferences` are authenticated and self-only.
- Demo mode performs no network writes for preferences.
- `SCHOOL_SCHEMA_VERSION` increments; older responses fall back to defaults.

## Verification Evidence

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run smoke
# Expected: exit 0 (hybrid; Postgres required)
```

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/phase-01-preferences-foundation_PLAN_11-12-26.md`
- Last completed step: step 7 (UPDATE PROCESS) — report + deferral note written, umbrella updated
- Validate-contract status: WRITTEN (V1-V7 below)
- Code commit: `d3663e6`
- Next step: none in this phase; proceed to `phase-02-dark-mode_PLAN_11-12-26.md`

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Hybrid DB rule: `backend/.env` points at production Supabase; use the throwaway-cluster recipe in
  `process/context/tests/all-tests.md` (§Isolated throwaway Postgres) with per-command `DATABASE_URL`/`NODE_ENV`.
- Known fixture: `smoke` `lessons` fails after 08:00 local because `nextSlot(0)` starts at 08:00; not a regression.

## Validate Contract

| ID | Check | Verdict | Evidence |
|---|---|---|---|
| V1 | Goal alignment: server-persisted preferences, dual mode, no demo/API leakage | PASS | `user_preferences` + self-only routes; `usePreferences` branches on `isApiDataMode()`; demo key is separate |
| V2 | Blast radius accuracy | PASS | Diff matches the listed touchpoints; three new frontend modules and one new migration were predicted |
| V3 | Test tier assignment | PASS-WITH-CONDITIONS | Automated: backend/frontend unit + contract. Hybrid: live HTTP probe on throwaway Postgres. Known gap: UI e2e deferred to Phase 02 (`phase-01-e2e-deferral_NOTE_11-12-26.md`) |
| V4 | Exit-gate command accuracy | PASS | All commands exist and ran; smoke 17/18 with the documented time-of-day fixture failure |
| V5 | Evidence plan realism | PASS | Typecheck/lint/test/build + DB row/activity/bootstrap probe recorded in the report |
| V6 | Risk gates | PASS | Additive migration only; no `db:reset`; `backend/.env`/Supabase untouched; `MAIL_MAILER=log`; no secrets in logs |
| V7 | Contract/type consistency | PASS | Backend/frontend preference key sets asserted equal; `SCHOOL_SCHEMA_VERSION` 4 both sides; client accepts 1..4 |

Conditions: the UI e2e known gap must be closed in Phase 02 before the Settings Appearance work is
called verified.

