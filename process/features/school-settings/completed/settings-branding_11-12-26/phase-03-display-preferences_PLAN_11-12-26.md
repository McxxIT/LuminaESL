---
name: plan:settings-branding-phase-03-display-preferences
description: "Settings Integrity and Branding — Phase 03: working compact schedule and local timezone display; remove no-op controls"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: phase-03
---

# Phase 03 — Display Preferences

**Date**: 11-12-26
**Complexity**: MEDIUM
**Status**: ✅ COMPLETE
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/completed/settings-branding_11-12-26/phase-03-display-preferences_REPORT_11-12-26.md

---

## Overview

`compactSchedule` and `showLocalTimezone` are stored but never read, so the toggles do nothing.
This phase makes both visibly change lesson and schedule rendering for students and teachers, and
removes the remaining no-op controls (single-option lesson length, language select, auto-accept,
buffer) so every control left on the Settings screen has a real effect.

## Entry Gate

- Phase 02 complete: preferences + theme layers are stable.
- Research identifies the exact lesson/schedule components that render times and lists.

## Blast Radius

- Preference consumers: `frontend/app/components/student/StudentLessons.tsx`,
  `student/StudentOverview.tsx`, `teacher/TeacherBookingSlots.tsx`, `teacher/TeacherNextClass.tsx`,
  teacher schedule/list views, manager week view components (research confirms the exact set)
- `frontend/app/lib/scheduling.ts` or a new `frontend/app/lib/format-lesson.ts` — timezone-aware formatter
- `frontend/app/globals.css` — compact density rules
- `frontend/app/components/student/StudentSettings.tsx`, `teacher/TeacherSettings.tsx` — wiring + removals
- `frontend/app/lib/types.ts`, `frontend/app/lib/data.ts` — remove/deprecate unused fields if safe
- `process/features/school-settings/backlog/` — backlog notes for buffer/auto-accept/language
- `frontend/tests/` + e2e specs for both preferences

## Implementation Checklist

### Step A — Compact schedule

- [x] A1. Locate every lesson/schedule list that should respond (student lessons, student overview
  next-lesson, teacher booking slots, teacher schedule list, manager week view).
- [x] A2. Thread the `compactSchedule` preference into those components (prop or hook; prefer the
  existing pattern used for other personal prefs).
- [x] A3. Add a `compact` class with reduced row padding, font size, and gap; define the density
  values as CSS variables so Phase 02's dark layer is unaffected.
- [x] A4. Ensure compact mode still shows the same information (no hidden required fields) and stays
  usable at 390px width.
- [x] A5. Unit-test the class/prop decision where practical; otherwise cover via e2e.

### Step B — Local timezone display

- [x] B1. Add a formatter that appends the viewer's timezone label (e.g. `14:30 SGT`) when the
  preference is on, using `Intl.DateTimeFormat` with the account timezone; keep it pure.
- [x] B2. Wire it into lesson list rows, lesson detail, next-class card, and booking slots — the same
  surfaces from Step A.
- [x] B3. Confirm times are not double-labelled and that `showLocalTimezone: false` restores the
  current output exactly.
- [x] B4. Unit-test the formatter (labels, DST boundaries, invalid timezone fallback).

### Step C — Remove no-op controls

- [x] C1. Remove the single-option "Lesson length" select from both Settings screens and the summary card.
- [x] C2. Hide the "Interface language" select (i18n deferred); write
  `process/features/school-settings/backlog/i18n-language-select_NOTE_11-12-26.md` describing the
  full-program scope.
- [x] C3. Remove "Auto-accept bookings" (bookings are already instant once a slot is open) and write a
  backlog note if a future auto-accept concept is desired.
- [x] C4. Hide "Buffer between lessons" and write
  `process/features/school-settings/backlog/teacher-buffer-minutes_NOTE_11-12-26.md` describing the
  enforcement work (slot adjacency rules, backend validation).
- [x] C5. Re-count the notification summary and settings summary so removed controls are not shown.

