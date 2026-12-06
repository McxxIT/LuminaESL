---
phase: update-process
date: 2026-12-06
status: COMPLETE_WITH_GAPS
feature: lessons-scheduling
plan: process/features/lessons-scheduling/completed/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md
---

# Teacher Weekly Schedule — Closeout Report (UPDATE PROCESS, 06-12-26)

## What Was Done

- Replaced the single-day Teacher "Booking slots" list with a 7-day split-pane grid plus a sticky
  Active Slot Inspector, composed from the unchanged `buildDaySlots` (7x) in `frontend/app/lib/teacherWeek.ts`.
- Created `TeacherWeekGrid.tsx`, `TeacherSlotInspector.tsx` (split into `TeacherSlotInspectorBooked.tsx` +
  `TeacherSlotInspectorOpen.tsx`), `TeacherUpcomingToday.tsx`, `TeacherCancelRequestModal.tsx`,
  `lib/teacherWeek.ts` and `lib/teacherClassroom.ts`; rewrote `TeacherBookingSlots.tsx` as a shell and
  wired it through `TeacherDashboard.tsx`.
- Extracted the cancel-request modal verbatim from `TeacherLessons.tsx`; only the e2e support helper
  `openTeacherSlot` (`frontend/e2e/support/flows.ts`) was changed in the existing e2e surface — no
  existing `*.spec.ts` was modified.
- Added new Vitest coverage (`teacher-week.test.ts`, `teacher-classroom.test.ts`) and new Playwright
  specs in API and demo modes (`teacher-weekly-schedule.spec.ts`), each seeded run-uniquely and cleaned
  up in `finally`.
- Supplement 1 (user-approved layout polish): 1440px fit (grid min column 96px), short timezone badge
  (`timezoneLabel()`), auto-scroll of the grid container on open/week change (`initialScrollRow()`).
- Supplement 2 (user-approved approved-closure marker): new `"closed-approved"` week-cell kind so a
  manager-approved closure is visually distinct from a default Shift Off.
- DB-backed verification completed 05-12-26 on an isolated throwaway Postgres 17: `db:migrate` +
  `db:seed`, then `npm run e2e:api` PASS 50/50 twice on the same (dirty) DB, including
  `teacher-weekly-schedule.spec.ts` (15 tests) and `manager-weekly-schedule.spec.ts`.

## What Was Skipped/Deferred

- **AC20 (tabular figures) automated gate** — deferred. The SPEC designates it Agent-Probe-only
  (pure typography) and no automated assertion was added. Captured as a new backlog NOTE
  (`process/features/lessons-scheduling/backlog/teacher-weekly-tabular-figures-gate_NOTE_06-12-26.md`).
- **Prep Buffer slot type** — out of scope by user decision; already tracked in
  `process/features/lessons-scheduling/backlog/teacher-prep-buffer_NOTE_01-12-26.md`.
- **jsdom / React Testing Library component runner** — remains a candidate follow-up (frontend has a
  Vitest unit runner but no component runner). Not created as a separate NOTE this session.

## Test Gate Outcomes

| Gate / command | Result | Evidence |
|---|---|---|
| `npm run typecheck` | PASS | exit 0 (repeat green across steps and supplements) |
| `npm run lint` | PASS | exit 0 |
| `npm run test --workspace @lumina/frontend` | PASS | 116/116 after Supplement 2 (87 baseline + 23 new + polish/approved additions) |
| `npm run test --workspace @lumina/backend` | PASS | 131/131 at teacher close (before request-history added backend tests) |
| `npm run build` | PASS | exit 0 |
| `npm run build:bundle --workspace @lumina/backend` | PASS | exit 0 |
| `git diff --check` | PASS | clean |
| G-GUARD (diff vs `BASE=20f5fba`) | PASS | guarded paths byte-identical; diff within the 16-file allow-list; no pre-existing `*.spec.ts` changed |
| `npx playwright test --config playwright.demo.config.ts` (teacher specs + suite) | PASS | demo 24/24 at teacher close (full demo suite later 27/27 after request-history) |
| `npm run e2e:api` on isolated throwaway Postgres | PASS | 50/50 twice on the same DB (05-12-26), incl. `teacher-weekly-schedule.spec.ts` 15 tests, `manager-weekly-schedule.spec.ts` |
| Agent-probe screenshots 1440x950 / 390x844 | PASS (judgement) | `probe-1440-*.png`, `probe-390-*.png`, `probe-1440-approved-closure.png` in this folder |

Root cause note for the earlier API-suite deferral/failures: the backend returned no
`Access-Control-Allow-Origin` for `http://localhost:3000` because `CORS_ORIGIN` was inherited from
`backend/.env`; now pinned alongside `APP_URL` in `frontend/playwright.config.ts` (test-only env).

## Plan Deviations

