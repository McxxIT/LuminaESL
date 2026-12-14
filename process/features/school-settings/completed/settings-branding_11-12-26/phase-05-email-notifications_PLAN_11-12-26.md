---
name: plan:settings-branding-phase-05-email-notifications
description: "Settings Integrity and Branding — Phase 05: real reminder, new-booking, and weekly-summary emails via CLI job + cron route"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: phase-05
---

# Phase 05 — Email Notifications

**Date**: 11-12-26
**Complexity**: LARGE
**Status**: ✅ COMPLETE
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/completed/settings-branding_11-12-26/phase-05-email-notifications_REPORT_11-12-26.md

---

## Overview

Only invites and password resets send mail today. The notification toggles are stored but nothing
reads them, and there is no scheduler. This phase adds a delivery ledger, a pure planner, a CLI job,
and a secret-guarded cron route that send lesson reminders, new-booking alerts, and a weekly summary
— gated by the Phase 01 preferences and deduplicated per user/kind/target. Toggles that have no
feature behind them (product updates, student messages) are removed.

## Entry Gate

- Phase 01 complete: server preferences are the gate source.
- Phase 04 complete: school name is available to email builders.
- Research confirms SMTP/mailer config and a test mailer that never sends real mail.

## Blast Radius

- `backend/src/db/schema.ts` + migration `0015_*.sql` — `email_deliveries`
- `backend/src/jobs/notify.ts` (new) — planner + sender
- `backend/src/lib/notification-emails.ts` (new) — templates (text + HTML, escaped)
- `backend/src/routes/jobs.ts` (new) — cron route
- `backend/src/routes/index.ts`, `backend/src/config/env.ts` — mount + `JOBS_SECRET` / `JOBS_TIMEZONE`
- `backend/scripts/notify.ts` (new) + root/backend `package.json` — `jobs:notify`
- `backend/vercel.json` — `crons` entry
- `.env.example`, `README.md` — job docs and Vercel scheduling limits
- `frontend/app/components/student/StudentSettings.tsx`, `teacher/TeacherSettings.tsx` — remove fake toggles, match cadence copy
- `frontend/app/lib/types.ts`, `frontend/app/lib/data.ts` — drop `productUpdates` / `studentMessages` if no longer used
- `backend/tests/notify-planner.test.ts`, `backend/tests/jobs-route.test.ts`, `backend/tests/notification-emails.test.ts`
- `backend/tests/invite-email.test.ts` regression

## Implementation Checklist

### Step A — Ledger and planner

- [x] A1. Add `emailDeliveries`: `id` uuid PK, `userId` FK users, `kind` text, `targetKey` text,
  `sentAt` timestamptz default now; unique index `(userId, kind, targetKey)`.
- [x] A2. Generate migration 0015 (additive).
- [x] A3. Write pure planner functions that take `{ now, lessons, preferences, deliveries }` and
  return candidate sends:
  - 24h reminder: lesson start in `[now+23h, now+25h]`, student + teacher, kind `lesson_reminder_24h`.
  - 1h reminder: start in `[now+30m, now+90m]`, kind `lesson_reminder_1h`, only if the 24h one was sent.
  - New booking: lesson `createdAt` since last successful run (or a fixed window), teacher only,
    kind `new_booking`.
  - Weekly summary: Monday in `JOBS_TIMEZONE`, one per user, last summary > 6 days ago, kind `weekly_summary`.
- [x] A4. Enforce gating: `emailNotifications` master, per-kind preference, user `active`, email present.
- [x] A5. Unit-test windows, dedup, gating, timezone boundaries, and no-candidate cases with a fake clock.

### Step B — Job runner and route

- [x] B1. Implement `backend/src/jobs/notify.ts`: load candidates in batches, send via the injected
  mailer, insert delivery rows in the same transaction/step, continue past a single send failure,
  return `{ sent, skipped, failed }`.
- [x] B2. CLI `backend/scripts/notify.ts` with `--dry-run`, `--limit`, `--kind`; root/backend scripts `jobs:notify` and `jobs:notify:dry`.
- [x] B3. `GET /api/v1/jobs/notify` guarded by `JOBS_SECRET` or `CRON_SECRET`
  (`Authorization: Bearer` or `x-jobs-secret`); 404/disabled when neither is configured; never
  anonymous.
- [x] B4. Add the `crons` entry to `backend/vercel.json` and document that Vercel Hobby allows only a
  daily cron — production reminders need Pro or an external scheduler; the CLI works regardless.
