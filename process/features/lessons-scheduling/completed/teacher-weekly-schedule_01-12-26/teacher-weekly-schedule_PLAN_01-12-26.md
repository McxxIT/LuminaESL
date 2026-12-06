---
name: plan:teacher-weekly-schedule
description: "COMPLEX plan: rewrite the Teacher 'Booking slots' page as a weekly split-pane grid + Active Slot Inspector (frontend only), with a one-helper e2e update"
date: 01-12-26
feature: lessons-scheduling
phase: "single-complex-plan"
status: ARCHIVED 06-12-26 (EXECUTED-VERIFIED 05-12-26; closed out by UPDATE PROCESS)
closeout: teacher-weekly-schedule_REPORT_01-12-26.md (same task folder)
---

# Teacher Weekly Schedule (split-pane) - Plan

**Date**: 01-12-26
**Complexity**: COMPLEX (5 ordered steps, each with its own gate; frontend-only, no backend/schema change)
**SPEC**: `teacher-weekly-schedule_SPEC_01-12-26.md` (same folder, 20 ACs, A1 week navigation accepted)
**Feature**: lessons-scheduling
**Status**: ARCHIVED 06-12-26 (EXECUTED-VERIFIED 05-12-26; closeout: `teacher-weekly-schedule_REPORT_01-12-26.md`; SPEC 19/20 met, AC20 tabular-figures gate deferred to backlog)
**TL;DR**: Replace the single-day list with a 7-day grid + sticky inspector by composing the unmodified `buildDaySlots` seven times. Extract the cancel-request modal verbatim first. The only existing e2e file touched is the support helper `openTeacherSlot`.

## Overview

`frontend/app/components/teacher/TeacherBookingSlots.tsx` (258 lines, one-day list) becomes a thin shell. New files: a week grid, an inspector, an "Upcoming Today" card, an extracted cancel modal, and two pure libs. All data and services already exist (`useTeacherWorkspace`: `openSlot`, `requestSlotClosure`, `cancelSlotClosureRequest`, `completeLesson`, `requestLessonCancellation`, `withdrawLessonCancellationRequest`). Both data branches (local demo, API) are reached only through those existing services, so behaviour is identical by construction.

## Goals

1. Weekly grid (Mon-Sun) + sticky inspector, no reload on select (AC1, 5).
2. Distinct looks for open / booked / next-class / live / completed / pending / shift-off (AC4).
3. Inspector actions for booked and open/closed slots, reusing existing services (AC6-11, 13).
4. Upcoming Today card, legend, weekly totals, week navigation (AC12, 14, 15).
5. Mode parity, 390px usability, keyboard/ARIA, tabular figures (AC16-18, 20).
6. Zero change outside the teacher page except the `openTeacherSlot` support helper (AC19).

## Scope

In: the files in Touchpoints. Out (per SPEC): Prep Buffer (backlog note `process/features/lessons-scheduling/backlog/teacher-prep-buffer_NOTE_01-12-26.md`), instant close, plan assignment, credit on student card, backend timezone, student/admin/manager pages, any backend/schema/API change.

## Decisions Locked (from INNOVATE, user-approved)

| # | Decision |
|---|---|
| D1 | Shell + `TeacherWeekGrid`, `TeacherSlotInspector`, `TeacherUpcomingToday`, `TeacherCancelRequestModal`; pure libs `teacherWeek.ts`, `teacherClassroom.ts` |
| D2 | `teacherWeek.ts` composes `buildDaySlots` x7, memoised on `[weekStart, closedSlots, openedSlots, lessons]` only (never `now`); display kind mapped from full `TeacherLesson` (DaySlot.status is "booked" for completed lessons too); Monday week start; past via `isSlotInPast` |
| D3 | **USER OVERRIDE 01-12-26: no date-jump auto-select compat rule.** Instead the e2e support helper `openTeacherSlot` is edited (~3 lines in the helper body) to drive the new grid. No spec file changes. |
| D4 | Cancel modal extracted VERBATIM from `TeacherLessons.tsx`; Complete/evaluate is an inline inspector form calling the same `onCompleteLesson`; "Details" = select slot; `StudentModal`, `joinLesson`, tested selectors untouched |
| D5 | Selection `{date,time}`; inspector re-derives from live data; cleared on week change unless date still visible; retained after actions; narrow widths `scrollIntoView` the inspector only if off-screen |
| D6 | `teacherClassroom.ts`: link only if `new URL()` parses and protocol is `http:`/`https:`; open via injectable `open(url)` returning `WindowProxy | null`, implemented as `const w = window.open(url, "_blank"); if (w) { w.opener = null; return "opened"; }` (never pass `noopener` as a window feature: it makes the return value null even on success); null -> copy fallback. Trade-off (one line): without `noreferrer` the browser sends the app origin as Referer to the classroom host, acceptable for a school-owned origin and the cost of detecting a blocked popup; else copy via injectable clipboard in try/catch + existing "Classroom X is open" notice; enabled only when `canJoinLesson()` |
| D7 | Plain CSS in `globals.css` teacher block; grid `64px repeat(7, minmax(118px,1fr))`; split `minmax(0,7fr) minmax(300px,3fr)`; stack below ~1000px; ARIA grid with roving tabindex |
| D8 | Vitest + new Playwright (API and demo) + agent-probe screenshots |

User defaults accepted: Monday start; remove the 4 summary cards (replaced by weekly totals + Upcoming Today); keep heading + "View lessons"; closure reason is an inline textarea (>=3 chars); no credit on student card; timezone badge from teacher profile; Cancel opens the extracted modal (never one-click); Shift Off = existing closed status with lock icon; plan preview-only; nav label "Booking slots" unchanged.

SPEC AC19 restated (user decision 01-12-26): **existing spec files unmodified; e2e support helper `openTeacherSlot` updated to the new grid.**

## Touchpoints

Create (11 files; the inspector may add `TeacherSlotInspector*.tsx` sub-files, all allowed):

| File | Role | Target size |
|---|---|---|
| `frontend/app/lib/teacherWeek.ts` | pure week model | <=200 lines |
| `frontend/app/lib/teacherClassroom.ts` | pure classroom link/code logic | <=80 lines |
| `frontend/app/components/teacher/TeacherWeekGrid.tsx` | ARIA grid, header, legend | <=200 |
| `frontend/app/components/teacher/TeacherSlotInspector.tsx` | right panel (may split `InspectorBooked`/`InspectorOpen` sub-files if >200) | <=200 each |
| `frontend/app/components/teacher/TeacherUpcomingToday.tsx` | today card | <=80 |
| `frontend/app/components/teacher/TeacherCancelRequestModal.tsx` | extracted modal | <=120 |
| `frontend/tests/teacher-week.test.ts` | Vitest | - |
| `frontend/tests/teacher-classroom.test.ts` | Vitest | - |
| `frontend/e2e/api/teacher-weekly-schedule.spec.ts` | Playwright (API) | - |
| `frontend/e2e/demo/teacher-weekly-schedule.spec.ts` | Playwright (demo) | - |
| `frontend/e2e/support/teacher-week.ts` | additive shared selectors/seed helpers | - |

Modify (5):

| File | Change |
|---|---|
| `frontend/app/components/teacher/TeacherBookingSlots.tsx` | rewrite as shell (state: `weekStart`, `selection`, 30s `now` tick) |
| `frontend/app/components/teacher/TeacherLessons.tsx` | replace inline cancel modal + its 4 state vars + `handleCancelAttachment`/`submitCancel` with `TeacherCancelRequestModal` (net shrink) |
| `frontend/app/components/teacher/TeacherDashboard.tsx` | pass new props to shell: `students`, `profile.timezone`, `completeLesson`, `requestLessonCancellation`, `withdrawLessonCancellationRequest` |
| `frontend/app/globals.css` | add `.teacher-week-*` rules; prune dead `.teacher-slot-filter*`, `.teacher-slot-legend*`, `.teacher-slot-list` ONLY after `grep` proves no usage (keep `.teacher-slot-row`, `-time`, `-badge` if still referenced) |
| `frontend/e2e/support/flows.ts` | `openTeacherSlot` body only (see "Exact helper code") |

Read-only (must not change): see Blast Radius guarded list. File-size rule (`implementation-standards.md`): soft 200 lines per TS/TSX file, split by responsibility; the TeacherLessons extraction reduces an already-oversized file.

## Public Contracts

