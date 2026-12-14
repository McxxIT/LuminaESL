---
name: plan:settings-branding-umbrella
description: "School settings integrity and branding — umbrella/orchestration plan for the 5-phase program that makes every Settings control functional and adds admin-editable name + logo"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: umbrella
---

# Settings Integrity and Branding — Umbrella Plan

**Date:** 11-12-26
**Complexity:** COMPLEX
**Status:** ✅ COMPLETE (11-12-26)

- Program type: PHASE PROGRAM (5 phases, sequential with gated joins)
- Feature folder: `process/features/school-settings/`
- Program task folder: `process/features/school-settings/completed/settings-branding_11-12-26/`
- Context entrypoint: `process/context/all-context.md`
- Test routing: `process/context/tests/all-tests.md`

---

## Program Goal Charter

```
Settings Integrity and Branding — Program Goal Charter

North star:
- Make every Settings control genuinely functional and let an admin brand the
  school, so no screen promises behavior the app does not deliver.

Definition of done (an unattended agent must be able to do all of these):
1. Student and teacher preferences persist in API mode (survive reload, logout,
   and a different device) and keep working locally in demo mode.
2. Appearance offers Light, Dark, and System, and dark mode actually renders
   across the shell, panels, forms, tables, and modals with no load flash.
3. Compact schedule and local-timezone display visibly change lesson and
   schedule rendering, driven by saved preferences.
4. An admin can set the school name and upload, preview, and remove a logo; the
   brand appears in the sidebar, auth screens, page title, and invite/reset
   emails; demo mode supports the same name and logo.
5. Lesson reminders, new-booking alerts, and the weekly summary send real email,
   gated by stored preferences, deduplicated, and delivered by a CLI job plus a
   secret-guarded cron route.
6. No Settings control is a no-op. Controls whose backing feature is not built
   (language/i18n, product updates, student messages, auto-accept, buffer) are
   removed from the UI and recorded as backlog items.

What "verified" means (program level):
- Phase exit gates green: typecheck, lint, workspace unit tests, build, plus the
  phase-specific e2e/probe evidence recorded in the phase report.
- Regression evidence recorded for previously verified overlapping surfaces.
- The change-type validator (plan inventory, context discovery, harness) run
  and its output recorded.
- A validate-contract is written into the phase plan before EXECUTE; a phase
  without one cannot be marked VERIFIED.

Scope tiers → phase mapping:
- Tier 1 Preferences foundation → Phase 01
- Tier 2 Appearance and display → Phases 02, 03
- Tier 3 Branding and notifications → Phases 04, 05
- This program retires Tiers 1-3.

Explicitly out of scope (deferred tier):
- Full i18n / translation catalog. The Language control is hidden and logged as a
  separate program.
- Logo rendering inside email HTML (needs an absolute public asset host).
- Brand accent color theming, custom fonts, and per-role branding.
- Manager notification-state migration to the new preferences table.
- Implementing teacher buffer minutes and auto-accept bookings as scheduling rules
  (controls hidden; separate plan required).
- Deploying or booting the container stack; this program stays local.

Hard safety constraints (non-negotiable, per phase):
- Additive migrations only. Never drop/rename a column or table, never run
  `db:reset`, and never mutate a production or shared database.
- Never send real email from tests, CI, smoke, or e2e. Use `log`/`array` mailers.
- The jobs route stays disabled unless a secret is configured; it must never be
  callable anonymously.
- Demo mode stays fully local; no demo data or demo-only writes may leak into API
  mode.
- Commit each phase's execution changes before starting the next phase. Keep
  process/plan/context commits separate from execution commits.
```

---

## Stable Program Goal (copy-paste this to start autonomous execution)

