---
name: report:manager-week-calendar-evl-iteration-002
description: "EVL cycle 2: e2e re-run after approved residue repair; demo green, API 12 failures remain"
date: 01-12-26
metadata:
  node_type: memory
  type: report
  feature: general-plans
  phase: EVL
---
# EVL iteration 002

Residue repair (admin API only): cancelled lessons ed440969, a5963256, 353e5676, 42ae106b; deleted slots 0e7bf736, 380f3a96, 32bf0389, 75c001eb, e58ab697; Mia 1 -> 12 credits. (cdf60eb9 was already gone.)
Two further repairs after reruns (e2e-created, today >= 13:00Z): see log in handoff.

## Results
- e2e:demo: 31/31 pass (manager-weekly, teacher-weekly, regression, request-history).
- e2e:api full run from clean state: 24 pass, 12 fail, 14 skipped-serial (teacher-weekly).
  Failed: account-invites:112, booking-collision:70/231/268, booking:29, cancellation-refund:28, credit-concurrency:150/236, curriculum-library:37, manager-team-edits:107, request-history:67, teacher-weekly:139.
- Reruns: curriculum-library PASS, manager-weekly API PASS, cancellation-refund PASS, booking-collision:70 PASS (others in that file then failed on residue, 409 on POST /lessons).
  Still failing in isolation: teacher-weekly:139 (slot opened via API 201 shows as shift-off in grid), request-history:67 (POST /requests 404 right after lesson create), booking:29.

## Pattern
Several specs get 2xx on a write then 404 / not-visible on the next read (Slot not found, Lesson not found, DELETE user 404). Not reproduced in a manual open-slot probe (persisted 4.5s). Cause unexplained; see backlog note.

## Classification
- curriculum-library, cancellation-refund, manager-weekly (api): RESIDUE-ENV / FLAKY (passed on rerun).
- booking-collision 231/268/133/179, credit-concurrency, booking:29: RESIDUE-ENV (credit drain, leftover 2027 slots/lessons), not proven.
- teacher-weekly:139 (api): UNRESOLVED. Touches modified TeacherWeekGrid; cannot rule out CHANGE-CAUSED. Demo twin passes.
- request-history:67, account-invites, manager-team-edits: UNRESOLVED, no modified file involved; likely env.
