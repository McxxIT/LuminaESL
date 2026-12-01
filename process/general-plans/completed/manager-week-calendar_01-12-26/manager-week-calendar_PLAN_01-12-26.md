---
name: plan:manager-week-calendar
description: "Redesign manager/admin Schedule as the teacher-style weekly grid per selected teacher with a side inspector; frontend only"
date: 01-12-26
feature: none
---

# Manager Week Calendar — PLAN (COMPLEX, frontend only)

Date: 01-12-26
Complexity: COMPLEX (single plan, frontend only, one session)
Status: IMPLEMENTED (2026-12-01); automated gates and e2e:demo 31/31 green; manager-weekly api spec passes; e2e:api shared-dev-DB gap (12 failures, unattributed, baseline not run) user-accepted at close-out, see backlog notes. AC8 agent-probe not run.

## Overview

Context router: `process/context/all-context.md` -> `process/context/uxui/all-uxui.md` (school data layer, role components), `process/context/tests/all-tests.md` (gates), `process/context/planning/all-planning.md`. Branch: `developing` (commit policy: commit directly on `developing`; do not create a feature branch).

TL;DR: Replace the 7-column `ManagerSchedule` list with the teacher `TeacherWeekGrid`, fed by `teacherScheduleView(data, teacherId)` for one selected teacher, plus a new manager inspector that holds every existing manager action. No backend, schema, API or credit change.

## Goal and SPEC (trivial-lock)
The manager/admin Schedule gets the teacher "Booking slots" look and behaviour for one selected teacher (default: the first active teacher), a team summary strip, and all manager actions in a side inspector. Teacher-only mutations do not appear. Out of scope: backend, services, permissions, the "All teachers" mixed view (dropped by user decision), and any change to how the teacher screen behaves.

## Acceptance Criteria

| ID | Criterion | proven by | strategy |
|---|---|---|---|
| AC1 | Manager/admin Schedule renders the teacher weekly grid for one selected teacher (default first active teacher) with week navigation | manager-weekly-schedule e2e (api + demo) grid-renders and teacher-switch scenarios | Hybrid |
| AC2 | A team summary strip shows team lessons/open slots and the selected teacher's counts | manager-weekly-schedule e2e summary-strip scenario; teacher-week.test.ts for the derivation | Hybrid |
| AC3 | Every existing manager action (change plan, materials, record absence, book on behalf) is reachable from the inspector under the same conditions as before | curriculum-library, regression, cancellation-refund e2e specs | Hybrid |
| AC4 | No teacher-only mutation (Open slot, Request closure, Complete, Request cancellation) appears for managers | manager-weekly-schedule e2e no-teacher-buttons scenario | Hybrid |
| AC5 | Cancelled lessons and their cancel reason stay visible via the "Cancelled this week" list | manager-weekly-schedule e2e cancelled-list scenario | Hybrid |
| AC6 | Teacher screen is unchanged after toolbar extraction | teacher-weekly-schedule e2e (api + demo) + teacher-week.test.ts | Hybrid |
| AC7 | Code compiles, lints, builds; no backend/schema/service change | typecheck, lint, frontend vitest, build, `git diff --stat` shows frontend only | Fully-Automated |
| AC8 | Layout holds at 390px and 1280px with no horizontal overflow | e2e 390px overflow scenario + visual probe | Hybrid + Agent-Probe |

## Phase Completion Rules

The work is NOT complete until:

1. **Integration test**: all mandatory fully-automated gates are green.
2. **Manual / e2e test**: the hybrid e2e gate is green, OR is recorded as a known gap (never a pass) when Postgres or ports are unavailable; see Gate Classification.
3. **Data verification**: `git diff --stat` shows only `frontend/` files; no change under `backend/`, `frontend/app/lib/school/services/`, `frontend/app/lib/school/api/`.
4. **Status honesty**: code-only completion is CODE DONE, not VERIFIED; VERIFIED needs the hybrid gate green or an explicit user-accepted known gap.