```
SESSION GOAL: school-settings — Settings Integrity and Branding
Ref: process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md

TARGET: Complete ALL phases until:
- Admin can edit school name + logo and see it everywhere (app, auth screens, title, emails)
- Light/Dark/System works with persisted preference and no load flash
- Compact schedule + local timezone visibly change lesson rendering
- Student/teacher settings persist server-side (API mode) and locally (demo)
- Reminder, new-booking, and weekly-summary emails send via CLI job + cron route, deduped
- No Settings control is a no-op
- Test tiers: automated (iterate-until-green) / hybrid (fix-if-in-blast-radius) / agent-probe (record-judgment)

AUTONOMY: Before ANY subagent spawn, read:
1. Umbrella ## Current Execution State → loop step + validate-contract status
2. Phase plan ## Phase Loop Progress → first unchecked box = next subagent to spawn

PER-PHASE LOOP (7-step inner loop `R → I → P → PVL → E → EVL → UP`, never skip, never reorder; SKIPS SPEC):
  1. RESEARCH → 2. INNOVATE → 3. PLAN-SUPPLEMENT → 4. PVL → 5. EXECUTE → 6. EVL → 7. UPDATE-PROCESS
- PLAN-SUPPLEMENT: plan-agent writes research/innovate gaps into the phase plan (or marks "n/a — clean")
- PVL NEVER skipped; a placeholder or partial contract is blocked
- Every subagent FIRST ACTION: vc-context-discovery + vc-plan-discovery
- Every phase-END: vc-agent-strategy-compare for the next step

Report via phase reports. No approval between phases unless a hard stop is hit.

HARD STOPS (pause, wait for user):
- A destructive or outward-facing action (live migration, deploy, real email blast)
- Net gate = BLOCKED with no backlog resolution path
- Plan marks "pause required"

SAFETY (never override):
- Additive migrations only; never db:reset; dev DB only
- Tests/CI/smoke/e2e never send real email (log/array mailers)
- Jobs route disabled without a secret
- Demo mode stays local; no demo leakage into API mode
- Commit each phase before advancing; process and execution commits separate

TEST GATES (every phase exit):
  npm run typecheck
  npm run lint
  npm run test
  npm run build
  npm run smoke            (hybrid: needs Postgres; record outcome)
  npm run e2e              (UI phases 02-04; record outcome)

VALIDATE CONTRACT:
- Per-phase contracts written by vc-validate-agent into each phase plan before EXECUTE.

START: Program complete (11-12-26). No further phase; see the Phase 05 report and UPDATE PROCESS notes.
```

---

## Phase Ordering

| Phase | Plan file | Scope summary | Depends on |
|---|---|---|---|
| 0 (pre-program) | this file | Confirm folder structure, baseline gates, create phase plans | — |
| 1 — Preferences foundation | `process/features/school-settings/completed/settings-branding_11-12-26/phase-01-preferences-foundation_PLAN_11-12-26.md` | Additive `user_preferences` table, GET/PATCH, bootstrap wiring, dual-mode store, localStorage migration | Phase 0 |
| 2 — Dark mode | `process/features/school-settings/completed/settings-branding_11-12-26/phase-02-dark-mode_PLAN_11-12-26.md` | Light/Dark/System with cookie + `data-theme`, dark token layer, real previews | Phase 1 |
| 3 — Display preferences | `process/features/school-settings/completed/settings-branding_11-12-26/phase-03-display-preferences_PLAN_11-12-26.md` | Compact schedule, local timezone, remove no-op controls, hide language | Phase 1 + 2 |
| 4 — School branding | `process/features/school-settings/completed/settings-branding_11-12-26/phase-04-school-branding_PLAN_11-12-26.md` | Admin name + logo upload, dynamic brand in app/auth/title/emails, demo mode | Phase 1 |
| 5 — Email notifications | `process/features/school-settings/completed/settings-branding_11-12-26/phase-05-email-notifications_PLAN_11-12-26.md` | Delivery ledger, CLI job, cron route, reminder/booking/weekly emails, remove fake toggles | Phases 1 + 4 |

### Join Conditions

- Phase 1 MUST NOT start until Phase 0 exit gate passes (plans created, baseline recorded).
- Phase 2 MUST NOT start until Phase 1 exit gate passes (preferences API + store green).
- Phase 3 MUST NOT start until Phase 2 exit gate passes (theme layer stable).
- Phase 4 MUST NOT start until Phase 1 exit gate passes; it may run after Phase 3.
- Phase 5 MUST NOT start until Phases 1 and 4 exit gates pass (needs prefs + email sender name/logo decision).

---

## Per-Phase Entry / Exit Gates

| Phase | Entry | Exit gate |
|---|---|---|
| 0 | Program start | All 5 phase plans exist; baseline typecheck/lint/test recorded |
| 1 | Phase 0 complete | Preferences table + API + bootstrap + store green; settings survive reload; migration path tested |
| 2 | Phase 1 exit met | Theme persists; dark mode applied to shell/panels/forms/tables/modals; no flash; screenshots recorded |
| 3 | Phase 1+2 exits met | Compact + timezone visibly change rendering; dead controls removed; no remaining no-op settings |
| 4 | Phase 1 exit met | Admin can set name + logo; brand renders in app/auth/title/emails; demo mode works |
| 5 | Phases 1+4 exits met | Emails send via CLI + cron route with dedup/gating; fake toggles removed; no real email in tests |

---

## Per-Phase Loop