- [x] B5. Add env schema entries: `JOBS_SECRET`, `CRON_SECRET` (fallback), `JOBS_TIMEZONE`
  (default `Asia/Singapore`), all optional.
- [x] B6. Tests: route auth (missing/wrong/valid secret), disabled without secret, dry-run writes
  nothing, idempotent re-run sends nothing the second time, a failing send does not duplicate later.

### Step C — Email templates

- [x] C1. Create text + HTML templates for reminder, new-booking, and weekly summary; escape all
  user/content values; use the Phase 04 school name.
- [x] C2. Reminder includes date/time, teacher/student names, and the join link when present
  (`lessons.meetingUrl`) — never the raw classroom code alone.
- [x] C3. Weekly summary includes counts (lessons completed, upcoming, credits left for students;
  lessons/absences/rating for teachers) with no sensitive notes.
- [x] C4. Tests: rendering, escaping, fallback name, and no logo dependency.

### Step D — Settings cleanup

- [x] D1. Remove `productUpdates` (no such email) and `studentMessages` (no messaging feature) from
  both Settings screens and the preference type if unused.
- [x] D2. Update copy to the actual cadence (24h + 1h for reminders) and clarify that these are emails.
- [x] D3. Leave manager bell categories unchanged (in-app, separate system).
- [x] D4. Ensure the student/teacher counts and summary cards match the remaining toggles.

### Step E — Verification

- [x] E1. Integration: array mailer captures exactly the expected messages for a seeded fixture.
- [x] E2. Re-run the job → zero sends (dedup ledger).
- [x] E3. Wrong/absent secret → 401/404, no sends.
- [x] E4. Regression: invite and reset emails still render with the school name; smoke is green and
  sends no mail.
- [x] E5. Manual: `npm run jobs:notify:dry` prints candidates and writes nothing.

## Phase Completion Rules

- Never send real email from automated tests; use the array/log mailer.
- The job must be idempotent and safe to run twice.
- Additive migration only.
- Each step's gates run inline.

## Acceptance Criteria

- A seeded lesson inside the reminder window produces one email per recipient, once.
- A new booking produces one teacher alert, once.
- The weekly summary sends on its schedule to users who opted in.
- Opt-outs (master or per-kind) and inactive users receive nothing.
- The cron route is unreachable without the secret.
- No fake notification toggle remains.
- Invite/reset email behavior is unchanged apart from the name.

## Exit Gate

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run smoke
# Expected: green; no mail sent

npm run jobs:notify:dry
# Expected: candidate report, zero writes
```

- Idempotency and auth tests green.
- Phase report written with the planner window decisions and scheduler caveat.

## Blockers That Would Justify BLOCKED Status

- No reliable scheduler target is acceptable to the user (record CLI-only mode and pause).
- A required data join for the weekly summary is missing from the schema (split a follow-up phase).
- SMTP cannot be configured in the target environment (log mailer only; record).

## Phase Loop Progress

- [x] 1. RESEARCH — research-agent: mailer, env, lessons schema, existing activity timestamps, scheduler options
- [x] 2. INNOVATE — innovate-agent: reminder windows, dedup key, scheduler shape decided; Decision Summary written
- [x] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [x] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [x] 5. EXECUTE — checklist done; per-section gates green
- [x] 6. EVL — gates + regression + dry-run evidence green; EVL HANDOFF SUMMARY written
- [x] 7. UPDATE PROCESS — phase report, umbrella state, commit

**Validate-contract required before execute.**

## Touchpoints

- `backend/src/db/schema.ts`, `backend/src/db/migrations/0015_*`
- `backend/src/jobs/notify.ts`
- `backend/src/lib/notification-emails.ts`
- `backend/src/routes/jobs.ts`, `backend/src/routes/index.ts`
- `backend/src/config/env.ts`
- `backend/scripts/notify.ts`, `backend/package.json`, root `package.json`
- `backend/vercel.json`
- `.env.example`, `README.md`
- `frontend/app/components/student/StudentSettings.tsx`
- `frontend/app/components/teacher/TeacherSettings.tsx`
- `frontend/app/lib/types.ts`, `frontend/app/lib/data.ts`
- `backend/tests/notify-planner.test.ts`, `backend/tests/jobs-route.test.ts`, `backend/tests/notification-emails.test.ts`

## Public Contracts

- New `GET /api/v1/jobs/notify` is secret-gated and side-effecting (documented).
- Existing invite/reset emails keep their content and flow.
- No email is sent unless the user is active and opted in.
- The job is idempotent.

## Verification Evidence

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run jobs:notify:dry
# Expected: candidate list; no delivery rows written
```

