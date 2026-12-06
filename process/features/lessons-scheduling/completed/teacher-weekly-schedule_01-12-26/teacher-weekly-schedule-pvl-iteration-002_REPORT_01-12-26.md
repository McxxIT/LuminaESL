---
domain: plan
iteration: 2
date: 2026-12-01
plan: process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md
gaps_found: 2
fail_count: 0
concern_count: 2
applied: 2
saturation_status: ACTIVE
loop_status: CONTINUE
---

# PVL iteration 002 — teacher-weekly-schedule

**BLUF:** Re-validation after cycle 1 returned `Gate: CONDITIONAL` (0 FAIL, 2 CONCERN), down from 6. vc-plan-agent applied both; the plan artifact validator reports 0 failures / 0 warnings. Next: re-validate from V1.

| # | Gap | Fix applied |
|---|---|---|
| N1 | AC7 cited Vitest `completeLesson` coverage that does not exist (grep confirmed none) | Citation removed from the AC table and Verification Evidence; AC7 now Hybrid, proven by the new API + demo complete-flow scenarios, including persistence after reload |
| N2 | API spec cleanup left slot openings and lesson-cancellation requests behind (409 on re-run) | `finally` order: withdraw requests (`POST /api/v1/requests/:id/withdraw`) → cancel lessons → `DELETE /api/v1/bookings/slots/:id` (404 tolerated) → `setCreditBalance`; both unique indexes named |

Gap trend: 6 → 2 (improving). Regression: none (plan-only edits). Plateau: no. Cap: 2 of 10.