## Decision Summary

### Chosen Approach
Reuse the grid and the week derivation unchanged, extract a shared week-navigation toolbar, and add a new `ManagerSlotInspector`. This reuses the most code and keeps the teacher screen's behaviour intact.

### Why This Over Alternatives
| Alternative | Why Rejected |
|---|---|
| Copy TeacherBookingSlots into the manager folder | Duplicates about 120 lines; the two copies would drift |
| Generalise TeacherSlotInspector with role flags | Teacher actions are tangled in; risk of exposing teacher mutations to managers |
| Multi-teacher grid (one swimlane per teacher) | User chose one grid per teacher |

### Risk Predictions
- Correctness: a grid cell holds a `TeacherLesson` view, but manager actions need the `Lesson` record. Resolve it with `lessonById(data, cell.lesson.id)`.
- UX: the open-cell label "Available - Click to manage" is teacher wording. Add an optional grid prop.
- Tests: three existing e2e specs select `.schedule-item.lesson` / `.modal-footer` and must be rewritten.
- Cancelled lessons (RESEARCHED, decided): `lessonBlocksSlot` in `frontend/app/lib/scheduling.ts:67` returns false for `status === "cancelled"`, so `buildDaySlots` never emits a cell for them; the freed slot shows as open/closed. Decision: a read-only "Cancelled this week" list in the side column (checklist item 4b). No change to `scheduling.ts`, `teacherWeek.ts` or the grid.
- Performance: the summary runs `teamWeekView` over every team teacher on each store change. That is acceptable; it costs the same as today's "All teachers" view.

### Key Constraints Accepted
Services and permission checks are reused verbatim. The modal pickers (Plan, Library, Absence, BookOnBehalf) stay as modals, opened from the inspector.

## Touchpoints
- `frontend/app/components/manager/ManagerSchedule.tsx`: rewrite. Keep `BookOnBehalfModal`; move it to `ManagerBookOnBehalfModal.tsx` if the file passes about 250 lines.
- NEW `frontend/app/components/manager/ManagerSlotInspector.tsx`: empty, lesson, open-slot and read-only closure views.
- NEW `frontend/app/components/shared/WeekToolbar.tsx`: previous / Today / next buttons, `data-testid="week-range"`, and a jump-to-date input (aria-label passed as a prop), with a children slot for extra controls.
- `frontend/app/components/teacher/TeacherBookingSlots.tsx`: replace the inline toolbar with `WeekToolbar`. The DOM and labels must stay identical.
- `frontend/app/components/teacher/TeacherWeekGrid.tsx`: add an optional `openFootLabel?: string` prop. The default stays "Available - Click to manage".
- `frontend/app/globals.css`: small additions only (`.manager-week-summary`, the teacher picker in the toolbar). Reuse the existing `teacher-week-*` classes.
- e2e specs to update: `frontend/e2e/api/curriculum-library.spec.ts`, `frontend/e2e/demo/regression.spec.ts`, and `frontend/e2e/api/cancellation-refund.spec.ts` (confirm the header "Book a lesson" button still works).
- New e2e specs: `frontend/e2e/demo/manager-weekly-schedule.spec.ts` and `frontend/e2e/api/manager-weekly-schedule.spec.ts`.
- Read only: `frontend/app/lib/teacherWeek.ts`, `frontend/app/lib/school/views.ts` (`teacherScheduleView`, `teamWeekView`), `frontend/app/lib/school/selectors.ts`.

## Public Contracts
No external contracts change. Internally, `TeacherWeekGrid` gains one optional prop (backward compatible). The `ManagerSchedule` props stay the same (`user`, `onNotice`).

## Blast Radius
About 6 source files and 5 e2e specs, all in the frontend package. Risk class: UI. The screen calls services that move credits (book on behalf, record absence), but those services are not changed. The plan's own code is therefore not high-risk, and the credit flows are covered by e2e.

