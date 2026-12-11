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
**Status**: ⏳ PLANNED
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/active/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/active/settings-branding_11-12-26/phase-05-email-notifications_REPORT_11-12-26.md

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

- [ ] A1. Add `emailDeliveries`: `id` uuid PK, `userId` FK users, `kind` text, `targetKey` text,
  `sentAt` timestamptz default now; unique index `(userId, kind, targetKey)`.
- [ ] A2. Generate migration 0015 (additive).
- [ ] A3. Write pure planner functions that take `{ now, lessons, preferences, deliveries }` and
  return candidate sends:
  - 24h reminder: lesson start in `[now+23h, now+25h]`, student + teacher, kind `lesson_reminder_24h`.
  - 1h reminder: start in `[now+30m, now+90m]`, kind `lesson_reminder_1h`, only if the 24h one was sent.
  - New booking: lesson `createdAt` since last successful run (or a fixed window), teacher only,
    kind `new_booking`.
  - Weekly summary: Monday in `JOBS_TIMEZONE`, one per user, last summary > 6 days ago, kind `weekly_summary`.
- [ ] A4. Enforce gating: `emailNotifications` master, per-kind preference, user `active`, email present.
- [ ] A5. Unit-test windows, dedup, gating, timezone boundaries, and no-candidate cases with a fake clock.

### Step B — Job runner and route

- [ ] B1. Implement `backend/src/jobs/notify.ts`: load candidates in batches, send via the injected
  mailer, insert delivery rows in the same transaction/step, continue past a single send failure,
  return `{ sent, skipped, failed }`.
- [ ] B2. CLI `backend/scripts/notify.ts` with `--dry-run`, `--limit`, `--kind`; `npm run jobs:notify`.
- [ ] B3. `GET /api/v1/jobs/notify` guarded by `JOBS_SECRET` or `CRON_SECRET`
  (`Authorization: Bearer` or `x-jobs-secret`); 404/disabled when neither is configured; never
  anonymous.
- [ ] B4. Add the `crons` entry to `backend/vercel.json` and document that Vercel Hobby allows only a
  daily cron — production reminders need Pro or an external scheduler; the CLI works regardless.
- [ ] B5. Add env schema entries: `JOBS_SECRET`, `CRON_SECRET` (fallback), `JOBS_TIMEZONE`
  (default `Asia/Singapore`), all optional.
- [ ] B6. Tests: route auth (missing/wrong/valid secret), disabled without secret, dry-run writes
  nothing, idempotent re-run sends nothing the second time, a failing send does not duplicate later.

### Step C — Email templates

- [ ] C1. Create text + HTML templates for reminder, new-booking, and weekly summary; escape all
  user/content values; use the Phase 04 school name.
- [ ] C2. Reminder includes date/time, teacher/student names, and the join link when present
  (`lessons.meetingUrl`) — never the raw classroom code alone.
- [ ] C3. Weekly summary includes counts (lessons completed, upcoming, credits left for students;
  lessons/absences/rating for teachers) with no sensitive notes.
- [ ] C4. Tests: rendering, escaping, fallback name, and no logo dependency.

### Step D — Settings cleanup

- [ ] D1. Remove `productUpdates` (no such email) and `studentMessages` (no messaging feature) from
  both Settings screens and the preference type if unused.
- [ ] D2. Update copy to the actual cadence (24h + 1h for reminders) and clarify that these are emails.
- [ ] D3. Leave manager bell categories unchanged (in-app, separate system).
- [ ] D4. Ensure the student/teacher counts and summary cards match the remaining toggles.

### Step E — Verification

- [ ] E1. Integration: array mailer captures exactly the expected messages for a seeded fixture.
- [ ] E2. Re-run the job → zero sends (dedup ledger).
- [ ] E3. Wrong/absent secret → 401/404, no sends.
- [ ] E4. Regression: invite and reset emails still render with the school name; smoke is green and
  sends no mail.
- [ ] E5. Manual: `npm run jobs:notify -- --dry-run` prints candidates and writes nothing.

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

npm run jobs:notify -- --dry-run
# Expected: candidate report, zero writes
```

- Idempotency and auth tests green.
- Phase report written with the planner window decisions and scheduler caveat.

## Blockers That Would Justify BLOCKED Status

- No reliable scheduler target is acceptable to the user (record CLI-only mode and pause).
- A required data join for the weekly summary is missing from the schema (split a follow-up phase).
- SMTP cannot be configured in the target environment (log mailer only; record).

## Phase Loop Progress

- [ ] 1. RESEARCH — research-agent: mailer, env, lessons schema, existing activity timestamps, scheduler options
- [ ] 2. INNOVATE — innovate-agent: reminder windows, dedup key, scheduler shape decided; Decision Summary written
- [ ] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [ ] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [ ] 5. EXECUTE — checklist done; per-section gates green
- [ ] 6. EVL — gates + regression + dry-run evidence green; EVL HANDOFF SUMMARY written
- [ ] 7. UPDATE PROCESS — phase report, umbrella state, commit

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

npm run jobs:notify -- --dry-run
# Expected: candidate list; no delivery rows written
```

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/active/settings-branding_11-12-26/phase-05-email-notifications_PLAN_11-12-26.md`
- Last completed step: not started
- Validate-contract status: pending
- Next step: spawn vc-research-agent for RESEARCH (Step 1)

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## Validate Contract

(placeholder — vc-validate-agent writes this section before EXECUTE)
