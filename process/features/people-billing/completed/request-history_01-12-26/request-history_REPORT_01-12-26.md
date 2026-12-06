---
phase: update-process
date: 2026-12-06
status: COMPLETE
feature: people-billing
plan: process/features/people-billing/completed/request-history_01-12-26/request-history_PLAN_01-12-26.md
---

# Request History — Closeout Report (UPDATE PROCESS, 06-12-26)

## What Was Done

- Kept decided (approved/rejected) requests visible: staff get a "Recently resolved" third panel on the
  Approvals screen (`RequestHistoryPanel.tsx`), a decision bell entry, and reviewer name + note; teachers
  see the reviewer name on the Lessons page and weekly grid.
- Added a strictly narrowed, server-built student bootstrap collection `lessonDecisions`, produced by a pure
  allow-list function `backend/src/lib/lesson-decisions.ts` (`studentLessonDecisions`). It emits a fresh
  object from named fields only, for resolved `lesson-cancellation` requests on the student's own visible
  lessons; `{}` for every non-student role.
- Enforced the D10 privacy decision (`STUDENT_VISIBLE_NOTE_SINCE`, identical in
  `frontend/app/lib/school/types.ts` and `backend/src/lib/lesson-decisions.ts`, parity-asserted): `reviewNote`
  is omitted for decisions with a null `reviewedAt` or before the cutoff; outcome, date and dropdown reason
  are still shown.
- Added selectors `resolvedRequestsForUser` and `cancellationDecisionsForStudent` (single union selector, no
  demo/API mode branch), bell derivation (`decided-`/`decision-`), `useApprovals.resolved`, student callout +
  card chip, and the AC14 teacher privacy notice in the shared cancel-request modal.
- Added backend Vitest (`lesson-decisions.test.ts`), frontend Vitest (`request-history.test.ts`,
  `lesson-decisions.test.ts`, `bootstrap-compat.test.ts`, extended `notifications`), new API + demo Playwright
  specs (`request-history.spec.ts`), and smoke `requests`-domain additions.
- Produced the 5-artifact high-risk evidence pack under `harness/` (`risk-gate`, `context-snippets`,
  `verification`, `review-decision`, `adversarial-validation`); validator clean.
- DB-backed verification completed 05-12-26 on an isolated throwaway Postgres 17: `npm run smoke` PASS 18/18
  domains (1154 checks) and `npm run e2e:api` PASS 50/50 twice on the same DB.
- Risk-pack review completed 06-12-26: the user reviewed and **approved** the pack; AC11/AC12 manual
  response-sample review is met. `harness/review-decision.json` updated accordingly.

## What Was Skipped/Deferred

- **Paging / filtering / time window on resolved rows** — out of scope by user decision; already tracked in
  `process/features/people-billing/backlog/resolved-requests-paging_NOTE_01-12-26.md`.
- **Withdrawn-request history, reopen/reverse decisions, email/push** — out of scope per SPEC.
- No other deferred items. All 19 SPEC ACs are met.

## Test Gate Outcomes

| Gate / command | Result | Evidence |
|---|---|---|
| `npm run typecheck` | PASS | exit 0 |
| `npm run lint` | PASS | exit 0 |
| `npm run test --workspace @lumina/backend` | PASS | 16 files / 139 tests (incl. `lesson-decisions.test.ts` sentinel/key-set/cutoff matrix; `contract.test.ts` 19 keys + cutoff parity) |
| `npm run test --workspace @lumina/frontend` | PASS | 19 files / 142 tests (ordering, scoping, pending counts, bell dedupe/7-day window, demo==API shape, bootstrap compat, AC19 1000 rows = 299,001 B < 409,600 B) |
| `npm run build` + `npm run build:bundle --workspace @lumina/backend` | PASS | exit 0 |
| `git diff --check` | PASS | clean |
| G-GUARD (`git diff --name-only e4f2a56 -- backend/src/routes/requests.ts backend/src/lib/credits.ts frontend/app/lib/scheduling.ts backend/src/db`) | PASS | empty; `SCHOOL_SCHEMA_VERSION` still 3; no new migration |
| Demo Playwright (`request-history`, `teacher-weekly-schedule`, `regression`) | PASS | 27/27; student detail/card/bell contain no manager name and no comment sentinel |
| `npm run smoke` on isolated throwaway Postgres (05-12-26) | PASS | 18/18 domains, 1154 checks (per-role `lessonDecisions` shape, users id-set before/after, GET /requests 403, evidence download 403, pre-cutoff note omitted, deleted-lesson row) |
| `npm run e2e:api` on isolated throwaway Postgres (05-12-26) | PASS | 50/50 twice on the same dirty DB |
| `validate-risk-artifacts.mjs` on `harness/` | PASS | 0 warnings, 0 failures |
| Agent-probe 390px screenshots | PASS (judgement) | `manager-resolved-390.png`, `student-decision-390.png` |

