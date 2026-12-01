---
name: spec:teacher-weekly-schedule
description: "Product requirements for redesigning the Teacher 'Booking slots' page into a split-pane weekly schedule with an Active Slot Inspector"
date: 01-12-26
feature: lessons-scheduling
---

# Teacher Weekly Schedule (split-pane) - SPEC

## Summary

Teachers today manage availability on a single-day list. This redesign gives them a weekly view: a schedule grid on the left (about 70%) and a sticky side panel on the right (about 30%). Clicking any slot fills the side panel with that slot's details and actions, with no page reload. For a booked lesson the teacher can see the student, the lesson plan, focus notes, launch the classroom, and log the post-lesson evaluation. For an open or closed slot the teacher can open it, or ask the manager to close it. The existing 25-minute lesson + 5-minute break time grid, all existing back-end behavior, and both demo and live-API modes stay exactly as they are. Student, admin and manager schedule pages are untouched.

## User Stories / Jobs To Be Done

1. As a teacher, I want to see my whole week at a glance (open, booked, done, off), so that I can plan my availability without paging day by day.
2. As a teacher, I want to click a slot and immediately see everything about it in a side panel, so that I can act without leaving the schedule.
3. As a teacher, I want to see who is booked, their level, and their focus notes before a lesson, so that I can prepare.
4. As a teacher, I want to launch the classroom from the schedule when a lesson is joinable, so that I can start on time.
5. As a teacher, I want to log attendance, evaluation and homework right after a lesson, so that records are complete.
6. As a teacher, I want to open an availability slot instantly, and request closure of one (with a reason) that my manager approves, so that scheduling rules stay intact.
7. As a teacher, I want an "Upcoming Today" list with Join buttons, so that I never miss today's classes.
8. As a teacher on a narrow screen, I want the schedule to remain usable, so that I can check it from my phone.

## What The User Wants (Behavioral Outcomes)

- Same "Booking slots" menu entry; the page now shows a weekly grid plus a right-hand panel.
- Grid header: a timezone badge top-left; one column per weekday showing the date and "N OPEN - N BOOKED". Today's column is highlighted (light indigo, solid indigo date badge).
- Grid rows are the existing 24-hour 25-minute slots (08:00-08:25, 08:30-08:55 ...). No new hours are invented.
- Each slot is shown in one of these looks: Booked (light indigo, with BOOKED or NEXT CLASS, time range, student, course/unit, "Confirmed" + Launch, or countdown + Details); Open (emerald tint, plus icon, "Open Slot", course capability, "Available - Click to manage"); Pending closure (shown distinctly as awaiting manager decision); Selected (dark "SELECT" pill, "Inspect" footer, tied to the panel); Completed (grey, DONE badge, student, unit, "Evaluation Logged"); Shift Off (the existing "closed" state, muted with a centred lock icon).
- Footer legend: "25-minute standardized 1:1 session length", "5-minute administrative grace interval", plus weekly totals of open vs booked.
- Active Slot Inspector: indigo banner "ACTIVE SLOT", status pill (LIVE / BOOKED / OPEN, and equivalents for other states), the selected date and 25-minute window in 24-hour time, "25-min 1-on-1 Dedicated Room".
  - Booked: student card (avatar, name, level badge, attendance status), lesson plan preview (assigned unit and library materials, view/download only), student/parent focus notes (read-only), post-lesson evaluation/homework input, full-width "Launch Classroom", and secondary "Mark Completed" / "Cancel".
  - Open or closed: a control to open that slot, or to request its closure with a reason (at least 3 characters); a pending request can be withdrawn.
- "Upcoming Today" card: today's confirmed classes with 24-hour time, student name and "Join".
- Launch/Join: if the stored classroom value is a web link it opens in a new tab; otherwise the code is copied and the existing "Classroom X is open" notice appears. Enabled only when the lesson is currently joinable.
- Past slots cannot be opened. "Cancel" uses the existing cancellation-request flow (comment of at least 10 characters plus a required image/PDF), not a one-click cancel.
- Numbers (times, counts) align in columns (tabular figures), as elsewhere in the app.

## Flow / State Diagram

