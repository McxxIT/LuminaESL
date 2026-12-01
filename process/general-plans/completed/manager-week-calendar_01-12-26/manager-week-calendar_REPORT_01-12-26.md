---
phase: manager-week-calendar-execute
date: 2026-12-01
status: COMPLETE_WITH_GAPS
feature: none
plan: process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md
---

# Manager week calendar — EXECUTE report

TL;DR: Checklist items 1-6 (incl. 4b) are implemented, frontend only. All fully-automated gates are green. The hybrid e2e gate did not run because port 3000 is busy, so this is CODE DONE, not VERIFIED.

## What Was Done
- Item 1: new `frontend/app/components/shared/WeekToolbar.tsx`; `TeacherBookingSlots.tsx` uses it with `Booking slot date`. A static render of the old and new toolbar gave byte-identical markup.
- Item 2: optional `openFootLabel` on `TeacherWeekGrid.tsx` (default unchanged).
- Item 3: `ManagerSchedule.tsx` rewritten: one teacher at a time (default first active), week toolbar plus `Teacher` select (with "(paused)"), team summary strip (cancelled excluded, E9), grid, eyebrow by role, selection cleared on teacher or week change. `BookOnBehalfModal` moved to `ManagerBookOnBehalfModal.tsx` (E4). Header "Book a lesson" and inspector booking are disabled for a paused teacher, with a note (E10). The date input is labelled `Schedule date` (E8).
- Item 4: new `ManagerSlotInspector.tsx`. Lesson view uses the same button conditions as the old modal footer (E5, E12). Open future slot shows "Book for a student", pre-filled. Pending, closed, shift-off and past slots are read-only text. The "open hours" copy lives only here (E6).
- Item 4b: "Cancelled this week" side list (`manager-cancelled-list`). A row opens a read-only inspector (`readOnlyLesson`, no buttons).
- Item 5: `globals.css` adds `.manager-week-summary`, `.manager-week-teacher`, `.manager-week-paused` and `.manager-cancelled-row`, plus 620px rules.
- Item 6: `curriculum-library.spec.ts` and `demo/regression.spec.ts` now use the grid, the `Teacher` select and the inspector (E7). New `e2e/api/manager-weekly-schedule.spec.ts` and `e2e/demo/manager-weekly-schedule.spec.ts` added. `cancellation-refund.spec.ts` was left unchanged because the header "Book a lesson" button still exists.

## What Was Skipped or Deferred
- Hybrid `npm run e2e`: not run because port 3000 is held by the user's process. Backlog: `manager-week-calendar-e2e-pending_NOTE_01-12-26.md`.
- AC8 agent-probe (visual check at 1280px and 390px): not run, because it needs the dev server. Deferred to the same note.

## Test Gate Outcomes
| Gate | Result |
|---|---|
| `npm run typecheck` (also covers e2e specs) | PASS (exit 0) |
| `npm run lint` | PASS (exit 0) |
| `npm run test --workspace @lumina/frontend` | PASS: 19 files, 142 tests |
| `npm run build` | PASS (exit 0) |
| `git diff --check` | PASS |
| `git diff --stat` | only `frontend/` plus this task folder |
| e2e (teacher, manager, AC3 specs) | KNOWN GAP: not run, never counted as a pass |
| Agent-probe AC8 | KNOWN GAP |

AC1-AC6 and AC8 stay CONDITIONAL until e2e runs. Only AC7 is proven.

## Plan Deviations
- No teacher timezone exists in the school store (`TeacherProfileRecord`), so the manager grid passes `timezone=""` ("Local time"). This affects display only.
- The modal was extracted to `ManagerBookOnBehalfModal.tsx`, which E4 allows.

## Test Infra Gaps Found
- `playwright.config.ts` uses `reuseExistingServer: false`, so any running dev server on :3000 blocks the whole e2e run.
- Frontend vitest renders no DOM, so the new components have no unit-level coverage.

## Closeout Packet
- Plan: `process/general-plans/active/manager-week-calendar_01-12-26/manager-week-calendar_PLAN_01-12-26.md`
- Classification: **Keep in active/testing** until e2e and the probe run.
- Verified: compile, lint, unit tests, build, diff scope, static toolbar parity. Unverified: all browser behaviour.
- Next: free port 3000, then `npm run e2e`, then the EVL run by vc-tester.

## Forward Preview
### Test Infra Found
`npm run e2e` needs ports 3000/3100/4000 free, Postgres, and the backend env file.
### Blast Radius Changes
New files: `shared/WeekToolbar.tsx`, `manager/ManagerSlotInspector.tsx`, `manager/ManagerBookOnBehalfModal.tsx`, and 2 e2e specs. Selectors `.schedule-item*` are gone from the manager screen. Their CSS remains unused.
### Commands to Stay Green
`npm run typecheck`; `npm run lint`; `npm run test --workspace @lumina/frontend`; `npm run build`; `npm run e2e`.
### Dependency Changes
None.

Follow-up stubs: `manager-week-calendar-e2e-pending_NOTE_01-12-26.md`. CONTEXT_PARTIAL: none.
