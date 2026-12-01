---
domain: plan
iteration: 1
date: 2026-12-01
plan: process/features/lessons-scheduling/active/teacher-weekly-schedule_01-12-26/teacher-weekly-schedule_PLAN_01-12-26.md
gaps_found: 6
fail_count: 0
concern_count: 6
applied: 6
saturation_status: ACTIVE
loop_status: CONTINUE
---

# PVL iteration 001 — teacher-weekly-schedule

**BLUF:** First validate pass returned `Gate: CONDITIONAL` (0 FAIL, 6 CONCERN). vc-plan-agent applied all 6 in supplement mode; the plan artifact validator reports 0 failures / 0 warnings. Next: re-validate from V1.

| # | Gap | Fix applied |
|---|---|---|
| 1 | D6 `window.open(..., "noopener")` returns null on success, so the copy fallback always fired | Injectable `open(url)` returns `WindowProxy \| null`; plain `window.open(url, "_blank")` then `w.opener = null`; null falls back to copy. Vitest + Playwright assertions added; Referer trade-off documented |
| 2 | `homework.spec.ts` wrongly listed as an `openTeacherSlot` caller; AC7 lacked real evidence | Callers corrected to `booking.spec.ts` + `cancellation-refund.spec.ts`; AC7 evidence moved to the new scenarios + Vitest service tests |
| 3 | API spec seeding had no uniqueness or cleanup | Run-unique far-future slot; `try/finally` cancels lessons, withdraws closures, restores credits |
| 4 | G-GUARD used `HEAD` (empty after per-step commits); wrong create count | `BASE=20f5fba`; diff + untracked files checked against an explicit allow-list; count fixed to 11 |
| 5 | No environment preconditions | Step 0 checklist: free ports (ask user before stopping the :3000 listener), local DB host, Postgres, Chromium, baseline e2e |
| 6 | Demo-spec row mislabelled Fully-Automated | Relabelled Hybrid |

Regression: none (plan-only edits). Plateau: n/a (first cycle). Cap: 1 of 10.