```
Teacher opens "Booking slots"
        |
        v
 [Weekly grid + sticky inspector]  <-- prev/next week, "Today"
        |
   click / keypress on a slot
        v
 inspector updates (no reload)
        |
  +-----+-----------+------------+-------------+
  v                 v            v             v
 OPEN slot       SHIFT OFF     PENDING      BOOKED / LIVE
  |  "Close"       |  (closed)    |            |
  |  reason >= 3   |  "Open slot" |  "Withdraw"|  Launch Classroom (if joinable)
  v                |  (past: off) |            |  Mark Completed -> attendance + feedback + homework -> DONE
 PENDING           v              v            |  Cancel -> request (comment + file) -> manager
  |             slot -> OPEN    request withdrawn -> back to OPEN
  v
 manager approves -> SHIFT OFF
 manager declines -> stays OPEN

Slot status: shift-off(closed) <-> open ; open -> pending ; open -> booked -> live -> completed | cancelled
```

## Acceptance Criteria (Testable Outcomes)

Existing coverage grounded in the test guide: Vitest service tests (local branch), Playwright parity suite in API mode and demo mode (`npm run e2e`), typecheck/lint. No component tests exist for this page today, so new Playwright scenarios are required.

1. The "Booking slots" page shows a weekly grid (7 weekday columns) on the left and a sticky side panel on the right; the menu label is unchanged.
   - proven by: new Playwright scenario "teacher weekly layout" (API + demo)
   - strategy: Fully-Automated
2. Each weekday header shows the date and correct "N OPEN - N BOOKED" counts; today's column is visibly highlighted.
   - proven by: new Playwright scenario "weekday header counts" seeded with known slots
   - strategy: Fully-Automated
3. Grid rows are exactly the existing 24-hour 25-minute slots (08:00-08:25, 08:30-08:55 ...), unchanged.
   - proven by: new Playwright assertion of first/last row times against the existing day range, plus existing backend/frontend Vitest suites staying green
   - strategy: Fully-Automated
4. Open, Booked, Pending, Completed and Shift Off slots each render in their own distinct look, with the stated content (badges, student, unit, lock icon).
   - proven by: Playwright scenario creating one slot of each state; colour/visual fidelity against the brief via agent-probe screenshot review
   - strategy: Hybrid
5. Clicking (or pressing Enter/Space on) any slot marks it Selected and updates the side panel without a page reload.
   - proven by: Playwright scenario "select slot updates inspector" (asserts no navigation)
   - strategy: Fully-Automated
6. The inspector for a booked lesson shows student name, level, attendance status, lesson plan unit and library materials (view/download only), and read-only focus notes.
   - proven by: Playwright scenario with a seeded booked lesson, API + demo
   - strategy: Fully-Automated
7. A teacher can mark a lesson completed from the inspector by entering attendance, evaluation and homework; the slot then shows Completed / "Evaluation Logged", and the result matches what the existing Lessons page shows.
   - proven by: Playwright scenario (API + demo) plus existing homework/completion Vitest and parity tests
   - strategy: Fully-Automated
8. Opening a closed slot from the inspector is immediate and the slot becomes Open; the existing "opened for bookings" notice appears.
   - proven by: existing `openTeacherSlot` helper flow still passing unmodified, plus new inspector scenario
   - strategy: Fully-Automated
9. Closing an open slot requires a reason of at least 3 characters, creates a pending request shown as Pending, and can be withdrawn.
   - proven by: new Playwright scenario (API + demo); existing approvals Vitest tests
   - strategy: Fully-Automated
10. Past slots cannot be opened; the control is disabled or absent with an explanation.
    - proven by: Playwright scenario targeting a past slot in the current week
    - strategy: Fully-Automated
11. Launch Classroom / Join is enabled only for joinable lessons; a web-link classroom value opens in a new tab, a plain code is copied with the "Classroom X is open" notice.
    - proven by: Playwright scenarios for both value types (new-tab assertion, clipboard/notice assertion)
    - strategy: Fully-Automated
12. "Upcoming Today" lists only today's confirmed classes (24-hour time, student) with a working Join, and shows a friendly empty state when there are none.
    - proven by: Playwright scenario with seeded today lessons and an empty day
    - strategy: Fully-Automated
13. "Cancel" from the inspector starts the existing cancellation-request flow (comment of at least 10 characters and required image/PDF) and never cancels in one click; credit and refund behavior is unchanged.
    - proven by: existing cancellation-refund parity spec and Vitest booking/credit tests still green, plus a new scenario for the inspector entry point
    - strategy: Fully-Automated
14. The footer legend text is present, and weekly open vs booked totals match the sum of the day headers.
    - proven by: Playwright scenario cross-checking totals against headers
    - strategy: Fully-Automated