### Step D — Verification

- [x] D1. E2E: toggle compact → assert the compact class/row count on a lesson list; reload → persists.
- [x] D2. E2E: toggle timezone → assert the suffix appears/disappears; reload → persists.
- [x] D3. Regression: dark mode still correct in compact mode; forms and tables unaffected.
- [x] D4. Audit the Settings screens and list every remaining control with its consumer file; the
  report proves no control is a no-op.

## Phase Completion Rules

- Each step's gates run immediately after the step.
- Any preference left in the schema but hidden from the UI must have a backlog note explaining why.
- Code gates green.

## Acceptance Criteria

- Compact schedule changes lesson/schedule density and persists.
- Local timezone label appears/disappears with the preference and persists.
- No Settings control remains that does not affect behavior (theme, compact, timezone, notifications,
  password, export, privacy, demo reset only).
- Hidden features have backlog notes.

## Exit Gate

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run e2e
# Expected: display-preference specs green
```

- Control-to-consumer audit table recorded in the phase report.
- Phase report written.

## Blockers That Would Justify BLOCKED Status

- A schedule surface cannot read preferences without a large refactor (record and split a follow-up).
- Timezone labels conflict with an existing formatting contract used by tests (record the decision).

## Phase Loop Progress

- [x] 1. RESEARCH — located every time/list renderer; preferences reach components via `state.settings` + `state.profile.timezone` from the workspace hooks
- [x] 2. INNOVATE — Decision Summary below
- [x] 3. PLAN-SUPPLEMENT — supplement below
- [x] 4. PVL — validate contract below
- [x] 5. EXECUTE — checklist done; per-section gates green
- [x] 6. EVL — gates + regression + control audit green; EVL HANDOFF SUMMARY written
- [x] 7. UPDATE PROCESS — phase report, umbrella state, commit

**Validate-contract required before execute.**

### RESEARCH findings

- Time text is rendered inline (`{lesson.time}–{lesson.endTime}`) in student lessons/overview and
  teacher lessons/overview/next-class/upcoming-today; `TeacherWeekGrid` renders structural slot
  rows (left alone).
- Both workspaces already expose `state.settings` (derived from preferences) and
  `state.profile.timezone`; `TeacherBookingSlots` already receives `timezone`.
- `timezoneLabel()` in `lib/teacherWeek.ts` already turns `"Asia/Singapore (UTC+8)"` into `UTC+8`.
- No e2e or unit test asserts on the visible time-range string, so appending a zone label is safe.

### INNOVATE — Decision Summary

- **Chosen:** explicit props (`compact`, `timezone`, `showTimezone`) threaded from the two
  dashboards into the affected page components; a new pure `lib/lesson-time.ts` with
  `formatLessonTime()` + the moved `timezoneLabel()`; compact density as an `is-compact` root
  class with CSS overrides.
- **Rejected:** React context for display prefs (no existing pattern, wider blast radius);
  reading preferences inside every leaf component (duplicate subscriptions, presentation
  components would become stateful); hiding rows/tags in compact mode (violates "same
  information"); per-row inline styles (unmaintainable).
- Manager week view is excluded: manager/admin have no preference row or Appearance card, so
  there is no compact/timezone preference to apply there.

### PLAN-SUPPLEMENT

Gaps folded in from RESEARCH/INNOVATE and the umbrella Definition of Done item 6:

- C6. Remove the **Product updates** toggle (student) and **Student messages** toggle (teacher);
  write `backlog/product-updates-and-student-messages_NOTE_11-12-26.md`.
- C7. Remove the orphan **Classroom join reminder** toggle (student `autoJoinReminder` is read
  nowhere); write `backlog/classroom-join-reminder_NOTE_11-12-26.md`.
- C8. Keep the preference keys in the schema/normalizer (no destructive change) and record each
  hidden key in the backlog notes.
- D5. Record a control-to-consumer audit table in the report covering every remaining Settings
  control, including notification toggles that land in Phase 05.


## Touchpoints

- `frontend/app/components/student/StudentLessons.tsx`
- `frontend/app/components/student/StudentOverview.tsx`
- `frontend/app/components/teacher/TeacherBookingSlots.tsx`
- `frontend/app/components/teacher/TeacherNextClass.tsx`
- teacher schedule/list components (research confirms)
- manager week-view components (research confirms)
- `frontend/app/lib/scheduling.ts` (or new formatter module)
- `frontend/app/globals.css`
- `frontend/app/components/student/StudentSettings.tsx`
- `frontend/app/components/teacher/TeacherSettings.tsx`
- `frontend/app/lib/types.ts`, `frontend/app/lib/data.ts`
- `process/features/school-settings/backlog/*_NOTE_11-12-26.md`
- `frontend/tests/`, `frontend/e2e/`

## Public Contracts

- Lesson time text keeps its current format when `showLocalTimezone` is false.
- Compact mode does not hide required lesson data.
- No backend API change.

## Verification Evidence

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run e2e
# Expected: display specs green
```

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/phase-03-display-preferences_PLAN_11-12-26.md`
- Last completed step: UPDATE-PROCESS (report written, umbrella advanced)
- Validate-contract status: V1-V7 WRITTEN / PASS
- Next step: Phase 04 — School branding (admin-editable name + logo).
- Report: `phase-03-display-preferences_REPORT_11-12-26.md`
- Code commit: `feat(settings): honor compact schedule and timezone display`

## EVL HANDOFF SUMMARY

- Scope shipped: shared `formatLessonTime`/`timezoneLabel`; compact `is-compact` classes; timezone
  suffix wired through student and teacher lesson/schedule views; no-op Settings controls removed;
  5 backlog notes.
- Gates: frontend typecheck/lint/test/build green (223 tests), backend typecheck/lint green
  (244/244 on rerun), demo e2e 36/36, API e2e 52/53 with the documented `credit-concurrency`
  fixture failure.
- Evidence: 3 compact screenshots (student light/dark, teacher) plus the control-to-consumer audit
  table in the report.
- Open risk: `showLocalTimezone` defaults on, so the suffix appears for everyone until changed.
- Next valid state: Phase 04 — School branding.

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## Validate Contract

| ID | Check | Verdict | Evidence |
|---|---|---|---|
| V1 | Goal alignment: `compactSchedule` and `showLocalTimezone` visibly change lesson/schedule output; no no-op control remains | PASS | `formatLessonTime` + `is-compact` CSS consume both prefs in student and teacher views; removed controls are gone from both Settings screens and summary cards |
| V2 | Blast radius accuracy | PASS | Touchpoints = 2 dashboards, 2 students views, 4 teacher views, `TeacherBookingSlots`, `globals.css`, `lib/lesson-time.ts`, both Settings screens, backlog notes, unit + e2e specs |
| V3 | Test tier assignment | PASS | Automated: `lesson-time.test.ts` (formatter edges). Hybrid: demo e2e toggles compact + timezone, reloads, asserts suffix + class. Agent-probe: 390px compact layout check; API mode reuses the same components, so no second server probe needed |
| V4 | Exit-gate command accuracy | PASS | `npm run typecheck && npm run lint && npm run test && npm run build` per workspace + demo e2e all exist and will run |
| V5 | Evidence plan realism | PASS | Report records unit count, e2e pass counts, control-to-consumer audit table, and compact screenshots |
| V6 | Risk gates | PASS | Preference keys kept in schema/normalizer (UI-only removal, no migration); no backend/API change; no `db:reset`; demo makes zero API calls; no real email |
| V7 | Contract/type consistency | PASS | `timezoneLabel` has one implementation (`lib/lesson-time.ts`) re-exported by `teacherWeek`; `formatLessonTime` off-state output is byte-identical to the current `start–end` strings; `showLocalTimezone` defaults to `true` so the suffix appears without a settings write |

Conditions: none outstanding. Backlog notes must exist for every hidden preference key.