Each phase executes the canonical 7-step inner loop `R → I → P → PVL → E → EVL → UP`. The inner
loop SKIPS SPEC — SPEC runs once in the outer program loop.

1. **RESEARCH** — load context, read prior phase reports, check plan drift, document findings
2. **INNOVATE** — decide approach; write a Decision Summary (chosen + rejected alternatives)
3. **PLAN-SUPPLEMENT** — fold research/innovate gaps into the phase checklist (or "n/a — clean")
4. **PVL** — full V1-V7 validate-contract written into the phase plan
5. **EXECUTE** — implement only the phase scope; per-section test gates after each checklist block
6. **EVL** — run phase gates to green, regression checks, write EVL handoff summary
7. **UPDATE-PROCESS** — durable phase report, umbrella state rewrite, commit, move-on

**PVL is NEVER skipped.**

---

## Autonomous Execution Rules (During /goal)

- Self-decide at V5 gates; no user approval between phases.
- CONDITIONAL net gate: proceed, fixes in flight, gaps on record.
- BLOCKED net gate: document in backlog, continue with remaining phases — backlog is a valid path.
- Hard stops: irreversible/outward-facing action without contract instruction; explicit "pause
  required"; live migration, deploy, or real email blast.
- The phase report is the communication channel, not an inline question.

---

## Global Constraints

- No Settings control may remain a no-op at program end; remove or implement each one.
- Never widen the preference schema without a zod update and a contract test change.
- Demo mode must keep working with zero API calls for settings.
- Keep `frontend/app/lib/school/types.ts` and backend bootstrap contract in sync;
  bump `SCHOOL_SCHEMA_VERSION` when the bootstrap shape changes.
- Keep invite/reset email wording intact except for the school name source.
- After any context-doc edit run `vc-audit-context`; after plan edits run `vc-audit-plans`.
- Commit each phase before starting the next; keep process/context commits separate.

---

## Durable Report Destinations

| Phase | Report path (inside task folder) |
|---|---|
| 0 (pre-program) | `process/features/school-settings/completed/settings-branding_11-12-26/phase-00-program-kickoff_REPORT_11-12-26.md` |
| 1 — Preferences foundation | `process/features/school-settings/completed/settings-branding_11-12-26/phase-01-preferences-foundation_REPORT_11-12-26.md` |
| 2 — Dark mode | `process/features/school-settings/completed/settings-branding_11-12-26/phase-02-dark-mode_REPORT_11-12-26.md` |
| 3 — Display preferences | `process/features/school-settings/completed/settings-branding_11-12-26/phase-03-display-preferences_REPORT_11-12-26.md` |
| 4 — School branding | `process/features/school-settings/completed/settings-branding_11-12-26/phase-04-school-branding_REPORT_11-12-26.md` |
| 5 — Email notifications | `process/features/school-settings/completed/settings-branding_11-12-26/phase-05-email-notifications_REPORT_11-12-26.md` |

---

## Program Status Table

| Phase | Status |
|---|---|
| 0 — Pre-program (plan creation) | ✅ COMPLETE |
| 01 — Preferences foundation | ✅ COMPLETE (`d3663e6`) |
| 02 — Dark mode | ✅ COMPLETE |
| 03 — Display preferences | ✅ COMPLETE |
| 04 — School branding | ✅ COMPLETE |
| 05 — Email notifications | ✅ COMPLETE (`d55915e`) |

Status values: ⏳ PLANNED | 🔨 CODE DONE | 🧪 TESTING | ✅ VERIFIED | 🚧 BLOCKED | ✅ COMPLETE

---

## Touchpoints

- `backend/src/db/schema.ts`, `backend/src/db/migrations/` (0013-0015 additive)
- `backend/src/lib/preferences.ts` (new), `backend/src/routes/preferences.ts` (new)
- `backend/src/routes/school.ts` (bootstrap), `backend/src/routes/settings.ts` (name + logo)
- `backend/src/lib/storage.ts` / storage bucket wiring for `branding`
- `backend/src/lib/invites.ts`, `backend/src/lib/password-reset.ts` (school name source)
- `backend/src/lib/mailer.ts`, `backend/src/jobs/notify.ts` (new), `backend/src/routes/jobs.ts` (new)
- `backend/vercel.json` (crons), `.env.example` (job secret + mail docs)
- `frontend/app/lib/types.ts`, `frontend/app/lib/school/types.ts`, `frontend/app/lib/school/store.ts`
- `frontend/app/lib/school/services/preferences.ts` (new), `frontend/app/lib/hooks/usePreferences.ts` (new)
- `frontend/app/lib/school/api/bootstrap.ts`, `frontend/app/lib/school/api/school.ts`
- `frontend/app/components/{student,teacher}/...Settings.tsx`, `frontend/app/components/admin/AdminSettings.tsx`
- `frontend/app/components/shared/Brand.tsx` (new), `LuminaApp.tsx`, `LoginScreen.tsx`, `SetPasswordScreen.tsx`
- `frontend/app/layout.tsx`, `frontend/app/globals.css`
- `frontend/app/components/{student,teacher}/...` lesson/schedule list components (compact + timezone)
- `frontend/tests/`, `backend/tests/`, `frontend/e2e/` additions
- `process/context/all-context.md` (feature list + settings/branding notes)