15. Week navigation: the teacher can move to the previous/next week and jump back to today; grid, counts and totals update accordingly (assumption A1).
    - proven by: Playwright scenario "week navigation"
    - strategy: Fully-Automated
16. Demo mode and API mode behave identically for every criterion above.
    - proven by: the same new scenarios run in both the API (:3000) and demo (:3100) suites
    - strategy: Fully-Automated
17. At narrow widths (390px precedent) the page stays usable: no clipped controls, and the inspector remains reachable after selecting a slot.
    - proven by: Playwright 390px viewport scenario for reachability; visual polish via agent-probe screenshot
    - strategy: Hybrid
18. Keyboard and assistive use: every slot is reachable and selectable by keyboard, the selected slot is exposed as selected to assistive tech, and the status pill and lock icon have text alternatives.
    - proven by: Playwright keyboard scenario with accessibility-attribute assertions
    - strategy: Fully-Automated
19. Nothing outside the teacher page changes: student, admin and manager schedule pages behave as before, no back-end/API/schema change, and typecheck, lint, both Vitest workspaces and the full parity suite stay green.
    - proven by: `npm run typecheck`, `npm run lint`, both Vitest workspaces, `npm run e2e` (existing specs unmodified), `git diff --check`, plus diff review for untouched paths
    - strategy: Fully-Automated
20. Times and counts use aligned (tabular) figures in the grid, headers and inspector.
    - proven by: agent-probe visual check (not meaningfully assertable by script; justified residual, pure typography)
    - strategy: Agent-Probe

## Out Of Scope

- "Prep Buffer" slot type (needs a new data field and endpoint; to be recorded as a backlog item).
- Instant close of a slot by the teacher (closure stays a manager-approved request).
- Teachers assigning or changing lesson plans (preview only; no permission change).
- Student credit balance on the student card.
- Authoritative timezone support in the back end (the badge shows the teacher's profile timezone string only).
- Any change to student, admin or manager schedule pages, shared scheduling logic, back-end, API contracts or database schema.
- Group classes, drag-to-reschedule, bulk open/close.

## Constraints

- Keep every existing API endpoint and the local (demo) and API data paths intact.
- Keep the 25-minute lesson + 5-minute break cadence and 24-hour display; do not hardcode new hours.
- The shared scheduling logic is used by student, manager and admin screens and must not change behavior.
- Keep the "Booking slots" label and the existing end-to-end helper's targets working (nav label, date input labelled "Booking slot date", closed-row marker, start-time and "to HH:MM" cells, "Open slot" button, "opened for bookings" notice).
- The classroom link is stored in the existing room code field, not a separate meeting URL field.
- Closure keeps the manager-approval flow; "Pending" is a fourth existing slot state that must be rendered.
- The existing indigo/slate palette is reused; new emerald tones are added only for Open slots.
- Do not edit the auto-managed frontend agent notes file.
- The frontend uses Next.js 16, which differs from older versions; the executor must read the bundled docs first.

## Open Questions

None blocking. One assumption is flagged for user confirmation at the review gate (non-blocking; the default applies if unanswered):

- A1 (owner: user): Week navigation (previous week, next week, jump to today) is assumed to be included, because the brief shows a weekly matrix but no navigation control. Default: include it.

Orchestrator defaults the user did not object to: no credit balance on the student card; timezone badge from the teacher profile; Cancel via the existing request flow.

## Background / Research Findings

- The current page is a single-day list used only by the teacher dashboard; the only automated test coupling is the `openTeacherSlot` end-to-end helper. No component tests exist for it.
- The shared time engine already produces per-day slots with four statuses (open, pending, closed, booked); slots are closed by default; lesson statuses are scheduled, live, completed, cancelled.
- Existing teacher-side services already cover opening slots, requesting/withdrawing closure and completing lessons in both data branches; the Lessons page already shows the detail fields the inspector needs.
- Booking integrity (no double-booking, exact credits/refunds) is enforced server-side; this redesign must not alter it.
- Test grounding: Vitest (backend 131, frontend 87) and the Playwright parity suite (33 API + 6 demo), run via `npm run e2e`; a 390px mobile layout has precedent.
- User decisions (binding): Shift Off = existing closed state with a lock; Prep Buffer out of scope (backlog); manager-approved close flow kept; lesson plan preview-only; Launch opens a link in a new tab or copies the code, only when joinable.