All deviations were within the declared blast radius and are recorded in the plan's Execution Log:
- Inspector split into `TeacherSlotInspectorBooked.tsx` + `TeacherSlotInspectorOpen.tsx` (explicitly allowed).
- `teacherWeek.ts` additionally exports `buildWeekSlots`, `deriveWeek`, `weekDates`, `formatWeekRange`;
  `WeekDay` carries `isToday`; `teacherClassroom.ts` adds `classroomNotice()`. Additive only.
- API spec seeds once in a `beforeAll` of a serial describe and cleans up in `afterAll` (same E14 order)
  instead of per-test `try/finally`.
- Upcoming Today lists today's scheduled/live lessons that have not ended.
- Closure reason textarea starts empty (old modal pre-filled "Medical appointment").
- Probe fix: grid `min-width: calc(64px + 7 * 118px); width: 100%`; SELECT pill moved to bottom-right.
- Old `.teacher-slot-row/-time/-copy/-actions/-panel/-toolbar` rules kept (E8 limited pruning).
- Supplements 1 and 2 added user-approved behavior (layout fit, approved-closure marker) beyond the
  original plan text.

## Test Infra Gaps Found

- No jsdom/component test runner: AC4/AC17/AC20 visual fidelity is judged by screenshots only. The
  functional parts of AC4 (distinct `data-kind` per state) and AC17 (390px reachability) are proven by
  Playwright; AC20 (tabular figures) has no automated gate. Backlog NOTE created.
- Shared dev-DB e2e idempotency: killed/timed-out runs leave residue. The 12 earlier API failures were
  CORS, not residue (now pinned); residue hardening remains optional (existing
  `process/general-plans/backlog/e2e-spec-residue-hardening_NOTE_01-12-26.md`).

## SPEC Achievement

Scored against the locked SPEC (`teacher-weekly-schedule_SPEC_01-12-26.md`, 20 ACs). A criterion is
**met** only when a passing automated/E2E gate proves it.

| AC | Criterion (short) | Strategy | Score | Proven by |
|---|---|---|---|---|
| AC1 | Weekly grid + sticky panel, label unchanged | Fully-Automated | met | API + demo `teacher-weekly-schedule` layout scenario |
| AC2 | Header date + N OPEN - N BOOKED counts, today highlight | Fully-Automated | met | Vitest counts + Playwright header scenario |
| AC3 | Rows are existing 25-min slots (08:00-23:30) | Fully-Automated | met | Vitest 7x32 rows + Playwright first/last row |
| AC4 | Distinct looks for open/booked/pending/completed/shift-off | Hybrid | met | Playwright `data-kind` per state (+ screenshot probe for fidelity) |
| AC5 | Select slot updates inspector, no reload | Fully-Automated | met | Playwright select/no-navigation scenario |
| AC6 | Booked inspector content (student, level, plan, materials, focus) | Fully-Automated | met | seeded booked lesson scenario (API + demo) |
| AC7 | Mark completed -> Completed / Evaluation Logged (persists) | Hybrid | met | new API + demo complete-flow Playwright, post-reload assert |
| AC8 | Open closed slot -> Open + notice | Fully-Automated | met | `openTeacherSlot` callers + new inspector scenario |
| AC9 | Closure request (reason >= 3) -> Pending, withdrawable | Fully-Automated | met | Playwright closure scenario (API + demo) |
| AC10 | Past slot not openable | Fully-Automated | met | Playwright past-slot scenario |
| AC11 | Launch/Join enabled only when joinable; link tab / code copy | Fully-Automated | met | Vitest classify/launch + new-tab and clipboard scenarios |
| AC12 | Upcoming Today list + empty state | Fully-Automated | met | Playwright seeded today + empty |
| AC13 | Cancel uses existing request flow (never one-click) | Fully-Automated | met | `cancellation-refund` spec + inspector entry scenario |
| AC14 | Legend text + totals == sum of headers | Fully-Automated | met | Playwright totals/headers cross-check |
| AC15 | Week navigation prev/next/today | Fully-Automated | met | Vitest `shiftWeek` + Playwright week-nav |
| AC16 | Demo and API parity | Fully-Automated | met | same scenarios in both suites |
| AC17 | 390px usable, inspector reachable | Hybrid | met | Playwright 390px reachability (+ screenshot probe) |
| AC18 | Keyboard reachable/selectable, ARIA selected, text alternatives | Fully-Automated | met | Playwright keyboard/a11y scenario |
| AC19 | Nothing outside teacher page changes; gates stay green | Fully-Automated | met | G-GUARD + full gate run + `git diff --check` |
| AC20 | Tabular figures in grid/headers/inspector | Agent-Probe | **unmet** | screenshot judgement only — no automated gate |

**Result: 19 of 20 met, 1 unmet (AC20).**

## SPEC Gaps

