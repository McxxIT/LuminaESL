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
**Status**: ⏳ PLANNED
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/active/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/active/settings-branding_11-12-26/phase-03-display-preferences_REPORT_11-12-26.md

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

- [ ] A1. Locate every lesson/schedule list that should respond (student lessons, student overview
  next-lesson, teacher booking slots, teacher schedule list, manager week view).
- [ ] A2. Thread the `compactSchedule` preference into those components (prop or hook; prefer the
  existing pattern used for other personal prefs).
- [ ] A3. Add a `compact` class with reduced row padding, font size, and gap; define the density
  values as CSS variables so Phase 02's dark layer is unaffected.
- [ ] A4. Ensure compact mode still shows the same information (no hidden required fields) and stays
  usable at 390px width.
- [ ] A5. Unit-test the class/prop decision where practical; otherwise cover via e2e.

### Step B — Local timezone display

- [ ] B1. Add a formatter that appends the viewer's timezone label (e.g. `14:30 SGT`) when the
  preference is on, using `Intl.DateTimeFormat` with the account timezone; keep it pure.
- [ ] B2. Wire it into lesson list rows, lesson detail, next-class card, and booking slots — the same
  surfaces from Step A.
- [ ] B3. Confirm times are not double-labelled and that `showLocalTimezone: false` restores the
  current output exactly.
- [ ] B4. Unit-test the formatter (labels, DST boundaries, invalid timezone fallback).

### Step C — Remove no-op controls

- [ ] C1. Remove the single-option "Lesson length" select from both Settings screens and the summary card.
- [ ] C2. Hide the "Interface language" select (i18n deferred); write
  `process/features/school-settings/backlog/i18n-language-select_NOTE_11-12-26.md` describing the
  full-program scope.
- [ ] C3. Remove "Auto-accept bookings" (bookings are already instant once a slot is open) and write a
  backlog note if a future auto-accept concept is desired.
- [ ] C4. Hide "Buffer between lessons" and write
  `process/features/school-settings/backlog/teacher-buffer-minutes_NOTE_11-12-26.md` describing the
  enforcement work (slot adjacency rules, backend validation).
- [ ] C5. Re-count the notification summary and settings summary so removed controls are not shown.

### Step D — Verification

- [ ] D1. E2E: toggle compact → assert the compact class/row count on a lesson list; reload → persists.
- [ ] D2. E2E: toggle timezone → assert the suffix appears/disappears; reload → persists.
- [ ] D3. Regression: dark mode still correct in compact mode; forms and tables unaffected.
- [ ] D4. Audit the Settings screens and list every remaining control with its consumer file; the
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

- [ ] 1. RESEARCH — research-agent: locate all time/list renderers, confirm preference plumbing
- [ ] 2. INNOVATE — innovate-agent: prop vs hook vs context decided; Decision Summary written
- [ ] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [ ] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [ ] 5. EXECUTE — checklist done; per-section gates green
- [ ] 6. EVL — gates + regression + control audit green; EVL HANDOFF SUMMARY written
- [ ] 7. UPDATE PROCESS — phase report, umbrella state, commit

**Validate-contract required before execute.**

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

- Selected plan file path: `process/features/school-settings/active/settings-branding_11-12-26/phase-03-display-preferences_PLAN_11-12-26.md`
- Last completed step: not started
- Validate-contract status: pending
- Next step: spawn vc-research-agent for RESEARCH (Step 1)

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## Validate Contract

(placeholder — vc-validate-agent writes this section before EXECUTE)