## Plan Deviations

All deviations were within the declared blast radius and recorded in the plan's Execution Log:
- `approvals.test.ts` not edited; pending-count coverage moved to the new `request-history.test.ts`.
- AC14 "constant test" reads the modal source text (component-free) instead of a new exported constant module.
- `cancellation-refund.spec.ts` proves newest-first via the first row after its single decision; the two-decision
  ordering proof is the unit test + demo spec.
- Demo `teacher-weekly-schedule.spec.ts` "Closed - approved by manager" assertion changed to a reviewer-name
  regex (Step 5.1 now names the reviewer).
- `toResolvedRow` exported from `useApprovals.ts` for unit tests.
- The CORS pin in `frontend/playwright.config.ts` (test-only) was the root-cause fix that unblocked the API leg.

## Test Infra Gaps Found

- The API e2e suite was previously not idempotent on the shared dev DB; the 12 failures were ultimately
  traced to a missing CORS header, now pinned. Residue hardening remains optional (existing
  `process/general-plans/backlog/e2e-spec-residue-hardening_NOTE_01-12-26.md`).
- Smoke's student `users` id-set before/after check cannot detect a `reviewedBy` leak when the reviewer happens
  to be the student's own manager (already carries that row). This is a scoped-proof limitation already
  documented in the plan's "What This Coverage Does NOT Prove"; the `lessonDecisions` sentinel scan remains the
  primary privacy proof. No new NOTE required (the risk pack records it).

## SPEC Achievement

Scored against the locked SPEC (`request-history_SPEC_01-12-26.md`, 19 ACs). A criterion is **met** only when
a passing automated/E2E gate proves it; AC11/AC12 are met via the user-approved risk pack (06-12-26) plus the
automated gates.

| AC | Criterion (short) | Score | Proven by |
|---|---|---|---|
| AC1 | Decided request leaves pending, appears in "Recently resolved" with badge/reviewer/date/note | met | `cancellation-refund` e2e resolved-row assert + demo regression |
| AC2 | Newest-first ordering; pending order unchanged | met | `request-history.test.ts` + e2e two-decision ordering |
| AC3 | No time cutoff (year-old decision still appears) | met | `request-history.test.ts` year-old case |
| AC4 | Admin all / manager own team only | met | smoke cross-team manager + selector scope test |
| AC5 | Pending counts/badges unchanged by resolved items | met | pending-count unit tests + e2e badge after approval |
| AC6 | Missing lesson / no note / no reviewer render without breakage | met | render/selector unit tests + smoke lesson-deletion check |
| AC7 | Empty state message | met | demo e2e fresh store (`manager2`) |
| AC8 | One bell entry per decision, no duplicates, pending entries unchanged | met | notifications unit tests + notifications e2e |
| AC9 | Teacher outcome shows reviewer name and note | met | teacher-weekly e2e (API + demo) + unit |
| AC10 | Student sees resolved own-lesson cancellation: outcome/date/note/reason, "your school", notified | met | new student e2e (API + demo) |
| AC11 | Student reason only for resolved own cancellations; never pending/slot-closure/foreign/attachment/points | met | smoke per-role shapes + backend vitest + 403 evidence + approved risk pack |
| AC12 | No reviewer identity (id/name/email) in any student response/screen | met | sentinel scans + users id-set before/after + scoped e2e + approved risk pack |
| AC13 | Pending request never visible to student until decided | met | smoke pending shape + e2e before/after |
| AC14 | Teacher privacy notice on both entry points | met | teacher e2e (API + demo) both entry points + unit constant test |
| AC15 | Demo/API parity; demo data never in API mode | met | parity vitest + both e2e + no-demo-seed spec |
| AC16 | Approval rules/credits/refunds unchanged | met | existing smoke requests/refunds + `cancellation-refund` green + guard diff empty |
| AC17 | Existing tests keep passing | met | typecheck, lint, both vitest, smoke, e2e all green |
| AC18 | Readable without colour, keyboard reachable, 390px no overflow | met | 390px e2e + role/label asserts (visual polish is an agent-probe residual) |
| AC19 | Many resolved requests fit browser cache on freshly seeded DB | met | vitest size bound + zero staff delta + `cache-keys.spec.ts` on fresh seeded DB |

**Result: 19 of 19 met, 0 unmet.**

## SPEC Gaps

None. AC11/AC12 were the only criteria that also required the manual risk-pack review; the user approved the
pack on 06-12-26, so they are met. Paging remains a documented non-functional residual (backlog NOTE), not a
SPEC criterion.

## Closeout Packet