- **AC20 (tabular figures) — unmet.** Coverage is Agent-Probe-only (screenshot judgement). The code sets
  `font-variant-numeric: tabular-nums`, but no automated assertion proves it. Backlog test-building stub:
  `process/features/lessons-scheduling/backlog/teacher-weekly-tabular-figures-gate_NOTE_06-12-26.md`.
  This is a non-functional, pure-typography residual explicitly designated Agent-Probe by the frozen
  SPEC; no developed functional behavior is unproven.

## Closeout Packet

1. **Selected plan path:** `process/features/lessons-scheduling/completed/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md` (archived 06-12-26 from `active/`).
2. **Closeout classification:** Ready for UPDATE PROCESS archival. Archive-readiness confidence: HIGH
   (all functional criteria met by passing automated/E2E gates; one documented typography residual with
   a backlog NOTE).
3. **What was finished:** weekly split-pane grid + inspector, extracted cancel modal, new pure libs, new
   Vitest + Playwright specs (API + demo), layout polish and approved-closure marker supplements, DB-backed
   API verification on a throwaway Postgres.
4. **Verified vs unverified:** verified — typecheck, lint, frontend/backend Vitest, build, build:bundle,
   `git diff --check`, G-GUARD, demo suite, and `e2e:api` 50/50 twice on an isolated DB. Unverified — AC20
   tabular-figures assertion (Agent-Probe only) and true cross-origin `w.opener = null` timing (same-origin
   URL used by design).
4b. **Validate-contract compliance:** present inline (`## Validate Contract`, Gate PASS, outer-pvl after 2
   supplement cycles); execute instructions E1-E17 on record.
5. **Cleanup done vs still needed:** done — closeout report written, context docs updated, plan status set
   to archived, plan moved to `completed/`. Still needed — AC20 backlog gate; AC12 clean-checkout walkthrough
   is a repo-wide open item, not this feature.
6. **Single best next valid state:** ENTER UPDATE PROCESS closeout for `request-history` (already covered in
   this session), then continue with the next feature plan or `vc-audit-plans`.
7. **Commit checkpoint:** execution tests/config commit (the `frontend/playwright.config.ts` CORS pin) is
   committed separately from this process commit.
8. **Regression status:** N/A — single plan, not a phase program. Regression surfaces checked:
   `cancellation-refund.spec.ts` and `booking.spec.ts` (callers of `openTeacherSlot`), `homework.spec.ts`
   (regression), and the full demo suite — all green.
9. **SPEC achievement:** 19/20 met, 1 unmet (AC20) — see §SPEC Achievement and §SPEC Gaps.

**Drift score: HIGH** — signals: (a) >=10 files touched (+2), (c) 3+ memory-worthy observations
(CORS root cause, isolated-DB recipe, approved-closure marker) (+1), (d) task folder archived + backlog
NOTE written (+1), (e) user-approved supplements beyond the original plan (+1). No `.claude/`, `.codex/`,
`AGENTS.md`, `CLAUDE.md`, or `process/development-protocols/` files were changed, so the harness-file
sub-signal did not fire.
**Strongly recommend UPDATE PROCESS -- harness/protocol files touched.** *(Formulaic HIGH-band phrase
required by `vc-generate-closeout`; in this session no harness/protocol files were actually touched.)*

## Forward Preview

### Test Infra Found

- `frontend/e2e/support/teacher-week.ts` centralises week-grid selectors + seeding for API and demo;
  reusable for future teacher-page specs.
- Pure-lib time handling takes an injected `now`; keep that convention for deterministic tests.
- `frontend/playwright.config.ts` now pins `CORS_ORIGIN`/`APP_URL` for the API webServer (test-only).

### Blast Radius Changes

- Created: `lib/teacherWeek.ts`, `lib/teacherClassroom.ts`, `TeacherWeekGrid.tsx`,
  `TeacherSlotInspector.tsx` (+ `Booked`/`Open`), `TeacherUpcomingToday.tsx`, `TeacherCancelRequestModal.tsx`,
  `tests/teacher-week.test.ts`, `tests/teacher-classroom.test.ts`, `e2e/api/teacher-weekly-schedule.spec.ts`,
  `e2e/demo/teacher-weekly-schedule.spec.ts`, `e2e/support/teacher-week.ts`.
- Modified: `TeacherBookingSlots.tsx`, `TeacherLessons.tsx`, `TeacherDashboard.tsx`, `globals.css`,
  `e2e/support/flows.ts` (`openTeacherSlot` body only), plus the test-only `playwright.config.ts` CORS pin.
- No backend, schema, API, bootstrap, or `SCHOOL_SCHEMA_VERSION` change.

### Commands to Stay Green

```
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend
npm run test --workspace @lumina/frontend
npm run build
npm run build:bundle --workspace @lumina/backend
git diff --check
# DB-backed (confirmed local/throwaway DB; ports 3000/3100/4000 free):
npm run e2e:demo
npm run e2e:api
```

### Dependency Changes

None. No npm packages added or removed.