## Test Infrastructure Improvement Notes

- No runner, config, or shared fixture changes were needed. Planner/email tests are pure functions;
  runner tests use a local in-memory `NotificationStore`; route guard tests use `buildApp` +
  `app.inject` and stop before any query on the 404/401 paths.
- `backend/tests/zoned-time.test.ts` pins a US DST boundary (`America/New_York`) and Singapore's
  UTC+8 offset, so a future timezone helper regression fails without a database.
- The DB-backed probe is the CLI: `npx tsx scripts/notify.ts --dry-run` prints counts, kinds, user
  ids, and target keys and writes nothing, which is safer than adding a test that needs a live DB.

## EVL Handoff Summary

```
Planned:  ledger 0015 + pure planner + store + runner + CLI + secret route + templates
Verified: typecheck (both), lint (0 errors / 6 baseline <img> warnings), backend 284/284,
          frontend 232/232, frontend build, smoke 17/18 (known `lessons` fixture),
          API e2e 53 passed / 1 known `credit-concurrency` fixture, demo e2e 37/37,
          CLI dry-run planned 2 / selected 2 / sent 0 / failed 0
Unverified by design: real SMTP delivery (tests/CI refuse smtp); hourly cron on Vercel Hobby
Follow-ups: logo-in-email backlog; Vercel Pro or external scheduler for the hourly cadence
```

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/phase-05-email-notifications_PLAN_11-12-26.md`
- Last completed step: EVL (all gates green; report written)
- Validate-contract status: V1-V7 WRITTEN / PASS
- Next step: UPDATE PROCESS complete; program has no further phase

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## RESEARCH findings

**Date:** 11-12-26

- **Mailer.** `backend/src/lib/mailer.ts` exposes `Mailer { kind; send(message) }`, `createArrayMailer`
  (in-memory outbox + `failNext`), `createLogMailer` (masked recipient, no body), and
  `createSmtpMailer`. `createMailer` refuses `smtp` under `NODE_ENV=test`. `buildApp` decorates
  `app.mailer` from the injected mailer or `createMailer(env, app.log)`, so a job can use the same
  transport the invites use. `deliverInvite` / `deliverPasswordReset` never throw; a failed send
  becomes a boolean outcome and a warning that carries only the error code.
- **Env.** `backend/src/config/env.ts` is a Zod schema with optional mail keys, no defaults, and
  production refinements (smtp + host/from/encryption). Storage, meetings, and Google keys are
  already optional. There are no job/cron variables yet.
- **Lesson time model.** `lessons` stores `date` (`date`) and `time` / `endTime` (`HH:MM`) as naive
  school wall-clock values; `lib/time.ts` combines them with the **server** timezone
  (`slotStartDate` uses `new Date("YYYY-MM-DDTHH:MM:00")`). The server may run in UTC, so the job
  must not reuse `slotStartDate`; it needs an explicit IANA timezone. `lessons.createdAt` is a
  timestamptz and is the booking timestamp. Status is `scheduled|live|completed|cancelled`.
- **Users and preferences.** `users` has `name`, `email` (unique, not-null), `role`
  (`admin|manager|teacher|student`) and `status` (`active|paused|inactive|archived`).
  `user_preferences` is one jsonb row per user; `lib/preferences.ts` normalizes with per-field
  `.catch(default)`, strips unknown keys, and has a strict patch schema. A missing row means the
  defaults (`emailNotifications`, `lessonReminders`, `newBookingAlerts`, `weeklySummary` all true).
- **Settings / branding.** `settings.id = 1`; `readSchoolName(db)` returns the admin-saved name with
  `DEFAULT_SCHOOL_NAME` fallback. It is already the invite/reset email name source, so the job
  reuses it. Logo-in-email remains a backlog item.
- **Ledger-relevant tables.** `credit_entries.hours` is `numeric` (pg type parser maps it to a
  number); `absences.reportedAt` and `ratings.createdAt` are timestamptz. `ratings` also stores a
  1–5 `score`. Weekly counts can be derived without exposing notes.
- **No scheduler exists.** `backend/vercel.json` currently has only `framework`, and no script or
  route runs periodic work. `scripts/bootstrap-admin.ts` shows the CLI shape: `dotenv/config`,
  `loadEnv()`, a `postgres` client + `drizzle`, `createMailer`, and output that never prints
  secrets. There is no `jobs:*` script yet.
- **Settings surfaces.** Student Settings renders exactly three notification toggles (email,
  lesson reminders, weekly summary); teacher Settings renders four (email, reminders, new booking,
  weekly). `productUpdates` and `studentMessages` are in the types/demo defaults but are **not
  rendered** anywhere. `enabledNotifications` counts the rendered keys only.
- **Test conventions.** Backend tests are mostly pure-function or `buildApp` + `app.inject` route
  tests that stop before the DB (guards, schemas). DB-touching behavior is covered by smoke/e2e.
  For the ledger, the job runner should take an injected store so idempotency and failure handling
  can be unit-tested with an in-memory store, while the route auth tests use `buildApp` only.
- **Known gates.** Throwaway Postgres is at `127.0.0.1:5433/lumina_e2e`; smoke needs
  `NODE_ENV=development` because `backend/.env` pins `NODE_ENV=production`. The documented
  `lessons` smoke failure and `credit-concurrency` e2e failure are past-date fixtures, unrelated.

## INNOVATE — Decision Summary

**Date:** 11-12-26 · **Status:** decided

### D1 — Pure planner + injected store + thin runner

`backend/src/lib/notification-planner.ts` is a pure function over
`{ now, timeZone, users, lessons, absences, ratings, creditsByStudent, deliveries }`. It returns
candidates and never touches the DB or mailer. `backend/src/jobs/notification-store.ts` adapts
Drizzle to a `load(now)` / `record(delivery)` interface, and `backend/src/jobs/notify.ts` sends,
records, and reports. **Rejected:** querying and planning in one route function (untestable
windows and idempotency).

### D2 — Explicit `JOBS_TIMEZONE` for wall-clock lessons

Add `backend/src/lib/zoned-time.ts` with `zonedWallClockToInstant(date, time, timeZone)`,
`localDateString(instant, timeZone)`, `localWeekdayShort(instant, timeZone)`, and
`localDateRange(...)`. `JOBS_TIMEZONE` defaults to `Asia/Singapore` (the lesson data's zone), not the
server zone. This mirrors `GOOGLE_CALENDAR_TIMEZONE`'s rationale. **Rejected:** reusing
`slotStartDate`, which silently assumes the server runs in the school's timezone.

### D3 — Ledger unique on `(user, kind, target)`, insert after a successful send

`email_deliveries` gets `id`, `user_id`, `kind`, `target_key`, `sent_at`, and a unique index on
`(user_id, kind, target_key)`. A send is recorded only after `mailer.send` resolves, with
`onConflictDoNothing`. A failed send writes no row, so the next run retries. Two overlapping runs
could both send before either records; the supported deployment is one scheduler, and this is
documented in the report. **Rejected:** claiming rows before send (a crashed process would
suppress the mail forever).

### D4 — Windows and target keys

- 24h reminder: start in `[now+23h, now+25h]`, target `lesson.id`, kind `lesson_reminder_24h`.
- 1h reminder: start in `[now+30m, now+90m]`, kind `lesson_reminder_1h`, only if the same
  user/lesson has a `lesson_reminder_24h` row.
- New booking: `lesson.createdAt >= now−24h`, status `scheduled|live`, teacher only, kind
  `new_booking`, target `lesson.id`. A daily run catches the last 24h; the ledger dedups.
- Weekly summary: local weekday is Monday, target `weekly:<local Monday YYYY-MM-DD>`, kind
  `weekly_summary`, and no weekly row in the last 6 days. This is Monday-only and idempotent even
  if the route is hit hourly.

### D5 — Secret-guarded `GET /api/v1/jobs/notify`

`JOBS_SECRET` or `CRON_SECRET` (either enables the route; `CRON_SECRET` is the fallback name Vercel
Cron understands). Accept `Authorization: Bearer <secret>` or `x-jobs-secret: <secret>`, compare in
constant time, return `404` when neither variable is configured, and `401` for a missing/wrong
secret. On success run the job with `app.mailer` and return counts. GET because Vercel Cron uses
GET; the side effect is documented in the route and README.

### D6 — Hourly Vercel cron + documented Hobby limitation

`backend/vercel.json` gets `crons: [{ path: "/api/v1/jobs/notify", schedule: "0 * * * *" }]`.
Hourly is what the 24h/1h windows need. Vercel Hobby only permits daily crons, so the README states
that production reminders need Pro or an external scheduler (GitHub Actions, cron-job.org) calling
the same secret-guarded route; `npm run jobs:notify` works regardless.

### D7 — Remove the two orphan notification keys

`productUpdates` and `studentMessages` are not rendered and have no feature behind them. Remove
them from both preference schemas, the shared `SchoolPreferences`, the student/teacher settings
types, the demo defaults, and the role mappers. `normalizePreferences` already strips unknown
stored keys, so no migration is needed. Keep `autoJoinReminder`, `autoAcceptBookings`, and
`bufferMinutes` (Phase 03 backlog, inert but documented) out of this job.

### D8 — Weekly summary content

Student: lessons completed in the last 7 local days, upcoming in the next 7, credits left (sum of
the student's `credit_entries.hours`). Teacher: lessons completed last 7 days, absences last 7
days, and the average rating last 7 days. No lesson notes, ratings comments, or guardian details.

### D9 — Templates reuse the Phase 04 name and existing escaping

`backend/src/lib/notification-emails.ts` exports `renderReminderEmail`, `renderNewBookingEmail`,
and `renderWeeklySummaryEmail`. They reuse `sanitizeDisplayName` / `escapeHtml`, take `schoolName`,
and include a join link only when `lessons.meetingUrl` is an http(s) URL. No logo (backlog); no
classroom-code-only link.

## PLAN-SUPPLEMENT

- New `backend/src/db/schema.ts` table `emailDeliveries` + migration `0015_*.sql` (additive, no
  existing column changes).
- New `backend/src/lib/zoned-time.ts`, `notification-planner.ts`, `notification-emails.ts`.
- New `backend/src/jobs/notification-store.ts`, `jobs/notify.ts`, `routes/jobs.ts`,
  `scripts/notify.ts`.
- `routes/index.ts` mounts `/jobs`; `env.ts` adds optional `JOBS_SECRET`, `CRON_SECRET`,
  `JOBS_TIMEZONE`; `package.json` (root + backend) adds `jobs:notify`; `vercel.json` adds `crons`.
- `.env.example`, `backend/.env.example`, and `README.md` document the secrets, timezone, cron
  cadence, Hobby caveat, and dry-run command.
- Preference cleanup touches `backend/src/lib/preferences.ts`,
  `frontend/app/lib/school/preferences.ts`, `frontend/app/lib/school/types.ts`,
  `frontend/app/lib/types.ts`, `frontend/app/lib/data.ts`, both Settings screens, and the two
  preferences tests. `backend/tests/contract.test.ts` only compares key sets, so it stays green
  once both defaults match.
- New tests: `notify-planner.test.ts` (windows, DST/timezone, gating, dedup), 
  `notification-emails.test.ts` (rendering/escaping/join-link), `notify-runner.test.ts` (dry-run,
  idempotency, failed send retry), `jobs-route.test.ts` (404/401/route presence). Route auth tests
  use `buildApp` and stop before the DB; the runner tests use an in-memory store.
- No `SCHOOL_SCHEMA_VERSION` bump: the ledger is server-only and the removed preference keys are
  stripped by both normalizers. Demo mode never calls the job.

## Validate Contract

| ID | Check | Verdict | Evidence |
|---|---|---|---|
| V1 | Goal alignment: reminders, new-booking alerts, and a weekly summary actually reach opted-in users, the two orphan toggles are gone, and no real mail leaves tests | PASS | Planner windows + ledger; Settings copy matches email cadence; `createMailer` refuses smtp under `NODE_ENV=test` |
| V2 | Blast radius accuracy | PASS | Additive `email_deliveries` + migration 0015; new zoned-time/planner/emails/jobs/store/route/CLI; env + vercel + package + docs; frontend preference key removal and two Settings screens; four new backend tests |
| V3 | Test tier assignment | PASS | Automated: planner unit tests (windows, timezone/DST, gating, dedup), email unit tests, runner tests with a memory store (dry-run, idempotency, failure retry), route auth tests, preferences tests; smoke/e2e regression. Hybrid: dry-run CLI output plus DB-backed manual run. Known gap: no real SMTP send in CI (by design) |
| V4 | Integration and compatibility | PASS | `app.mailer`, `app.db`, `app.config` reused; invite/reset flows untouched; preferences normalizers strip removed keys; missing preference rows use defaults; no `SCHOOL_SCHEMA_VERSION` bump |
| V5 | Evidence realism | PASS | Report will record typecheck/lint/build, unit counts, smoke/e2e results, `jobs:notify --dry-run` output, and the Vercel Hobby caveat |
| V6 | Security and secrets | PASS | Route disabled (404) unless a secret is set; 401 otherwise; constant-time compare; secrets never logged; recipients masked in failures; no link/token/PII in logs; no anonymous side effects |
| V7 | Migration and data safety | PASS | Migration 0015 only creates a table/index; no destructive change; no `db:reset`; ledger insert is `onConflictDoNothing`; failed sends write nothing |
