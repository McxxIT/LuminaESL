---
domain: plan
iteration: 1
date: 2026-12-01
plan: process/features/people-billing/active/request-history_01-12-26/request-history_PLAN_01-12-26.md
gaps_found: 9
fail_count: 0
concern_count: 9
applied: 9
saturation_status: ACTIVE
loop_status: CONTINUE
---

# PVL iteration 001 — request-history

**BLUF:** First validate pass (a retry after a stalled validator) returned `Gate: CONDITIONAL` (0 FAIL, 9 CONCERN). vc-plan-agent applied all 9 in supplement mode; the plan artifact validator reports 0 failures / 0 warnings. Next: re-validate from V1.

| # | Gap | Fix applied |
|---|---|---|
| G1 | "No reviewer anywhere in student payload" cannot pass (students already get admin + own-manager user rows) | Sentinel scans scoped to `lessonDecisions`; student `users` id-set unchanged before/after a decision; e2e name check scoped to Lessons detail/card/bell; AC12 reworded (SPEC reconciliation at UPDATE PROCESS) |
| G2 | Pre-release review notes were written as "Note to teacher" | User decision 01-12-26: hide them. `STUDENT_VISIBLE_NOTE_SINCE` cutoff (frontend `types.ts` + backend `lesson-decisions.ts`, parity asserted in contract test); tests for before/at/after/null |
| G3 | `api/bootstrap.ts` throws on a missing listed key | Missing `lessonDecisions` defaults to `{}`; new compat test; Rollback corrected |
| G4 | Student data flows through `StudentDashboard.tsx` / `useStudentWorkspace.ts`; declined-upcoming callout unspecified | Touchpoints added (paths to be verified at EXECUTE); new Step 4.1 callout branch |
| G5 | Demo seed already has an approved cancellation | AC7 empty state via `manager2@lumina.school` or custom store; seeded bell entries tolerated |
| G6 | `npm run build:bundle` is not a root script | `npm run build:bundle --workspace @lumina/backend` |
| G7 | AC19 evidence did not exercise many decisions | Vitest size bound for 1000 decisions; evidence relabelled |
| G8 | No lesson-delete route; helper already exists | Smoke deletes a probe lesson via its `db` handle; reuses `bootstrapOf` |
| G9 | Risk pack step vague | 5 JSON artifacts under `harness/` + `validate-risk-artifacts.mjs` run |

Regression: none (plan-only edits). Plateau: n/a (first cycle). Cap: 1 of 10.