---

## Public Contracts

- `GET /api/v1/school/bootstrap` gains a `preferences` key; existing keys unchanged.
- `GET|PATCH /api/v1/preferences` is self-only; no cross-user reads.
- `PATCH /api/v1/settings` keeps its current fields and adds logo metadata only through dedicated routes.
- `GET /api/v1/branding/logo` is public (login page needs it) and read-only.
- Invite and reset email content is unchanged except the school name source.
- Demo mode behavior and `lumina-school:v1` remain backward compatible.

---

## Blast Radius

Files directly modified or created across the program:

- 3 additive migrations under `backend/src/db/migrations/` + meta snapshot/journal
- New backend modules: `lib/preferences.ts`, `routes/preferences.ts`, `jobs/notify.ts`, `routes/jobs.ts`
- Modified backend modules: `db/schema.ts`, `routes/school.ts`, `routes/settings.ts`, `routes/index.ts`,
  `lib/invites.ts`, `lib/password-reset.ts`, `lib/mailer.ts`, `vercel.json`, `.env.example`
- New frontend modules: `lib/school/services/preferences.ts`, `lib/hooks/usePreferences.ts`,
  `components/shared/Brand.tsx`
- Modified frontend modules: types + store + bootstrap + api layers, four Settings screens,
  `LuminaApp.tsx`, `LoginScreen.tsx`, `SetPasswordScreen.tsx`, `layout.tsx`, `globals.css`,
  lesson/schedule list components
- Tests: backend vitest files, frontend vitest files, Playwright API + demo specs
- Docs: `process/context/all-context.md`, auth/database/uxui/tests group docs as needed

---

## Verification Evidence

```bash
npm run typecheck
npm run lint
npm run test
npm run build
# Expected: all exit 0

npm run smoke
# Expected: 18 domains green (hybrid; Postgres available)

npm run e2e
# Expected: API + demo suites green (UI phases 02-04)

node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs
# Expected: exit 0
```

---

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md`
- Last completed phase: Phase 05 — Email notifications (report written; code/docs commits recorded)
- Validate-contract status: Phases 01-05 V1-V7 WRITTEN / PASS
- Current phase: none — program complete
- Next action: archive this program folder after the docs commit; no further phase
- Execute-agent start instruction: not applicable.

---

## Current Execution State

Last updated: 14-12-26
Completed phases: Phase 0 (Planning), Phase 01 (Preferences foundation), Phase 02 (Dark mode), Phase 03 (Display preferences), Phase 04 (School branding), Phase 05 (Email notifications)
Current phase: none — program complete
Current loop step: UPDATE-PROCESS (complete)
Validate-contract status: Phase 01 WRITTEN/PASS; Phase 02 WRITTEN/PASS; Phase 03 WRITTEN/PASS; Phase 04 WRITTEN/PASS; Phase 05 WRITTEN/PASS
Program Net Gate: PHASE-05 GREEN (backend 284/284, frontend 232/232, demo e2e 37/37, API 53/54 documented fixture, smoke 17/18 documented fixture, CLI dry-run 2 planned / 0 sent)
Latest validator run: 14-12-26 — plan inventory, phase completeness/reports, umbrella state, context routing, and harness audits after Phase 05 docs

Loop step values: RESEARCH | INNOVATE | PLAN-SUPPLEMENT | PVL | EXECUTE | EVL | UPDATE-PROCESS
Orchestrator rule: read "Current loop step" and "validate-contract status" before spawning any subagent.
Never spawn execute-agent when loop step is RESEARCH, INNOVATE, PLAN-SUPPLEMENT, or PVL.


---

## Validate Contract

Phase 05 contract V1-V7: WRITTEN / PASS. The full table lives in
`phase-05-email-notifications_PLAN_11-12-26.md` §Validate Contract; all five phases (01-05) carry
written V1-V7 contracts and passed their gates before their reports were recorded.