- **No API, schema, bootstrap, or `SCHOOL_SCHEMA_VERSION` change.** Backend contract test untouched.
- **Component props** (internal): `TeacherBookingSlots` gains `students: TeacherStudent[]`, `timezone: string`, `onCompleteLesson`, `onRequestLessonCancellation`, `onWithdrawLessonCancellationRequest` (same signatures as `TeacherLessons` props). `TeacherCancelRequestModal({ lesson, onSubmit(id, CancelLessonRequestInput), onClose, onNotice })` owns reason/comment/attachment state and reads `onTheSpotHours` via `useSchool(performanceRules)`.
- **User-visible strings kept verbatim:** notice `"{time}–{endTime} opened for bookings. No approval needed."`; closure notices; `"Classroom {roomCode} is open. You can join {studentName}'s lesson in advance."`; "Booking slots" nav; input `aria-label="Booking slot date"`.
- **Pinned test selectors** (the contract for helper + new specs) are in "Pinned Markup & Selectors".
- **Library contracts:** `teacherWeek.ts` exports `weekStartOf(isoDate): string` (Monday), `shiftWeek(weekStart, n)`, `buildWeek({weekStart, closures, openedSlots, lessons, now}) -> { days: WeekDay[], totals: {open, booked} }`, `WeekCell { date, time, endTime, status: DaySlotStatus, kind: "open"|"booked"|"next-class"|"live"|"completed"|"pending"|"shift-off", past: boolean, lesson?: TeacherLesson, closure?, rejected: boolean }`. `teacherClassroom.ts` exports `classifyRoom(roomCode?) -> {type:"link",url}|{type:"code",code}|{type:"none"}` and `launchClassroom(room, deps?: {open(url): WindowProxy | null, writeText}) -> Promise<"opened"|"copied"|"failed"|"none">`. Kind derivation takes `now` as an argument and is applied outside the memoised day-slot composition so the 30 s tick re-derives only kind/past/next-class.

## Blast Radius

Risk class: UI-only, medium (one e2e support helper change). No auth/billing/schema/API surface; no `vc-security` scan needed (credits and cancellation remain behind existing services).

**Guarded - must be byte-identical (proven by diff gate G-GUARD):**
`frontend/app/lib/scheduling.ts`, `frontend/app/lib/student.ts`, `frontend/app/lib/school/**`, `frontend/app/components/student/**` (incl. `StudentModal.tsx`), `frontend/app/components/manager/**`, `frontend/app/components/admin/**`, every existing `frontend/e2e/**/*.spec.ts`, `backend/**`, `frontend/AGENTS.md`.

**Expected diff set (allow-list):** the 11 created (Touchpoints list, plus any `TeacherSlotInspector*.tsx` sub-files) + 5 modified files above plus nothing else (`frontend/app/lib/types.ts` is NOT touched; the lib types live in `teacherWeek.ts`).

Other consumers: only `TeacherDashboard.tsx` imports `TeacherBookingSlots`. Only `e2e/support/flows.ts` (`openTeacherSlot`) uses `.teacher-slot-row`/`.teacher-slot-time`. Real callers of `openTeacherSlot` are ONLY `frontend/e2e/api/booking.spec.ts` and `frontend/e2e/api/cancellation-refund.spec.ts`; `homework.spec.ts` does not call it and does not complete a lesson (optional regression run only).

## Pinned Markup & Selectors

All cells are `div`/`button`-free grid cells (`role="gridcell"`), so role-based button queries cannot collide with cells.

**Shell / nav:** `section.teacher-week-page`; heading "Booking slots" + "View lessons" button retained. Controls: `button[aria-label="Previous week"]`, `button[aria-label="Next week"]`, `button.teacher-week-today` (text "Today"), `input[type="date"][aria-label="Booking slot date"]` (jump-to-date; `onChange` sets `weekStart = weekStartOf(value)` and, if value is in the visible week, selects nothing), `[data-testid="week-range"]` (e.g. "30 Nov - 6 Dec 2026"), timezone badge `[data-testid="week-timezone"]`. Narrow-width day chips: `[data-testid="day-chip"][data-date]` (scroll that column into view).

**Grid:** `div[role="grid"][aria-label="Weekly schedule"][data-testid="teacher-week-grid"]` inside scroll container `.teacher-week-scroll` (bounded height, `overflow:auto`). Header row `role="row"`: corner cell = timezone badge; 7 `[role="columnheader"][data-testid="teacher-week-day-header"][data-date="YYYY-MM-DD"]` each with date badge and `<span data-testid="day-counts">N OPEN · N BOOKED</span>`; today's header gets class `is-today`. Row header per time: `[role="rowheader"][data-testid="teacher-week-time"]` text = start time (32 rows, "08:00" ... "23:30").
**Cell:** `[role="gridcell"][data-testid="teacher-week-cell"]` with attributes `data-date`, `data-time`, `data-end`, `data-status` (`open|booked|pending|closed`), `data-kind` (`open|booked|next-class|live|completed|pending|shift-off`), `data-past` (`true|false`), `aria-selected`, `tabIndex` (roving: 0 on active cell else -1), `aria-label` e.g. "Fri 4 Dec, 23:30 to 23:55, Shift off". Visible text per SPEC. Truncated names have `title`/`name` attributes. Keys: arrows move focus (Left/Right day, Up/Down slot), Enter/Space select, Home/End row bounds.
**Legend/totals:** `[data-testid="week-legend"]` containing "25-minute standardized 1:1 session length", "5-minute administrative grace interval"; `[data-testid="week-total-open"]`, `[data-testid="week-total-booked"]` (numbers only).
**Inspector:** `aside[data-testid="slot-inspector"][aria-label="Active slot inspector"]` with `data-date`, `data-time`, `data-status`, `data-kind`; banner text "ACTIVE SLOT"; status pill `[data-testid="inspector-status"]` (text LIVE/BOOKED/NEXT CLASS/OPEN/PENDING/DONE/SHIFT OFF; lock icon `aria-label="Shift off"`); `[data-testid="inspector-start"]` text "HH:MM" and `[data-testid="inspector-end"]` text "HH:MM" (no "to" prefix); "25-min 1-on-1 Dedicated Room". Empty (no selection) state: `[data-testid="inspector-empty"]`.
Buttons (all `type="button"` unless noted): "Open slot"; "Request closure" -> reveals `textarea[aria-label="Closure reason"]` + "Send for approval"; "Withdraw"; "Launch Classroom" (full width; `disabled` when not joinable, with adjacent text explaining why); "Mark Completed" -> inline form `form#inspector-complete-form` with `select[aria-label="Attendance"]`, `textarea[aria-label="Feedback"]`, `textarea[aria-label="Homework"]`, submit "Save report"; "Cancel" (`aria-label="Cancel lesson"`) -> opens `TeacherCancelRequestModal`. Past open/closed: no "Open slot" button; text "This slot is in the past and can no longer be opened for booking." (`[data-testid="inspector-past-note"]`).
Booked content: `[data-testid="inspector-student"]` (name + level badge + attendance), `[data-testid="inspector-plan"]` (unit + library materials, view/download only, reusing `data-testid="teacher-library-materials"` is NOT done here to avoid duplicate ids with TeacherLessons; use `inspector-materials`), `[data-testid="inspector-focus"]` read-only.
**Upcoming Today:** `[data-testid="upcoming-today"]`, items `[data-testid="upcoming-today-item"]` (24h time, student, "Join" button), empty `[data-testid="upcoming-today-empty"]` ("No more classes today.").
**Extracted modal DOM (verbatim):** `.student-modal`, `form#teacher-cancel-form`, `button[form="teacher-cancel-form"]` ("Send request", `danger-button`), comment textarea `minLength=10`, file input `accept="image/*,application/pdf"`, 1.5 MB cap, on-the-spot callout.

## Exact New `openTeacherSlot` Helper (replaces the body of `frontend/e2e/support/flows.ts` lines ~84-106; signature and return unchanged)

```ts
export async function openTeacherSlot(
  page: Page,
  date: string,
): Promise<{ time: string; endTime: string }> {
  await nav(page, "Booking slots");
  const dateInput = page.locator('input[aria-label="Booking slot date"]');
  await expect(dateInput).toBeVisible();
  await dateInput.fill(date);
  await dateInput.blur();

  const cell = page
    .locator(`[data-testid="teacher-week-cell"][data-date="${date}"][data-status="closed"][data-past="false"]`)
    .last();
  await expect(cell).toBeVisible();
  await cell.click();

  const inspector = page.locator('[data-testid="slot-inspector"]');
  const time = (await inspector.locator('[data-testid="inspector-start"]').innerText()).trim();
  const endTime = (await inspector.locator('[data-testid="inspector-end"]').innerText()).trim();

  await inspector.getByRole("button", { name: "Open slot", exact: true }).click();
  await expectNotice(page, /opened for bookings/i);
  return { time, endTime };
}
```