## Implementation Checklist
1. [x] Create `frontend/app/components/shared/WeekToolbar.tsx` by extracting the toolbar from TeacherBookingSlots. Props: weekStart, jumpDate, onPrev, onNext, onToday, onJump, dateAriaLabel, children. Use it in TeacherBookingSlots with `aria-label="Booking slot date"` unchanged. Parity requirements (teacher screen rendered DOM must be identical): wrapper `div.teacher-week-toolbar` containing `div.teacher-slot-nav` with `button[aria-label="Previous week"]` (chevronLeft icon size 15), `button.teacher-week-today` text "Today", `button[aria-label="Next week"]` (chevronRight icon size 15); then `strong.teacher-week-range-label[data-testid="week-range"]` showing `formatWeekRange(weekStart)`; then `label.teacher-slot-date` with calendar icon size 15 and `input[type=date][aria-label="Booking slot date"]`; element order and class names unchanged; no extra wrapper elements or attributes for the teacher caller (the children slot renders nothing when empty). Gate right after this item: `npm run typecheck`, then the teacher e2e specs `frontend/e2e/api/teacher-weekly-schedule.spec.ts` and `frontend/e2e/demo/teacher-weekly-schedule.spec.ts` (they assert week-range, Previous/Next week, Today, the date input and the grid). Revert rule: if either spec fails or the teacher DOM differs from the above, revert the extraction (restore the inline toolbar in TeacherBookingSlots) and build the manager toolbar inline in ManagerSchedule instead; never edit the teacher specs to make them pass. If e2e cannot run (known gap), parity falls back to the frontend vitest suite plus a manual before/after DOM comparison of the teacher page.
2. [x] Add the `openFootLabel` prop to `TeacherWeekGrid.tsx`.
3. [x] Rewrite `ManagerSchedule.tsx`:
   - State: weekStart (`weekStartOf(todayISO())`), jumpDate, teacherId (empty means the first active teacher from `teachersForUser`, falling back to the first teacher), selection, now (30-second tick), inspectorRef, and dialog (plan | library | absence | book).
   - `useSchool` selector: `teacherScheduleView(data, teacherId)` plus the teacher's timezone (`teacherProfile(data, id)?.timezone ?? ""`). Derive the week with `buildWeekSlots` / `deriveWeek` in `useMemo`, the same way the teacher screen does.
   - Summary selector: `teamWeekView(data, <all team teacher ids>, weekStart, false)` gives the team lesson and open-slot totals. The strip reads "Team this week: N lessons · M open slots" and also shows the selected teacher's counts from `week.totals`.
   - Toolbar children: a teacher `<select aria-label="Teacher">`, with a "(paused)" suffix for paused teachers. The header keeps the "Book a lesson" button, pre-filled with the selected teacher.
   - Layout: `teacher-week-page > teacher-week-split > panel + teacher-week-side`. Using the same classes gives the stacked layout at 390px and the scroll-into-view below 1000px.
   - Eyebrow: "SCHOOL SCHEDULE" for admin, "TEAM SCHEDULE" for managers.
   - Clear the selection when the teacher or the week changes.
4. [x] Build `ManagerSlotInspector.tsx`. It receives the selected cell and the resolved `Lesson`:
   - Lesson cells (booked, next-class, live, completed; cancelled lessons are NOT cells, see item 4b): teacher, student, status badge, time and room, plan, the materials list with Remove (`detachLibraryItem`, gated by `canAttachLibrary`), cancel reason and feedback. Buttons Change plan / Materials / Record absence appear under exactly the same conditions as today's modal footer: `can(... "lesson.attachPlan" | "lesson.attachLibraryItem")`, lesson started per `isSlotInPast`, no absence recorded per `absencesForTeacher`. Add `data-testid="manager-lesson-materials"` and `data-testid="manager-slot-inspector"`.
   - Open cells in the future: a "Book for a student" button opens BookOnBehalfModal pre-filled with the teacher, date and time.
   - Pending, closed-approved, shift-off and past open cells: read-only text only. Pending: "Closure requested by teacher — approve in Approvals". Closed-approved: the closure reason. Shift-off: "Outside teacher's open hours". No open, close, complete or cancellation-request controls.