1. **Selected plan path:** `process/features/people-billing/completed/request-history_01-12-26/request-history_PLAN_01-12-26.md` (archived 06-12-26 from `active/`).
2. **Closeout classification:** Ready for UPDATE PROCESS archival. Archive-readiness confidence: HIGH
   (all 19 criteria met by passing automated/E2E gates plus the approved risk pack).
3. **What was finished:** student `lessonDecisions` projection + allow-list/cutoff, staff "Recently resolved"
   panel + bell, teacher reviewer name, student callout/chip/bell, AC14 notice, tests at every layer, smoke
   additions, high-risk evidence pack, DB verification.
4. **Verified vs unverified:** verified — DB-free gates, demo e2e, smoke 18/18 (1154 checks), `e2e:api` 50/50
   twice on an isolated DB, risk-artifact validator clean. Unverified — arbitrary free-text `reason` posted
   directly through the API (accepted residual disclosed by AC14), a paused manager's 15-minute token window
   (pre-existing), and heavy-data bell cap behavior (bounded by design).
4b. **Validate-contract compliance:** present inline (`## Validate Contract`, Gate PASS, outer-pvl after PVL
   cycle 1); execute instructions E1-E14 on record.
5. **Cleanup done vs still needed:** done — closeout report written, risk-decision updated to approved, context
   docs updated (18 -> 19 bootstrap keys, student privacy rule), plan status set to archived, plan moved to
   `completed/`. Still needed — optional e2e residue hardening; resolved-request paging backlog item.
6. **Single best next valid state:** this session closes both plans; next valid state is the process commit,
   then the next feature plan or `vc-audit-plans`.
7. **Commit checkpoint:** the source/test-config change (`frontend/playwright.config.ts` CORS pin) is committed
   separately from this process commit.
8. **Regression status:** N/A — single plan, not a phase program. Regression surfaces checked: `cache-keys`,
   `cancellation-refund`, `notifications`, `teacher-weekly-schedule`, and the demo suite — all green.
9. **SPEC achievement:** 19/19 met — see §SPEC Achievement.

**Drift score: HIGH** — signals: (a) >=10 files touched (+2), (c) 3+ memory-worthy observations (D10
pre-release-note cutoff, CORS root cause, isolated-DB recipe, high-risk pack) (+1), (d) task folder archived
(+1), (e) documented within-blast-radius deviations (+1). No `.claude/`, `.codex/`, `AGENTS.md`, `CLAUDE.md`,
or `process/development-protocols/` files were changed.
**Strongly recommend UPDATE PROCESS -- harness/protocol files touched.** *(Formulaic HIGH-band phrase
required by `vc-generate-closeout`; in this session no harness/protocol files were actually touched.)*

## Forward Preview

### Test Infra Found

- `frontend/tests/bootstrap-compat.test.ts` pattern for additive bootstrap keys (old payload hydrates; a
  different missing key still throws) — reuse for future additive collections.
- Reusable sentinel-scan pattern for privacy projections (scan only the new collection JSON; prove user
  id-set equality rather than "contains no reviewer").
- `frontend/playwright.config.ts` CORS/`APP_URL` pin makes API Playwright runs independent of `backend/.env`.

### Blast Radius Changes

- Created: `backend/src/lib/lesson-decisions.ts`, `backend/tests/lesson-decisions.test.ts`,
  `frontend/app/components/manager/RequestHistoryPanel.tsx`, `frontend/tests/request-history.test.ts`,
  `frontend/tests/lesson-decisions.test.ts`, `frontend/tests/bootstrap-compat.test.ts`,
  `frontend/e2e/api/request-history.spec.ts`, `frontend/e2e/demo/request-history.spec.ts`, `harness/*` (5 JSON).
- Modified: `backend/src/routes/school.ts`, `backend/tests/contract.test.ts`, `backend/scripts/smoke.ts`,
  `frontend/app/lib/school/types.ts`, `store.ts`, `seed.ts`, `api/bootstrap.ts`, `selectors.ts`,
  `notifications.ts`, `components/manager/{useApprovals.ts,ManagerApprovals.tsx}`,
  `components/student/{StudentLessons.tsx,StudentDashboard.tsx,useStudentWorkspace.ts}`,
  `components/teacher/{TeacherLessons.tsx,TeacherSlotInspectorOpen.tsx,TeacherCancelRequestModal.tsx}`,
  `app/globals.css`, `tests/notifications.test.ts`, `tests/approvals.test.ts`,
  `e2e/api/cancellation-refund.spec.ts`, `e2e/api/teacher-weekly-schedule.spec.ts`,
  `e2e/demo/teacher-weekly-schedule.spec.ts`, `e2e/demo/regression.spec.ts`.
- No schema/migration change; `SCHOOL_SCHEMA_VERSION` stays 3; guarded files untouched.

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
npm run smoke
npm run e2e:demo
npm run e2e:api
```

### Dependency Changes

None. No npm packages added or removed.