Semantics preserved: same last-closed-slot-of-the-day choice (keeps the morning free for seeded lessons), same return values, same notice regex. Scoping by `data-date` avoids the strict-mode and wrong-day hazards of a 7-day grid. `scrollIntoView` for off-screen cells is handled by Playwright's auto-scroll on `click()`. Additional guard: `data-past="false"` prevents picking an un-openable cell when `date` is today.

## Data Flow

1. `useTeacherWorkspace` state (`lessons`, `closedSlots`, `openedSlots`) -> shell props.
2. Shell holds `weekStart` (default `weekStartOf(todayISO())`), `selection {date,time}|null`, `now` (30 s tick).
3. `buildWeek` = 7 x `buildDaySlots({date, closures, openedSlots, lessons, includeClosed:true})`, memoised on `[weekStart, closedSlots, openedSlots, lessons]`; then a cheap pass with `now` adds `past`, `kind` (lesson id -> full `TeacherLesson`; `live` if status live or now inside window; `next-class` = earliest scheduled lesson with start >= now in the visible data; `completed` from lesson status), per-day counts and weekly totals.
4. Grid renders cells; click/key sets `selection`; inspector re-derives its cell from the live week model by `{date,time}` (so a completed/withdrawn state change re-renders without stale copies).
5. Actions call existing workspace callbacks; the store updates; step 1 re-flows. Notices go through `onNotice`.
6. Week change: clear `selection` unless its date is still within the new week. Jump-to-date: `weekStart = weekStartOf(value)`.
Failure modes: invalid/empty date input -> ignore (keep current week); service `{ok:false}` -> `onNotice(error)` and no state change; clipboard rejection -> `"failed"` outcome with a notice to copy manually; `open()` returns null (popup blocked) -> fall back to copy (a successful open never copies); selection whose lesson vanished -> inspector shows the cell's current state or empty state.

## Implementation Checklist

Each step ends with its own gate. Do not start step N+1 until step N's gate is green. Step 0 preconditions (all before any edit): (a) record `BASE=$(git rev-parse HEAD)` (expected 20f5fba); (b) ports 3000, 3100, 4000 free - a foreign process currently LISTENS on :3000, so the execute-agent must ASK THE USER before stopping any process and never kill it itself; (c) confirm `backend/.env` DATABASE_URL host is local (host only, never print secrets); never run mutating e2e against a remote DB; (d) Postgres on :5432 is up; (e) Playwright Chromium installed; (f) run `npm run e2e` once and record the pass/fail list as the baseline (known storage-quota flakes `cache-keys` / `no-demo-seed`, see `process/features/launch-readiness/backlog/e2e-api-cache-quota_NOTE_26-11-26.md` and the tests guide) so post-change failures can be compared; `npm run db:reset` is never a gate. Pre-step 0 (read-only): read `node_modules/next/dist/docs/` guidance relevant to client components (Next 16), `frontend/e2e/api/booking.spec.ts`, `cancellation-refund.spec.ts`, `homework.spec.ts`, `support/{api,preconditions,local-school,fixtures}.ts`.

### Step 1 - Pure libs + Vitest  (gate G1)
1. Create `frontend/app/lib/teacherWeek.ts` per Public Contracts (Monday start, 7 days, `bookingSlotTimes()` rows only, kind derivation, totals).
2. Create `frontend/app/lib/teacherClassroom.ts` (classify, launch with injectable deps (`open(url)` returns `WindowProxy | null`; real impl `const w = window.open(url, "_blank"); if (w) { w.opener = null; return "opened"; }` else copy + notice); protocol allow-list http/https; `javascript:`/`data:`/schemeless -> code).
3. Create `frontend/tests/teacher-week.test.ts`: week starts Monday for Sun/Mon/Wed inputs; 7 days x 32 rows ("08:00" first, "23:30" last); counts and totals; kind mapping for open/booked/next-class/live/completed/pending/shift-off; completed lesson is kind completed although `DaySlot.status==="booked"`; rejected closure stays open; past flag; memo-independence (same inputs, different `now` -> same day slots, different kind); cancelled lesson does not block.
4. Create `frontend/tests/teacher-classroom.test.ts`: https/http link; `javascript:alert(1)`, `data:`, `ftp:` -> code; "ABC-123" -> code; "zoom.us/j/1" -> code; empty/undefined -> none; `launchClassroom` calls injected `open(url)` and returns "opened" without touching the clipboard; the returned window has `opener` set to null (opener isolation); `open` returning null -> copy ("copied"); clipboard throws -> "failed".
Gate G1: `npm run test --workspace @lumina/frontend` (87 existing + new green), `npm run typecheck`, `npm run lint`.

### Step 2 - Extract cancel modal  (gate G2)
5. Create `TeacherCancelRequestModal.tsx` by moving the cancel `StudentModal` block (lines ~473-493 of `TeacherLessons.tsx`), `handleCancelAttachment`, `submitCancel`, and `cancelReason/cancelComment/cancelAttachment/cancelIsOnTheSpot` state verbatim. DOM, ids, copy, validation (comment >= 10, image/PDF, <= 1.5 MB), and on-the-spot logic stay identical.
6. Edit `TeacherLessons.tsx`: keep `cancelId` + `openCancel` (sets target only), render the new component with `lesson={cancelTarget}`, `onSubmit={onRequestLessonCancellation}`; remove the moved state/handlers and now-unused imports (`Image`, `TeacherLessonAttachment` only if unused elsewhere - check `attachmentPreview` first). Do not touch `joinLesson`, `button.lesson-card-main`, `.student-tab`, `teacher-library-materials`.
Gate G2: typecheck + lint + `npx playwright test --config playwright.config.ts e2e/api/cancellation-refund.spec.ts` (from `frontend/`; needs Postgres + backend env; ports 3000/4000 free).