4b. [x] Cancelled this week (decided; replaces any "check during execute"): in `ManagerSchedule.tsx` derive `cancelled = teacherScheduleView(data, teacherId).lessons.filter(l => l.status === "cancelled" && weekDates(weekStart).includes(l.date))`, sorted by date then time (same `useSchool` selector output already used for the grid; no new store read). Render under the inspector in `teacher-week-side` as a panel titled "Cancelled this week" with `data-testid="manager-cancelled-list"`; each row is a button (date, time, student, status "CANCELLED"). Clicking a row sets `cancelledLessonId` (clears the grid selection); the inspector then shows the same lesson view with cancel reason, feedback and cancellation info and NO action buttons (read-only). Selecting a grid cell, changing teacher or changing week clears `cancelledLessonId`. Empty list shows "No cancelled lessons this week". `ManagerSlotInspector` takes an optional `readOnlyLesson` prop for this path. No file outside the Touchpoints list is touched.
5. [x] Add the CSS and check the screen at 390px.
6. [x] e2e:
   - Rewrite the selectors in curriculum-library and regression: choose the teacher in `select[aria-label="Teacher"]`, move weeks with "Next week" / "Previous week", click the grid cell (`[data-cell]` containing the student name or status), and use `[data-testid="manager-slot-inspector"] button:has-text("Materials")`.
   - New manager specs check that: the grid renders; switching teacher changes the cells; the summary strip is present; an open slot opens the pre-filled book modal; the inspector has no teacher-only buttons ("Open slot", "Request closure", "Complete", "Request cancellation"); and there is no horizontal overflow at 390px.

## Verification Evidence

### Gate Classification

Mandatory fully-automated gates (must be green; run per section and at the end): `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/frontend`, `npm run build`, `git diff --check`, and `git diff --stat` limited to `frontend/`.
Hybrid gate: `npm run e2e` needs local Postgres, the backend env file, and FREE ports 3000/3100/4000 (see `process/context/tests/all-tests.md`). It is Hybrid, never Fully-Automated. Fallback: if Postgres or ports are unavailable, record the e2e as a KNOWN GAP in the report (never a pass), keep the status at CODE DONE (not VERIFIED), and write a backlog note `manager-week-calendar-e2e-pending_NOTE` for the test-building follow-up; the user may then accept the gap explicitly. Known-Gap is a residual, not a proving strategy: AC1-AC6 stay CONDITIONAL until the hybrid gate runs green.

| Gate / Scenario | Strategy | Proves SPEC criterion |
|---|---|---|
| `npm run typecheck` | Fully-Automated | AC7 |
| `npm run lint` | Fully-Automated | AC7 |
| `npm run test --workspace @lumina/frontend` (includes teacher-week.test.ts) | Fully-Automated | AC2, AC6 (derivation unchanged) |
| `npm run build` | Fully-Automated | AC7 |
| `git diff --check` and `git diff --stat` frontend-only | Fully-Automated | AC7 |
| e2e teacher-weekly-schedule api + demo (right after checklist item 1) | Hybrid | AC6 |
| e2e new manager-weekly-schedule api + demo: grid renders, teacher switch, summary strip, pre-filled book modal, no teacher-only buttons, cancelled list, 390px no overflow | Hybrid | AC1, AC2, AC4, AC5, AC8 |
| e2e curriculum-library, regression, cancellation-refund (rewritten selectors) | Hybrid | AC3 |
| Visual comparison of manager vs teacher screens at 1280px and 390px | Agent-Probe | AC8 |

## Test Infra Improvement Notes
(none identified yet)

