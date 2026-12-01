---
name: report:manager-week-calendar-pvl-iteration-001
description: "PVL cycle 1 report for manager-week-calendar: re-validation after supplement; 0 FAIL, 0 CONCERN, 7 non-blocking observations; Gate PASS"
date: 01-12-26
metadata:
  node_type: memory
  type: report
  feature: none
  phase: pvl-cycle-1
domain: plan
iteration: 1
gaps_found: 0
fail_count: 0
concern_count: 0
applied_count: 8
backlogged_count: 0
all_clear: true
consecutive_all_clear: 1
saturation_status: SATURATED
new_gaps: 0
loop_status: HALTED_SUCCESS
---

# PVL iteration 001 - manager-week-calendar

Plan: `process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md`
Verdict: **Gate: PASS** (0 FAIL / 0 CONCERN above the severity floor; 7 OBSERVATIONs carried as execute-agent instructions E6-E12).

## Summary

| Measure | Before (baseline, first pass) | After (this re-validation) |
|---|---|---|
| gaps_found | 8 | 0 (7 observations, non-blocking) |
| FAIL | 0 | 0 |
| CONCERN | 3 (+5 structural validator failures) | 0 |
| Structural validator (`validate-plan-artifact.mjs`) | 5 failures | 0 failures, 0 warnings |

Auto-accepted under orchestrated autonomous run: yes (no user present at V5).

## Resolution of the cycle-0 gaps (all verified independently against the code)

### GAP-I1-C1 - Cancelled-lesson visibility
- **SEVERITY:** CONCERN (was)
- **LOCATION:** plan checklist item 4b, Risk Predictions
- **GAP:** cancelled lessons are not grid cells.
- **RESOLUTION:** verified `lessonBlocksSlot` returns false for `status === "cancelled"` at `frontend/app/lib/scheduling.ts:67`; `teacherScheduleView(...).lessons` is built from `lessonsForTeacher` (every status), so the item 4b filter `status === "cancelled" && weekDates(weekStart).includes(date)` works; `weekDates` is exported from `frontend/app/lib/teacherWeek.ts`. The read-only "Cancelled this week" list is mechanically feasible with no change to `scheduling.ts`, `teacherWeek.ts` or the grid.
- **STATUS:** APPLIED (verified)

### GAP-I1-C2 - Toolbar parity after extraction
- **SEVERITY:** CONCERN (was)
- **LOCATION:** plan checklist item 1
- **GAP:** extraction could change the teacher DOM.
- **RESOLUTION:** item 1 now pins the exact DOM; compared with `TeacherBookingSlots.tsx` lines 100-108 (wrapper `div.teacher-week-toolbar` > `div.teacher-slot-nav` with Previous/Today/Next, `strong.teacher-week-range-label[data-testid=week-range]`, `label.teacher-slot-date` + `input[aria-label="Booking slot date"]`) and it matches. Revert rule plus teacher e2e right after item 1 are in place; `frontend/e2e/support/teacher-week.ts` pins `week-range` and the date-input aria-label (SEL), so parity is enforced by both teacher specs.
- **STATUS:** APPLIED (verified)

### GAP-I1-C3 - e2e needs local infrastructure
- **SEVERITY:** CONCERN (was)
- **LOCATION:** plan Verification Evidence, Gate Classification
- **GAP:** e2e is environment-dependent; not classified.
- **RESOLUTION:** Gate Classification marks e2e Hybrid with a Known-Gap fallback (never a pass). Environment probe now: Postgres listening on 5432; ports 3100 and 4000 free; **port 3000 is held by a running process (PID 36980)** and `frontend/playwright.config.ts` sets `reuseExistingServer: false` for the frontend server, so `npm run e2e` cannot start until it is freed (see O6).
- **STATUS:** APPLIED (verified; residual carried as E11)

### GAP-I1-S1..S5 - Structural validator failures
- **RESOLUTION:** `node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs <plan>` now returns 0 failures, 0 warnings.
- **STATUS:** APPLIED (verified)

## Research Agent Findings (new, this cycle)

Layer 1: Infra fit PASS; Test coverage PASS; Breaking changes PASS; Security surface PASS.
Layer 2: toolbar extraction PASS; `TeacherWeekGrid` prop PASS; `ManagerSchedule` rewrite PASS; `ManagerSlotInspector` PASS; cancelled list PASS; e2e rewrite PASS.

Scope confirmation: no backend, schema, API or credit change. Every touchpoint is under `frontend/`; the services (`bookLessonOnBehalf`, `recordTeacherAbsence`, `assignPlanToLesson`, `detachLibraryItem`) are reused verbatim; `ManagerWorkspace.tsx:57` mounts `ManagerSchedule` with the unchanged props `user`, `onNotice`.

e2e inventory (grep of `.schedule-item`, "All teachers", "Book a lesson", `.modal-footer`, `nav(page, "Schedule")` in `frontend/e2e`): the specs that touch the manager Schedule are exactly `api/curriculum-library.spec.ts` (`.schedule-item.lesson`, `.modal-footer Materials/Done`), `demo/regression.spec.ts` (`.schedule-item.lesson.status-completed`, `.modal-footer`), `api/cancellation-refund.spec.ts` (header "Book a lesson"). `api/booking.spec.ts` "Book a lesson" is the student Lessons page, `manager-team-edits`, `account-invites` and other `.modal-footer` hits are Students/Teachers/People modals; none is a Schedule dependency. Plan list is complete. No "All teachers" reference exists in any e2e spec.

### Observations (non-blocking; carried as execute-agent instructions)
- **O1** `frontend/tests/credit-copy.test.ts` guards `app/components/manager/ManagerSchedule.tsx` for the words hours/hrs in literal text (vitest gate). Not in the plan; the plan's shift-off text "Outside teacher's open hours" must live in the unguarded `ManagerSlotInspector.tsx`, never in `ManagerSchedule.tsx` (E6).
- **O2** A grid cell shows `lesson.material?.title ?? lesson.title`, so the curriculum-library spec cannot locate its lesson by the marker title; use `cellAt`-style `[data-testid="teacher-week-cell"][data-date][data-time]` (the spec knows date and time from its API create) after choosing the teacher (E7).
- **O3** The manager date input must not reuse the teacher aria-label if the new spec shares `SEL.dateInput`; pick a distinct label (E8).
- **O4** `teamWeekView.lessonCount` counts cancelled lessons (same as today's "All teachers" count) while `week.totals.booked` does not; the summary strip should count team lessons without cancelled ones (E9).
- **O5** `BookOnBehalfModal` lists active teachers only; if the selected teacher is paused, pre-filling it leaves the select out of sync; disable booking with a note for a paused teacher (E10).
- **O6** Port 3000 is occupied now; e2e precondition (E11).
- **O7** "Change plan" and "Materials" are gated by status (`scheduled`/`live`) in today's modal footer and `regression.spec.ts` asserts no Materials on a completed lesson; carry the status condition over (E12).

## Regression Flags
none.

## Files Updated
- This report; `results.tsv` (cycle-1 row); the plan's `## Validate Contract` (rewritten, `supersedes: 2026-12-01 (outer-pvl)`) and a new `## Autonomous Goal Block`.

## Saturation Signal
Gaps 8 -> 0 above the severity floor; first all-clear; PASS reached in one supplement cycle. Recommendation: stop the PVL loop, proceed to EXECUTE.

## Next Iteration
None. Threads retired: cancelled-lesson feasibility, toolbar parity, gate classification, structural validator.