### Step 3 - Grid, inspector, upcoming card, shell, CSS, wiring, helper  (gate G3)
7. Create `TeacherWeekGrid.tsx` (pinned markup, roving tabindex, keys, legend, day chips).
8. Create `TeacherSlotInspector.tsx` (banner, pill, times, booked panel, open/closed panel, inline closure textarea, inline complete form, Launch via `launchClassroom`, Cancel via the extracted modal, past note, empty state). Split into sub-files if >200 lines.
9. Create `TeacherUpcomingToday.tsx` (today's `scheduled`/`live` lessons, 24h time, student, "Join" -> `launchClassroom`, enabled only when `canJoinLesson`).
10. Rewrite `TeacherBookingSlots.tsx` as shell: heading, nav row, jump input, grid + inspector split pane, upcoming card, 30 s `now` tick, selection rules (D5), `scrollIntoView` of inspector only when off-screen at narrow widths. Remove the 4 summary cards and the filter/legend/list UI.
11. Edit `TeacherDashboard.tsx` to pass the new props (`students={state.students}`, `timezone={state.profile.timezone}`, `onCompleteLesson={workspace.completeLesson}`, `onRequestLessonCancellation={workspace.requestLessonCancellation}`, `onWithdrawLessonCancellationRequest={workspace.withdrawLessonCancellationRequest}`).
12. Edit `globals.css`: add `.teacher-week-*` block (grid `64px repeat(7, minmax(118px,1fr))`, sticky header + time column, split `minmax(0,7fr) minmax(300px,3fr)`, sticky inspector, stack <1000px, tokens per SPEC palette #EEF2FF/#4F46E5/#4338CA/#6366F1, emerald #A7F3D0/#6EE7B7, slate #F8FAFC/#F1F5F9, `font-variant-numeric: tabular-nums` on times/counts, focus-visible rings). Then `grep -rn "teacher-slot-\(filter\|legend\|list\)" frontend/app` and delete only rules with zero remaining usage.
13. Edit `frontend/e2e/support/flows.ts` `openTeacherSlot` to the exact helper above (nothing else in the file).
Gate G3: typecheck + lint + `frontend` tests + `npx playwright test --config playwright.config.ts e2e/api/booking.spec.ts e2e/api/cancellation-refund.spec.ts` (the only two callers of `openTeacherSlot`; first run unmodified specs against the new helper). Optional regression run: `e2e/api/homework.spec.ts` (does not call the helper).

### Step 4 - New Playwright specs + probes  (gate G4)
14. Create `e2e/support/teacher-week.ts`: selector constants from "Pinned Markup", `cellAt(page,date,time)`, seed helpers reusing `support/api.ts` (`openSlot`, `lessonAt`, `apiPost`) and the demo local-school fixture.
15. Create `e2e/api/teacher-weekly-schedule.spec.ts` covering AC1-3, 5-18 (see AC map); seed one slot of each state via API on a RUN-UNIQUE far-future week/time (random week offset 8-40 weeks ahead and random time from `bookingSlotTimes()` per run, so `lessons_active_teacher_date_time_uidx` never returns 409 on re-run); wrap each seeding test in `try/finally` mirroring `booking.spec.ts` (helpers `apiCall`, `bootstrap`, `creditBalance`, `lessonAt`, `setCreditBalance` from `../support/api`): record `creditBalance(adminToken, student.id)` first; the `finally` block runs in this exact order: (a) withdraw every request created, closure AND lesson-cancellation (from the Cancel scenario), via `POST /api/v1/requests/:id/withdraw` (admin allowed; only pending requests; run FIRST because withdraw re-inserts a missing slot opening); (b) cancel each created lesson via `apiCall(`/lessons/${id}`, {method:"PATCH", token: adminToken, body:{status:"cancelled"}})`; (c) delete each seeded slot opening via `DELETE /api/v1/bookings/slots/:id` (admin allowed; a 404 for an already-removed opening is tolerated); (d) restore credits with `setCreditBalance(adminToken, student.id, balanceBefore)`. Rationale: leftover openings would 409 a re-run on `slot_openings_teacher_date_time_idx`, and leftover active lessons on `lessons_active_teacher_date_time_uidx`; endpoint paths and permissions were verified against `backend/src/routes/requests.ts`, `bookings.ts` and the mount prefixes in `routes/index.ts`; use a far-future week except where "today" is required (AC2 today highlight, AC10 past slot, AC12 Upcoming Today use computed dates and skip-guards documented in-spec when the current time makes the scenario impossible, e.g. late-evening "today" has no future slots).
16. Create `e2e/demo/teacher-weekly-schedule.spec.ts` mirroring the same scenarios against the demo fixture (`playwright.demo.config.ts`, `testDir ./e2e/demo`, port 3100, run by `e2e:demo`).
17. Scenarios requiring care: 390px (`page.setViewportSize({width:390,height:844})`, select cell, assert inspector visible within viewport after selection, no clipped primary buttons); keyboard (focus cell, `ArrowRight`, `Enter`, assert `aria-selected="true"` and roving `tabindex`); clipboard (`context.grantPermissions(["clipboard-read","clipboard-write"])`, assert `navigator.clipboard.readText()` equals room code and "Classroom X is open" notice); new tab (`const popup = context.waitForEvent("page")` on Launch with an https roomCode <=40 chars, assert `popup.url()`, assert `popup.evaluate(() => window.opener)` is null, and assert the clipboard was NOT written (`navigator.clipboard.readText()` unchanged; "opened" path taken on a successful open)).
18. Agent-probe: capture screenshots at 1440x950 and 390x844 of grid with all kinds and inspector (AC4/AC17), plus tabular figure check (AC20); record judgments in the EXECUTE report.
Gate G4: `npx playwright test --config playwright.config.ts e2e/api/teacher-weekly-schedule.spec.ts` and `npx playwright test --config playwright.demo.config.ts e2e/demo/teacher-weekly-schedule.spec.ts` (from `frontend/`).

### Step 5 - Full gates  (gate G5)
19. `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/backend`, `npm run test --workspace @lumina/frontend`, `npm run build`, `git diff --check`.
20. `npm run e2e` (full API 33 + new + demo 6 + new; Postgres + backend env; ports 3000/3100/4000 free).
21. G-GUARD: `BASE=20f5fba` (HEAD on `developing`, recorded in Step 0 before any edit) so per-step commits do not hide earlier steps. From repo root (Git Bash): (a) `git diff --stat $BASE -- frontend/app/lib/scheduling.ts frontend/app/lib/student.ts frontend/app/lib/school frontend/app/components/student frontend/app/components/manager frontend/app/components/admin backend frontend/AGENTS.md frontend/e2e/api frontend/e2e/demo` must print nothing except the two NEW spec files; (b) `git diff --name-only $BASE -- frontend backend` plus `git ls-files --others --exclude-standard -- frontend backend` together must be a subset of the explicit allow-list: the 11 created files (`teacherWeek.ts`, `teacherClassroom.ts`, `TeacherWeekGrid.tsx`, `TeacherSlotInspector*.tsx`, `TeacherUpcomingToday.tsx`, `TeacherCancelRequestModal.tsx`, `tests/teacher-week.test.ts`, `tests/teacher-classroom.test.ts`, `e2e/api/teacher-weekly-schedule.spec.ts`, `e2e/demo/teacher-weekly-schedule.spec.ts`, `e2e/support/teacher-week.ts`) and the 5 modified files (`TeacherBookingSlots.tsx`, `TeacherLessons.tsx`, `TeacherDashboard.tsx`, `globals.css`, `e2e/support/flows.ts`); (c) `git diff --name-only $BASE -- 'frontend/e2e/**/*.spec.ts'` lists no pre-existing spec. Do not expect `git status --porcelain` to print nothing (new files and the untracked plan folder appear there).
NEVER use `npm run db:reset` as a gate.

## Acceptance Criteria -> Step -> Verification (SPEC ACs, bidirectional)

| AC | Step | proven by | strategy |
|---|---|---|---|
| 1 layout, label unchanged | 3, 4 | scenario "teacher weekly layout" (G4) | Fully-Automated |
| 2 header counts + today highlight | 1, 3, 4 | Vitest counts + scenario "weekday header counts" | Fully-Automated |
| 3 rows unchanged | 1, 4 | Vitest 32 rows 08:00-23:30 + Playwright first/last row | Fully-Automated |
| 4 distinct looks | 3, 4 | Playwright `data-kind` per state + screenshot probe | Hybrid |
| 5 select, no reload | 3, 4 | scenario "select slot updates inspector" (no navigation) | Fully-Automated |
| 6 booked inspector content | 3, 4 | scenario seeded booked lesson (API + demo) | Fully-Automated |
| 7 mark completed | 3, 4 | new complete-flow Playwright scenarios only (API + demo, G4), including that after a page reload the slot still shows Completed / "Evaluation Logged"; no existing Vitest test calls `completeLesson` (grep-verified on `frontend/tests/`), so none is cited; `homework.spec.ts` optional regression only | Hybrid |
| 8 open closed slot | 3 | `openTeacherSlot` via booking/cancellation-refund specs (G3) + new scenario | Fully-Automated |
| 9 closure request/withdraw | 3, 4 | scenario closure (API + demo) | Fully-Automated |
| 10 past slot not openable | 3, 4 | scenario past slot | Fully-Automated |
| 11 launch/join | 1, 3, 4 | Vitest classify/launch + new-tab and clipboard scenarios | Fully-Automated |
| 12 Upcoming Today | 3, 4 | scenario seeded today + empty | Fully-Automated |
| 13 Cancel flow | 2, 3, 4 | `cancellation-refund.spec.ts` (G2/G3) + inspector entry scenario | Fully-Automated |
| 14 legend + totals | 3, 4 | scenario totals == sum of headers | Fully-Automated |
| 15 week navigation | 1, 3, 4 | Vitest `shiftWeek` + scenario "week navigation" | Fully-Automated |
| 16 mode parity | 4 | same scenarios in API and demo suites | Fully-Automated |
| 17 narrow width | 3, 4 | 390px reachability scenario; polish via screenshot | Hybrid |
| 18 keyboard/a11y | 3, 4 | keyboard scenario with aria assertions | Fully-Automated |
| 19 nothing else changes | 5 | G5 + G-GUARD; existing specs unmodified, only support helper `openTeacherSlot` changed (user decision 01-12-26) | Fully-Automated |
| 20 tabular figures | 3, 4 | agent-probe screenshot judgment (justified residual: typography) | Agent-Probe |

No Known-Gap tiers are assigned to developed behaviour; the only residual is the visual-fidelity judgment inside AC4/AC17/AC20, covered by agent-probe, not by Known-Gap.

## Verification Evidence

| Gate / Scenario | Strategy | Proves SPEC criterion |
|---|---|---|
| G1 `npm run test --workspace @lumina/frontend` (+typecheck, lint) | Fully-Automated | AC2, 3, 11, 15 |
| G2 `cancellation-refund.spec.ts` after extraction | Hybrid (needs Postgres + backend env) | AC13 |
| G3 `booking.spec.ts`, `cancellation-refund.spec.ts` with new helper (homework.spec optional regression) | Hybrid | AC8, 13, 19 |
| G4 complete-flow scenarios (API + demo), incl. Completed / "Evaluation Logged" persisting after page reload | Hybrid | AC7 |
| G4 API spec `teacher-weekly-schedule.spec.ts` | Hybrid | AC1-3, 5-18 |
| G4 demo spec `teacher-weekly-schedule.spec.ts` | Hybrid (precondition: Chromium installed, :3100 free; no DB) | AC16 plus parity of AC1-18 |
| Screenshots 1440 + 390 | Agent-Probe | AC4, 17, 20 |
| G5 typecheck, lint, backend + frontend Vitest, build, `git diff --check` | Fully-Automated | AC19 |
| G5 `npm run e2e` (full) | Hybrid | AC16, 19 |
| G-GUARD diff checks | Fully-Automated | AC19 |

Commands run from repo root unless a `frontend/` cwd is stated. Playwright invocation confirmed from `frontend/package.json` (`e2e:api`, `e2e:demo`) and the two configs (`testDir ./e2e/api` port 3000; `testDir ./e2e/demo` port 3100; the config spawns backend and `node e2e/serve.mjs`; `workers: 1`).

TDD stubs (red-first for Step 1, consumed by EXECUTE): "should start the week on Monday", "should build 7 days of 32 slots", "should derive completed kind from lesson status", "should derive next-class as earliest upcoming scheduled lesson", "should classify only http(s) URLs as links", "should fall back to copy when the opener returns no window", "should null the opener on the opened window".

## Phase Completion Rules

- A step is `CODE DONE` when its files are written; it is `VERIFIED` only when its own gate (G1-G5) is green with command output recorded in the EXECUTE report.
- The plan is complete only when G5 and G-GUARD pass; code-only completion is never marked VERIFIED.
- A failing gate keeps the step open (fix in blast radius, re-run); out-of-scope fixes become a backlog note, never silently absorbed.

## Risk Assessment

### Risk Predictions (pre-implementation debate, plan-agent inline)

| # | Risk | Likelihood / Impact | Mitigation |
|---|---|---|---|
| R1 | Helper strict-mode break: 7 days of cells match old/new selectors; `getByRole("button",{name:"Open slot"})` substring-matches "Open Slot" text | M / H | Cells are `role=gridcell` not buttons; helper scopes by `data-date`, `data-status`, `data-past` and by inspector, uses `exact:true`; G3 runs all three callers before new specs |
| R2 | TeacherLessons extraction regression (cancel flow, on-the-spot points) | M / H | Verbatim move; gate G2 immediately; untouched `joinLesson` and tested selectors; reviewer diff must show only deletions + one component call |
| R3 | 390px unusable (7 columns x 118px) | M / M | Bounded horizontal scroll, sticky time column, day chips that scroll columns into view, inspector stacks below and `scrollIntoView` when off-screen; AC17 scenario + probe |
| R4 | roomCode 40-char cap: long link truncated/invalid, cannot be opened | M / L | Classify via `new URL()`; non-parsing values are treated as codes (copy), never opened; inspector shows the raw stored value with `title`; unit-tested; document that links >40 chars are not storable (existing limit) |
| R5 | Wall-clock flakiness (past/today/next-class) | M / M | Pure libs take `now`; Playwright specs seed far-future weeks, and computed-today scenarios carry explicit guards; no sleeps |
| R6 | Memo recompute on every 30 s tick causes jank | L / L | Memo excludes `now`; kind pass is O(7x32) |
| R7 | Dead-CSS pruning removes a class still used by another role | L / M | `grep -rn` over `frontend/app` before each deletion; keep when any usage remains |
| R8 | Demo vs API divergence in seeding for specs | M / M | Shared selector module; demo seeded via `local-school.ts` fixture; run both suites at G4 |
| R9 | Popup blocker / clipboard permission in CI; the `noopener` feature returns null even on success (would always copy) | M / L | Injectable `open(url)` uses plain `window.open(url,"_blank")` and sets `w.opener = null` on success; null falls back to copy; Vitest covers opener-nulled and null->copy; Referer leak accepted (same-school origin); grant clipboard permissions in-spec |

### Highest-risk checklist items (vc-scenario edge cases, folded in)

- Step 2: verify cancellation with no attachment is blocked, comment of 9 chars blocked, 1.6 MB file rejected, and on-the-spot callout appears when `< onTheSpotHours`.
- Step 3 / `openTeacherSlot`: date input set to a Sunday (week boundary), to today (past slots excluded), and to a far-future date; selecting a cell then changing week clears or keeps selection per D5.
- Step 4: completed lesson inspector after reload (state from store/bootstrap) still shows "Evaluation Logged".

## Failure Modes and Rollback

- Rollback: all changes are in git; revert the commit(s). Frontend-only, no migration, no data change, no env change. Because step 2 and step 3 are separate commits (recommended), the extraction can stay if the redesign is reverted.
- If G3 fails because specs are brittle against the helper: fix only `openTeacherSlot` (allowed); never edit a spec file; if impossible, STOP and return to PLAN.
- If a guarded path shows a diff: revert that path and re-plan.

## Test Infra Improvement Notes

- New additive `e2e/support/teacher-week.ts` centralises week-grid selectors and seeding for API + demo; consider reusing it for future teacher-page specs.
- Frontend has no component-test runner (jsdom); grid logic is therefore pushed into pure libs so Vitest (node env) covers it. A jsdom/RTL runner would let AC4/AC18 be asserted without a browser (candidate follow-up).
- Pure-lib time tests rely on injected `now`; keep that convention.

## Dependencies

None new (no npm packages). Preconditions (Step 0 checklist): local Postgres on :5432 and backend env with a LOCAL DATABASE_URL host for hybrid gates; ports 3000/3100/4000 free (foreign listener on :3000 now - ask the user, never kill it); Chromium installed; pre-change `npm run e2e` baseline recorded; `npm run db:reset` never a gate; Docker not required.

## Resume and Execution Handoff

1. **Selected plan file:** `process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md`
2. **Last completed phase/step:** PLAN written; no source changed.
3. **Validate-contract status:** written, Gate: PASS (01-12-26, outer-pvl, after 2 supplement cycles); see the Validate Contract section.
4. **Supporting context loaded:** `process/context/all-context.md`, `tests/all-tests.md`, SPEC (same folder), `frontend/e2e/support/flows.ts`, `TeacherBookingSlots.tsx`, `TeacherLessons.tsx`, `TeacherDashboard.tsx`, `scheduling.ts`, both Playwright configs. Execute-agent must also read `process/context/uxui/all-uxui.md` (+ `app-shell-and-roles.md`, `school-data-layer.md`, `styling-tailwind4.md`), `process/development-protocols/implementation-standards.md`, and the bundled Next 16 docs before writing code.
5. **Next step for a fresh agent:** after VALIDATE PASS, start Step 1 (libs + Vitest red-first), proceed strictly in step order, run each gate, commit per step on `developing` (process commits separate from code commits). Backlog: Prep Buffer note `process/features/lessons-scheduling/backlog/teacher-prep-buffer_NOTE_01-12-26.md`.

Plan validator: `node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs <plan-path>`.

## Supplement Log

- Cycle 1 (01-12-26, PVL-supplement): 6 gaps addressed - (1) D6/R9/Step 1 task 2/Library contract/Vitest/new-tab scenario: injectable `open(url)` with `w.opener = null`, Referer trade-off documented; (2) real `openTeacherSlot` callers are booking + cancellation-refund specs only (Blast Radius, G3, AC7/AC8, Verification Evidence); (3) Step 4 task 15 run-unique seeding + try/finally cleanup; (4) G-GUARD `BASE=20f5fba`, allow-list, count 11; (5) Step 0 preconditions + Dependencies; (6) G4 demo row relabelled Hybrid.

- Cycle 2 (01-12-26, PVL-supplement): 2 gaps addressed - N1: AC7 no longer cites nonexistent Vitest `completeLesson` tests (AC table row 7 and Verification Evidence), proven by new API + demo complete-flow Playwright scenarios only (Hybrid) incl. persistence after reload; N2: Step 4 task 15 `finally` order is now withdraw all requests, cancel lessons, delete seeded slot openings, restore credits, naming both unique indexes; paths verified (`POST /requests/:id/withdraw`, `DELETE /bookings/slots/:id`, no deviation).

## Validate Contract

Status: PASS
Date: 01-12-26
date: 2026-12-01
generated-by: outer-pvl
supersedes: 2026-12-01 (outer-pvl) — PVL cycle 3 validation (after supplement cycle 2) has current evidence; the cycle-1 CONDITIONAL contract is replaced

Parallel strategy: sequential
Rationale: 1/7 signals (S7 only: 16 files in blast radius). Five strictly ordered steps, each gated; later steps edit files created by earlier ones. EXECUTE = one opus vc-execute-agent; EVL = one sonnet vc-tester; fix agents only on a failing gate. This re-validation was a targeted check of the cycle-2 supplement against real code, so it ran sequentially (no fan-out needed).

Cycle-2 gap verification (checked against the plan text AND real code):
- N1 (AC7 evidence): RESOLVED. AC table row 7 and Verification Evidence row "G4 complete-flow scenarios" both say Hybrid, proven by the new API + demo complete-flow scenarios incl. persistence after reload. `grep -rln completeLesson frontend/tests frontend/e2e` returns nothing, so no unit test is cited and none is claimed.
- N2 (API-spec cleanup): RESOLVED. Step 4 task 15 `finally` order is: withdraw requests (`POST /api/v1/requests/:id/withdraw`) -> `PATCH /lessons/:id {status:"cancelled"}` -> `DELETE /api/v1/bookings/slots/:id` (404 tolerated) -> `setCreditBalance(adminToken, student.id, balanceBefore)`. Verified in code: `requests.ts:316` withdraw allows admin/manager/teacher, pending only, deletes the request and re-inserts a missing slot opening for slot-closure (so it must run first); `bookings.ts:138` DELETE `/slots/:id` allows admin, 404 when already gone; `lessons.ts:380` PATCH allows admin and the schema accepts `cancelled` (no refund, so the credit restore is required); mounts `/requests`, `/bookings`, `/lessons` confirmed in `routes/index.ts`. Both indexes named in the rationale (`slot_openings_teacher_date_time_idx`, `lessons_active_teacher_date_time_uidx`). Helpers `apiCall`, `setCreditBalance`, `creditBalance`, `openSlot`, `lessonAt`, `bootstrap` all exist in `frontend/e2e/support/api.ts`.
- Regression sweep: Touchpoints = 11 created + 5 modified = 16 (matches the G-GUARD allow-list and the Blast Radius text); real `openTeacherSlot` callers = `booking.spec.ts:38`, `cancellation-refund.spec.ts:37` only (grep); new helper selectors match the Pinned Markup (`data-testid="teacher-week-cell"`, `data-date`, `data-status="closed"`, `data-past`, `inspector-start`, `inspector-end`, "Open slot" with `exact:true`); the old helper body (flows.ts lines 84-106) is the one being replaced; `.teacher-slot-badge` (TeacherLessons.tsx:367) stays; HEAD is `20f5fba` (= `BASE`); the AC table has 20 ACs, each mapped to a step and a gate; `validate-plan-artifact.mjs`: 0 failures, 0 warnings. No new inconsistency introduced by the supplement.

Test gates (C3 5-column table; legacy line form follows):

| criterion id | behavior | strategy | proving test | gap-resolution |
|---|---|---|---|---|
| AC2,3,11,15 (logic) | Monday week, 7x32 rows, counts/totals, kind mapping, shiftWeek, classroom link/code classification, launch outcomes incl. opener nulled and null->copy | Fully-Automated | `npm run test --workspace @lumina/frontend` (new `tests/teacher-week.test.ts`, `tests/teacher-classroom.test.ts`; 87 existing stay green) | B |
| all (static) | types, lint | Fully-Automated | `npm run typecheck` ; `npm run lint` | A |
| AC13 | extracted cancel modal keeps the cancellation flow, evidence and refund | Hybrid | `cd frontend && npx playwright test --config playwright.config.ts e2e/api/cancellation-refund.spec.ts` (precondition: local Postgres, backend env, :3000 and :4000 free of foreign processes) | A |
| AC8,13,19 | new `openTeacherSlot` drives the new grid for its 2 real callers | Hybrid | `cd frontend && npx playwright test --config playwright.config.ts e2e/api/booking.spec.ts e2e/api/cancellation-refund.spec.ts` (plus `e2e/api/homework.spec.ts` as a plain regression run; it does not call the helper) | A |
| AC1-3,5-18 | weekly layout, header counts, rows, select/no reload, booked/open/closure/past/launch/upcoming/cancel/legend/totals/week-nav/390px/keyboard (API mode) | Hybrid | `cd frontend && npx playwright test --config playwright.config.ts e2e/api/teacher-weekly-schedule.spec.ts` (same preconditions) | B |
| AC7 | inline "Mark Completed" form calls `completeLesson`; completed lesson shows DONE / "Evaluation Logged" (also after reload) | Hybrid | the new complete-flow scenarios in the API and demo specs (same two G4 commands). No existing Vitest test calls `completeLesson` (grep-verified), so none is cited | B |
| AC16 + parity AC1-18 | same scenarios in demo mode | Hybrid | `cd frontend && npx playwright test --config playwright.demo.config.ts e2e/demo/teacher-weekly-schedule.spec.ts` (precondition: Chromium installed, :3100 free; no DB) | B |
| AC4,17,20 | visual distinctness of 7 kinds, 390px polish, tabular figures | Agent-Probe | screenshots at 1440x950 and 390x844 of a grid showing all kinds + inspector; agent judges against the SPEC palette; recorded in the EXECUTE report | B |
| AC19 | nothing else changes; whole suite green | Fully-Automated | `npm run typecheck`; `npm run lint`; `npm run test --workspace @lumina/backend`; `npm run test --workspace @lumina/frontend`; `npm run build`; `git diff --check` | A |
| AC16,19 | full parity suite (33 API + 6 demo + 2 new) | Hybrid | `npm run e2e` (compare against the Step-0 baseline; known quota failures only if present in baseline) | A |
| AC19 (guard) | guarded paths byte-identical; diff within allow-list | Fully-Automated | G-GUARD, plan Step 5 task 21 (`BASE=20f5fba`; `git diff --stat $BASE -- <guarded paths>` prints nothing; changed + untracked files subset of the 16-file allow-list; no pre-existing `*.spec.ts` changed) | B |

gap-resolution legend: A proven now; B gate added by this plan's checklist; C deferred; D backlog stub (named residual).

C-4 reconciliation: Known-Gap is never a strategy; residuals are listed only as named rows under "What This Coverage Does NOT Prove". No developed behavior rests on Known-Gap alone (vacuous-green ban satisfied): every behavior has a Fully-Automated, Hybrid or Agent-Probe gate.

Failing stubs (Fully-Automated Vitest row, red-first for Step 1):
```
test("should start the week on Monday", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should start the week on Monday") })
test("should build 7 days of 32 slots", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should build 7 days of 32 slots") })
test("should derive completed kind from lesson status", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should derive completed kind from lesson status") })
test("should derive next-class as earliest upcoming scheduled lesson", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should derive next-class as earliest upcoming scheduled lesson") })
test("should classify only http(s) URLs as links", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should classify only http(s) URLs as links") })
test("should fall back to copy when the opener returns no window", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should fall back to copy when the opener returns no window") })
test("should null the opener on the opened window", () => { throw new Error("NOT IMPLEMENTED — TDD stub: should null the opener on the opened window") })
```

Legacy line form:
- libs: [Fully-automated: `npm run test --workspace @lumina/frontend`]
- static: [Fully-automated: `npm run typecheck` ; `npm run lint` ; `npm run build` ; `git diff --check`]
- extraction + helper: [hybrid: `cd frontend && npx playwright test --config playwright.config.ts e2e/api/cancellation-refund.spec.ts e2e/api/booking.spec.ts` + local Postgres + backend env]
- new specs: [hybrid: API spec + demo spec commands above]
- visuals: [agent-probe: screenshots 1440 and 390]
- regression: [hybrid: `npm run e2e`]

Dimension findings:
- Infra fit: PASS — all paths, ports, configs, commands and e2e helpers verified real; at validation time :3000, :3100, :4000 showed no listener and Postgres is up on :5432 (re-check before every Playwright run; never kill a user process; the local-DB host check stays an execute precondition).
- Test coverage: PASS — N1 and N2 fixed in the plan; every developed behavior has a Fully-Automated, Hybrid or Agent-Probe gate; residuals are named below.
- Breaking changes: PASS — no API/schema/bootstrap change; the only importer of `TeacherBookingSlots` is `TeacherDashboard`; `.teacher-slot-badge` kept; helper return shape preserved.
- Security surface: PASS — http/https allow-list via `new URL`; opener isolation via `w.opener = null` with null -> copy; Referer trade-off documented; no auth/billing/schema surface.
- Section 1 feasibility (libs + Vitest): PASS — `buildDaySlots`, `isSlotInPast`, `canJoinLesson`, `bookingSlotTimes` signatures match; D6 contract implementable (E4).
- Section 2 feasibility (cancel modal): PASS — verbatim extraction, G2 gate immediately after.
- Section 3 feasibility (grid, inspector, shell, CSS, helper): PASS — helper selectors consistent with the Pinned Markup; E5-E9 apply.
- Section 4 feasibility (specs + probes): PASS — cleanup order verified against `requests.ts`, `bookings.ts`, `lessons.ts`; E10, E14-E16 apply.
- Section 5 feasibility (full gates + G-GUARD): PASS — `BASE`, allow-list and counts verified.

Open gaps: none.

What This Coverage Does NOT Prove:
- Vitest gate: does not prove browser behavior of `window.open`, clipboard permission prompts, or real popup-blocker behavior (the injected opener is simulated); does not prove `completeLesson` (no unit test exists; AC7 rests on the Playwright complete-flow scenarios).
- Hybrid API/demo Playwright gates: wall-clock-dependent kinds (`live`, `next-class`, today's Upcoming list, past cells for "today") may be guard-skipped late in the day, and `next-class` is derived from the teacher's whole lesson set, so a far-future seeded week may never show it; they are then proven only by Vitest with injected `now`.
- Playwright gates: do not prove colour fidelity, spacing, truncation beauty, or tabular figures (AC4/AC17/AC20 rest on agent-probe judgment).
- `cancellation-refund.spec.ts`: proves the manager-approved refund path, not the new inspector entry point (covered only by the new scenario).
- `npm run e2e`: on a dev DB whose bootstrap exceeds the browser storage quota, `cache-keys` and `no-demo-seed` can fail for environmental reasons (see `process/features/launch-readiness/backlog/e2e-api-cache-quota_NOTE_26-11-26.md`); that does not prove or disprove this change.
- G-GUARD: proves paths unchanged, not behavior of student/manager/admin pages (those rely on the full e2e run and unchanged files).
- Cross-origin `w.opener = null` timing is not proven by any gate (the Playwright scenario uses a same-origin URL by design).
- API-spec cleanup: proves a re-run does not 409, not that the dev DB is free of other residue; credits are restored by an adjustment entry, so the ledger keeps one extra `adjustment` row per run.

Plan updates applied: none in this pass beyond refreshing the plan status lines from "validate-contract pending" to "validate-contract PASS". The cycle-2 supplement (N1, N2) was already applied by vc-plan-agent and is verified above.

Execute-agent instructions:
- E1 (Step 0): record `BASE=$(git rev-parse HEAD)` (expected 20f5fba; G-GUARD uses the literal `20f5fba`) and use it in every guard command. Before any Playwright run confirm ports 3000, 3100, 4000 are free; if a foreign process is listening, ask the user to stop it, never kill it yourself. Never run `npm run db:reset`, `db:push`, or truncate anything. Local-DB check: the privacy hook blocks reading `backend/.env`; do not work around it. Either ask the user to approve a host-only read or to confirm the `DATABASE_URL` host is local (a listener on :5432 alone does not prove it). Never print credentials.
- E2 (Step 0): run `npm run e2e` once before any edit and record the pass/fail list as the baseline.
- E3 (Step 2): compute `cancelIsOnTheSpot` inside `TeacherCancelRequestModal` at mount (lazy `useState` using `slotStartDate`, `Date.now()` and `onTheSpotHours` from `useSchool(performanceRules)`); mount it only while a target exists (key by lesson id) so reason/comment/attachment reset on every open. Keep the `Image` and `TeacherLessonAttachment` imports in `TeacherLessons.tsx` (`attachmentPreview` still uses them); remove only imports that become unused. The reviewer diff must show deletions plus one component call.
- E4 (Step 1/3, D6): the opener nulling lives in `launchClassroom` and is applied to whatever `deps.open(url)` returns (so Vitest can pass a fake window and assert `opener === null`). Default dep: `(url) => window.open(url, "_blank")`. Wrap `w.opener = null` in `try/catch` and still return "opened" if it throws (the window did open). Never pass `noopener` as a window feature. Null return -> copy fallback; a successful open never writes the clipboard.
- E5 (Step 3): wrap `role="gridcell"` cells in `role="row"` elements (use `display: contents` in CSS), give the lock icon a `<span role="img" aria-label="Shift off">` wrapper (the `Icon` svg is `aria-hidden`), and keep `aria-selected` only on gridcells.
- E6 (Step 3): clear/retain `selection` inside event handlers, not in effects (React 19 lint rule on setState in effects); keep the 30 s `now` tick pattern from the current file.
- E7 (Step 3): the inspector must tolerate `lesson.studentId` being undefined or absent from `state.students` (fall back to lesson fields: `studentName`, `studentInitials`, `studentColor`); do not display the roster `attendance` percent as "attendance status" without a label.
- E8 (Step 3): keep `.teacher-slot-badge` and its `.pending` rule (used by `TeacherLessons.tsx`); prune only `.teacher-slot-filter*`, `.teacher-slot-legend*`, `.teacher-slot-list` after the grep, including the matching lines inside the 900px and 620px media blocks.
- E9 (Step 3, helper): callers use only `slot.time` as bare `HH:MM`; ensure `inspector-start` / `inspector-end` text is exactly `HH:MM` with no prefix or CSS-generated text. Playwright auto-scroll can be blocked by the sticky header/time column; if the click is intercepted, add `scroll-padding` rather than editing specs.
- E10 (Step 4): the new-tab scenario uses a same-origin URL (the app's own base URL, <= 40 chars) or `context.route`, never the public internet. To prove "clipboard NOT written", first write a sentinel with `navigator.clipboard.writeText("sentinel")` (permissions granted), launch, then assert `readText()` still equals the sentinel. The demo spec seeds via `page.addInitScript` on `lumina-school:v1` using `createSeedSchool()` with extra lessons/openings dated through `isoDaysFromNow`.
- E11 (Step 5): G-GUARD (Git Bash) exactly as plan task 21; `git diff --name-only $BASE -- 'frontend/e2e/**/*.spec.ts'` lists no pre-existing spec.
- E12 (all steps): never edit an existing `*.spec.ts`; if the helper cannot satisfy a caller, stop and return to PLAN. Out-of-scope fixes become backlog notes in `process/features/lessons-scheduling/backlog/`.
- E13 (Step 4): AC7 is proven only by the new API + demo complete-flow scenarios (no unit test calls `completeLesson`); include the post-reload "Evaluation Logged" assertion.
- E14 (Step 4): implement the `finally` exactly as plan task 15 (now in the plan): withdraw all requests created (closure and lesson-cancellation) -> `PATCH` lessons cancelled -> `DELETE /bookings/slots/:id` for seeded openings (tolerate 404) -> `setCreditBalance(...balanceBefore)`. `PATCH /lessons/:id` cancelled does NOT refund, so `setCreditBalance` is the credit restore.
- E15 (Step 1/4): derive `next-class` from the teacher's whole lesson set (global earliest scheduled lesson with start >= now; read "in the visible data" in Data Flow step 3 as "in the `lessons` prop", not "in the displayed week"); a far-future seeded week therefore usually has no next-class cell. The Playwright `next-class` assertion must either use the near-term week that actually holds that lesson (with a documented skip-guard) or be left to Vitest with an injected `now`.
- E16 (Step 4): `POST /lessons` (admin token, with `teacherId`/`studentId`) debits one credit and rejects when balance < 1: record `creditBalance` first and top up through `setCreditBalance` inside the test if a spec needs more than one lesson.
- E17 (tier labels): the AC table's "Fully-Automated" strategy column means "asserted by an automated test"; where that test is a Playwright scenario needing Postgres or a browser, the authoritative tier is the Hybrid one in this contract's Test gates table. Record the contract tier in the EXECUTE report.

High-risk pack: required: no (UI-only; credits and cancellation stay behind existing services; no auth, billing, schema, public API, or deploy surface changed).

Backlog artifacts to create during durable capture: none beyond the existing `teacher-prep-buffer_NOTE_01-12-26.md`; optional note if jsdom/RTL component testing is pursued (the plan already lists it as a candidate follow-up).

EXECUTE strategy recommendation (vc-agent-strategy-compare): score 1/7 (S7). Recommended: Sequential. Agents: 1 opus vc-execute-agent (steps 1-5 in order) + 1 sonnet vc-tester for the EVL confirmation run + on-demand fix agents only for a failing gate (opus if they edit code). Alternatives: parallel subagents (not recommended: steps share files and gates are ordered), workflow (no unknown item count), agent team (no mid-run coordination need; cost not justified). Cost guard not triggered (3 agents typical).

Gate: PASS
Accepted by: n/a — Gate PASS (no CONCERNs or FAILs to accept); PVL cycles run: 2 supplement cycles (see results.tsv)

## Autonomous Goal Block

SESSION GOAL: Teacher "Booking slots" page becomes a weekly split-pane grid + Active Slot Inspector (frontend only, 20 SPEC ACs)
Charter + umbrella plan: N/A — single plan (process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md; SPEC in the same folder)
Autonomy: proceed through steps 1-5 in order without approval pauses (feedback_autonomous_phase_execution.md); subagent delegation stays mandatory (execute-agent edits, vc-tester runs the EVL gates); the orchestrator never edits source or runs gate commands itself.
Hard stop conditions / safety constraints:
- Never run `npm run db:reset`, `db:push`, or truncate; never run mutating e2e against a non-local database (confirm the host without reading secrets; ask the user).
- Never edit an existing `*.spec.ts`; only `frontend/e2e/support/flows.ts` `openTeacherSlot` body plus new files may change in e2e.
- Guarded paths must stay byte-identical (scheduling.ts, student.ts, lib/school/**, student/manager/admin components, backend/**, frontend/AGENTS.md); a diff there means revert and re-plan.
- Do not stop or kill a user process on ports 3000/3100/4000; ask first if any is occupied.
- No backend, schema, API, or SCHOOL_SCHEMA_VERSION change; no commit or push unless asked (commits go on `developing`).
Next phase: EXECUTE: process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md (validate-contract Gate: PASS, 01-12-26)
Validate contract: inline in the plan file (## Validate Contract)
Execute start: fully-auto: `npm run test --workspace @lumina/frontend` + `npm run typecheck` + `npm run lint` | e2e: `cd frontend && npx playwright test --config playwright.config.ts e2e/api/cancellation-refund.spec.ts` then `...e2e/api/booking.spec.ts` | probe: screenshots at 1440x950 and 390x844 | high-risk pack: no

## Execution Log (EXECUTE, 01-12-26)

DB safety override (user, EXECUTE start): `backend/.env` may point at a remote Supabase DB, so no command touching the backend DB was run (no `npm run e2e`, no API-config Playwright, no smoke, no `db:*`). DB-backed gates are DEFERRED, not passed.

| Step | Status | Gate result |
|---|---|---|
| 0 | done (partial) | BASE=20f5fba confirmed; :3000/:3100/:4000 free, :5432 listening; Chromium 1255 present. DB-host check and `npm run e2e` baseline DEFERRED (override). |
| 1 libs + Vitest | VERIFIED | red confirmed (modules missing) -> green; frontend Vitest 110/110 (87 + 23 new); typecheck, lint clean |
| 2 cancel modal extraction | CODE DONE | typecheck + lint clean; moved form JSX diffed byte-identical (only `setCancelId(null)`->`onClose`, prop->`onSubmit`, null guard dropped); `cancellation-refund.spec.ts` DEFERRED |
| 3 grid/inspector/shell/CSS/helper | CODE DONE | typecheck, lint, Vitest green; demo `openTeacherSlot` scenario green; `booking.spec.ts` + `cancellation-refund.spec.ts` DEFERRED |
| 4 specs + probes | demo VERIFIED / API DEFERRED | demo spec 17/17 green; API spec written (15 tests, `--list` parses), not run; probe screenshots captured |
| 5 full gates | VERIFIED except e2e | typecheck, lint, backend Vitest 131/131, frontend 110/110, build, `git diff --check` all exit 0; full demo suite 23/23; G-GUARD pass; `npm run e2e` DEFERRED |

Deviations (all within blast radius):
- Inspector split into `TeacherSlotInspectorBooked.tsx` + `TeacherSlotInspectorOpen.tsx` (explicitly allowed).
- `teacherWeek.ts` additionally exports `buildWeekSlots`, `deriveWeek`, `weekDates`, `formatWeekRange`; `WeekDay` carries `isToday`. `teacherClassroom.ts` adds `classroomNotice()` (shared notice text). Additive only.
- `classifyRoom` returns the normalised `URL.href`.
- API spec seeds once in `beforeAll` of a serial describe and runs the cleanup in `afterAll` (exact E14 order: withdraw -> cancel lessons -> delete openings -> restore credits) instead of per-test `try/finally`.
- Upcoming Today lists today's scheduled/live lessons that have not ended (matches the "No more classes today." empty state).
- Closure reason textarea starts empty (old modal pre-filled "Medical appointment").
- Probe fix: grid `min-width: max-content` widened columns past 118px; replaced by `min-width: calc(64px + 7 * 118px); width: 100%`. SELECT pill moved to bottom-right (overlapped the NEXT CLASS badge).
- Old `.teacher-slot-row/-time/-copy/-actions/-panel/-toolbar` rules are now unused but kept (E8 limits pruning to filter/legend/list); `.teacher-slot-nav` and `.teacher-slot-date` are reused by the new toolbar.

Agent-probe screenshots (this folder): `probe-1440-seeded-week.png`, `probe-1440-current-week.png`, `probe-390-grid.png`, `probe-390-inspector.png`.

### Supplement 1 (layout polish, 01-12-26, user-approved after the 1440px review)

- Fit 7 days at 1440x950: grid column minimum 118px -> 96px (`globals.css` `.teacher-week-grid`); day-count line now wraps centred instead of `nowrap` (it overflowed the last column by 4px). Measured: scroll container scrollWidth 781 = clientWidth 781 at 1440 (no horizontal scroll); 390px still scrolls horizontally (736 > 294), inspector reachable.
- Short timezone badge: new pure `timezoneLabel()` in `teacherWeek.ts` ("Asia/Singapore (UTC+8)" -> "UTC+8"; else IANA city; else raw; empty -> "Local time"); full string kept in `title` and `aria-label`.
- Auto-scroll on open / week change: new pure `initialScrollRow(week, now)` in `teacherWeek.ts` (today's current-time or next row; else first non-shift-off row; else 08:00); `TeacherWeekGrid.tsx` sets only the grid container's `scrollTop` in an effect keyed on the week start (no focus, no page scroll; the 30s tick and selection do not re-scroll — probe confirmed scrollTop unchanged after a selection, window.scrollY 0). Scroll container gains `data-testid="teacher-week-scroll"` (additive).
- Gates: typecheck, lint, frontend Vitest 115/115 (+5), build, `git diff --check`, demo Playwright 23/23 — all exit 0. Probes re-captured (same four filenames). Demo spec needed no change (it does not assert the timezone text or scroll position).

### Supplement 2 (approved-closure marker), 01-12-26

- User ask: a slot closed by a manager-approved closure request must look different from a default Shift Off on the teacher side.
- `teacherWeek.ts`: new `WeekCellKind` `"closed-approved"` (status `closed` + `closure.status === "approved"`); `data-status` stays `closed`; counts/totals unchanged; `initialScrollRow` treats it like shift-off (unchanged scroll semantics).
- `TeacherWeekGrid.tsx`: solid slate card with lock + "CLOSED" badge, check + "Approved" (title "Closed · Approved by manager"), truncated reason (full in `title`, `data-testid="closure-reason"`), `role="img"` "Closed (approved)"; legend entry "Closed (approved)". `globals.css`: `.kind-closed-approved` + legend swatch.
- Inspector: pill "CLOSED" with lock; callout `inspector-closure-approved` "Closed — approved by manager", reason, "Approved {reviewedAt}". Action stays "Open slot" (service `openSlot` removes any closure record, pending or approved — valid). Approver name not shown: `reviewedBy` is a user id, no name on the record.
- Rejected closure: already shown (grid "Closure declined"; inspector "Closure request declined" callout) — no change.
- Helper implication: `openTeacherSlot` (flows.ts, untouched) still filters `data-status="closed"` and may pick an approved-closed cell; it offers "Open slot" and opening succeeds, so the helper is unaffected.
- Tests: Vitest +1 (approved kind / pending / default shift-off / rejected false / totals), existing expectation updated; demo spec: Tue t2 kind -> `closed-approved`, shift-off img asserted on Mon t0, new scenario "an approved closure is marked…". API spec unchanged (its t2 has no closure).
- Gates: typecheck, lint, frontend Vitest 116/116, build, `git diff --check`, demo Playwright 24/24 — exit 0. Screenshot `probe-1440-approved-closure.png`. API e2e not run (DB safety).

### DB verification (05-12-26)

- Isolated throwaway Postgres 17 on `127.0.0.1:5433` (temp data dir), `db:migrate` + `db:seed`; `backend/.env` untouched, `DATABASE_URL` overridden per command, configured Supabase DB never contacted.
- `npm run e2e:api`: PASS 50/50, including `teacher-weekly-schedule.spec.ts` (15 tests) and `manager-weekly-schedule.spec.ts`. Ran the full suite twice on the same (dirty) DB: 50/50 both times, so the API leg is VERIFIED and idempotent.
- The earlier deferral reason is resolved. Prior API-suite failures came from a missing `Access-Control-Allow-Origin` for `http://localhost:3000` (`CORS_ORIGIN` inherited from `backend/.env`), now pinned in `frontend/playwright.config.ts`.