## Resume and Execution Handoff
1. Selected plan: process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md
2. Last completed step: EXECUTE (checklist 1-6 done, 2026-12-01); e2e known gap
3. Validate-contract: rewritten 2026-12-01 (outer-pvl, Gate PASS, supersedes the first-pass CONDITIONAL contract); execute-agent instructions E1-E12 are in the contract
4. Context loaded: all-context.md, uxui/all-uxui.md, tests/all-tests.md
5. Next: ENTER EXECUTE MODE, then work through checklist items 1 to 6. The checkout is on `developing` (the repo's working branch). Commit directly on `developing` only when the user asks; do not create a feature branch.

## Validate Contract

Status: PASS
Date: 01-12-26
date: 2026-12-01
generated-by: outer-pvl
supersedes: 2026-12-01 (outer-pvl) - first-pass contract (CONDITIONAL, 3 concerns); PVL supplement cycle 1 resolved them, this re-validation has current evidence

Parallel strategy: sequential
Rationale: score 1/7 (only S7: 5+ files in blast radius; single package, no schema/API/auth, no phase program, no high-risk class because the credit services are reused unchanged). Layer 1 and Layer 2 ran as sequential in-session checks.

Test gates (C3 5-column table):

| criterion id | behavior | strategy | proving test | gap-resolution |
|---|---|---|---|---|
| AC7 | Code compiles across both workspaces | Fully-Automated | `npm run typecheck` | A |
| AC7 | Lint clean (incl. new files) | Fully-Automated | `npm run lint` | A |
| AC2, AC6 | Week derivation and frontend services unchanged; credit-copy wording guard holds for the rewritten `ManagerSchedule.tsx` | Fully-Automated | `npm run test --workspace @lumina/frontend` (teacher-week.test.ts, credit-copy.test.ts) | A |
| AC7 | Production build succeeds | Fully-Automated | `npm run build` | A |
| AC7 | No conflict markers; change is frontend-only | Fully-Automated | `git diff --check` and `git diff --stat` (only `frontend/` paths; nothing under `backend/`, `frontend/app/lib/school/services/`, `frontend/app/lib/school/api/`) | A |
| AC6 | Teacher screen DOM and behaviour unchanged after toolbar extraction | Hybrid | `npm run e2e` scoped to `frontend/e2e/api/teacher-weekly-schedule.spec.ts` + `frontend/e2e/demo/teacher-weekly-schedule.spec.ts`, right after checklist item 1; precondition: Postgres, backend env file, ports 3000/3100/4000 free | B |
| AC1, AC2, AC4, AC5, AC8 | Manager grid renders, teacher switch, summary strip, pre-filled book modal, no teacher-only buttons, cancelled list, 390px no overflow | Hybrid | NEW `frontend/e2e/api/manager-weekly-schedule.spec.ts` + `frontend/e2e/demo/manager-weekly-schedule.spec.ts` via `npm run e2e` (same precondition) | B |
| AC3 | Change plan / Materials / Record absence / book on behalf still reachable under the same conditions | Hybrid | `npm run e2e`: rewritten `curriculum-library.spec.ts`, `demo/regression.spec.ts`, `cancellation-refund.spec.ts` (same precondition) | B |
| AC8 | Visual parity of manager vs teacher screen at 1280px and 390px | Agent-Probe | Open both screens at 1280px and 390px; judge grid, toolbar, inspector and summary strip alignment and overflow; record in the report | B |
| AC1-AC6 (fallback only) | Same behaviors if e2e cannot run | none (named residual; Known-Gap is not a proving strategy) | none; recorded as KNOWN GAP, status stays CODE DONE, never VERIFIED | D |

Failing stub (advisory only; the real gate is the existing suite that must stay green):

```
test("should keep the teacher week derivation unchanged after toolbar extraction", () => {
  throw new Error("NOT IMPLEMENTED - TDD stub for: teacher week derivation unchanged")
})
```

The other Fully-Automated rows are command gates over existing suites; this plan authors no new unit test, so they carry no stub.

Legacy line form:
- typecheck/lint/build: [Fully-automated: `npm run typecheck` | `npm run lint` | `npm run build`]
- frontend unit: [Fully-automated: `npm run test --workspace @lumina/frontend`]
- scope: [Fully-automated: `git diff --check` + `git diff --stat` frontend-only]
- browser: [hybrid: `npm run e2e` - precondition Postgres + backend env + free ports 3000/3100/4000]
- visual: [agent-probe: manager vs teacher screen at 1280px and 390px]
- e2e fallback: [known-gap: documented, backlog note `manager-week-calendar-e2e-pending_NOTE`]

Dimension findings:
- Infra fit: PASS - frontend only; reuses `teacherScheduleView`, `teamWeekView`, `buildWeekSlots`/`deriveWeek`, `weekDates` and the existing services; the `ManagerWorkspace.tsx:57` mount and props are unchanged.
- Test coverage: PASS - every AC has a Fully-Automated or Hybrid gate; e2e is Hybrid with a Known-Gap fallback that cannot read as a pass; every schedule-touching manager spec (curriculum-library, regression, cancellation-refund) is listed.
- Breaking changes: PASS - one optional `TeacherWeekGrid` prop and a toolbar extraction with pinned DOM parity and a revert rule; no exported contract changes.
- Security surface: PASS - no auth, credit, schema or API change; `can()` checks and services reused verbatim; pending, closed and shift-off cells are read-only for managers.
- Section 1 toolbar extraction: PASS - pinned DOM matches `TeacherBookingSlots.tsx` lines 100-108; the teacher e2e gate follows immediately; highest-risk edit is this extraction (mitigation: revert rule).
- Section 2 `openFootLabel` prop: PASS - optional, default text unchanged.
- Section 3 `ManagerSchedule` rewrite: PASS - helpers and selectors exist and are exported; highest-risk edit is the dialog and selection state (mitigation: clear selection on teacher or week change).
- Section 4 `ManagerSlotInspector`: PASS - `lessonById(data, cell.lesson.id)` resolves the `Lesson`; display conditions copied unchanged.
- Section 4b cancelled list: PASS - `lessonBlocksSlot` excludes cancelled at `scheduling.ts:67`; `teacherScheduleView(...).lessons` carries every status; `weekDates` is exported.
- Section 6 e2e rewrite: PASS - three specs listed and complete; new selectors anchor on `data-testid`, `data-date`, `data-time` (see E7).

Open gaps: none blocking. Known gap only if infra is missing: e2e (see fallback), with backlog note `manager-week-calendar-e2e-pending_NOTE`.

Execute-agent instructions:
- E1: Run the teacher e2e specs right after checklist item 1. Any teacher DOM change is a regression: revert the extraction rather than edit the teacher specs.
- E2: Cancelled lessons are decided: implement checklist item 4b (read-only "Cancelled this week" list).
- E3: If any step needs a service, backend or schema edit, STOP and report BLOCKED.
- E4: Keep files under about 250 lines; move `BookOnBehalfModal` to `ManagerBookOnBehalfModal.tsx` if needed (the credit-copy guard then no longer scans it; keep its copy free of hours/hrs anyway).
- E5: Show Record absence only when the lesson has started, is not cancelled, and has no absence recorded.
- E6: `frontend/tests/credit-copy.test.ts` scans `app/components/manager/ManagerSchedule.tsx` for hours/hrs in literal text. Keep the new copy "Outside teacher's open hours" out of `ManagerSchedule.tsx` (it belongs in the unguarded `ManagerSlotInspector.tsx`) and add no hours/hrs wording to the guarded file; never edit the guard test to pass.
- E7: A grid cell shows `lesson.material?.title ?? lesson.title`, not the lesson title. In the rewritten curriculum-library spec choose the teacher in `select[aria-label="Teacher"]`, move weeks with Next week, then locate the cell by `[data-testid="teacher-week-cell"][data-date="<date>"][data-time="<time>"]` (date and time are known from the spec's API create). In regression.spec choose a teacher and week that hold a completed lesson (class `kind-completed`).
- E8: Give the manager date input its own aria-label (for example "Schedule date"); do not reuse `Booking slot date` or `SEL.dateInput` for it. The teacher call site keeps `Booking slot date`.
- E9: Count team lessons for the strip without cancelled ones (items of kind lesson with `lesson.status !== "cancelled"`), so team and selected-teacher counts agree with the grid.
- E10: If the selected teacher is paused, disable "Book for a student" and the header "Book a lesson" pre-fill for that teacher (show a short note), because `BookOnBehalfModal` lists active teachers only.
- E11: e2e precondition: port 3000 is held by a running process (checked 01-12-26) and `frontend/playwright.config.ts` has `reuseExistingServer: false`. Do not kill the user's dev server; ask the user to stop it, or record e2e as a KNOWN GAP (CODE DONE, not VERIFIED) with the backlog note.
- E12: Carry over the status gating of today's modal footer: Materials and Change plan only for `scheduled`/`live` lessons (a completed lesson must show no Materials; `regression.spec.ts` asserts this).

What this coverage does NOT prove:
- typecheck, lint, build: do not prove runtime behaviour, layout, or that the teacher screen looks unchanged.
- frontend vitest: does not exercise the new components or the inspector action conditions (only the pure week derivation and the wording guard); it renders no DOM.
- git diff --stat: proves file scope only, not that the services' behaviour is unchanged.
- e2e (when run): proves behaviour on seeded data only; it does not prove every timezone, the paused-teacher edge, off-grid lesson times, or concurrent bookings.
- Agent-Probe: a human-style visual judgement at two widths; it does not prove other breakpoints or browsers.
- Known-Gap fallback: if e2e cannot run, AC1-AC6 are NOT verified; only compile, lint, build and unit-level evidence exists.

Gate: PASS
Accepted by: not required for PASS; 7 non-blocking observations (O1-O7) recorded as execute-agent instructions E6-E12 (session auto-accept, orchestrated autonomous run)

## Autonomous Goal Block

SESSION GOAL: Manager/admin Schedule becomes the teacher-style per-teacher week grid with a side inspector (frontend only)
Charter + umbrella plan: N/A - single plan (process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md)
Autonomy: proceed through checklist items 1 to 6 without approval pauses; subagent delegation stays mandatory (feedback_autonomous_phase_execution.md); commit directly on `developing` only when asked.
Hard stop conditions / safety constraints:
- Any need to edit backend, schema, services, API or credit logic: STOP and report BLOCKED.
- Teacher toolbar DOM or teacher e2e regression after item 1: revert the extraction, never edit the teacher specs.
- Never kill the user's dev server on port 3000; if e2e cannot run, record a KNOWN GAP (CODE DONE, not VERIFIED).
- Do not edit `frontend/tests/credit-copy.test.ts` to pass; no hours/hrs wording in guarded files.
- No destructive commands (`db:reset`, force pushes).
Next phase: EXECUTE: process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md
Validate contract: inline in the plan (Gate: PASS, 2026-12-01)
Execute start: `npm run typecheck` | `npm run lint` | `npm run test --workspace @lumina/frontend` | `npm run build` | `git diff --check` | e2e (hybrid): `npm run e2e` with Postgres + ports 3000/3100/4000 free | probe: manager vs teacher screen at 1280px and 390px | high-risk pack: no

## Deviations

- `frontend/app/components/manager/ManagerSchedule.tsx`: item 3 said to read the teacher timezone via `teacherProfile(data, id)?.timezone`. The store's `TeacherProfileRecord` has no timezone field (the teacher screen gets it from local account state), so the manager grid passes `timezone=""` and the corner badge reads "Local time". Impact: display only; within blast radius.
- `BookOnBehalfModal` moved to `ManagerBookOnBehalfModal.tsx` (allowed by E4) because the rewritten screen would otherwise pass about 250 lines.
- Item 1 parity: e2e could not run (port 3000 busy). Parity was checked by rendering the old inline toolbar and the new `WeekToolbar` with `react-dom/server` and comparing: byte-identical markup.
