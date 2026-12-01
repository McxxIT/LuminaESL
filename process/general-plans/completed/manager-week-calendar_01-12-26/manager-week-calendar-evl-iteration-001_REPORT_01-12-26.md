---
name: report:manager-week-calendar-evl-iteration-001
description: "EVL cycle 1 e2e hybrid gate: API suite 21 pass / 15 fail / 14 skipped; demo suite not run"
date: 01-12-26
---
# EVL iteration 001 (e2e)

Gate: `npm run e2e`. Run A was truncated by the tester's own 590 s timeout (invalid). Run B (full, 8.5 m): API 50 tests, 21 passed, 15 failed, 14 skipped (serial teacher-weekly-schedule after failing first test). Demo suite NOT run (e2e:api failed, `&&` chain stopped).

New manager spec `manager-weekly-schedule.spec.ts` (API): PASS.

Failures (likely environmental, shared dev DB credit/plan exhaustion; unconfirmed):
- booking.spec: toast "Student does not have enough lesson credits"
- booking-collision x5, credit-concurrency x2, teacher-weekly-schedule (createLesson 400), request-history (404): `POST /lessons` 400 "student does not have enough credits"
- curriculum-library: picker shows "No library materials on this lesson yet" (lesson not created/attached)
- cancellation-refund: toast/option 23:30 not found in #book-behalf-form (touches manager book-on-behalf; needs triage)
- manager-team-edits x2, account-invites (manager) invite-result not visible: flaky/slow backend (run A saw 120 s login timeouts)
Run A (earlier) differed (teacher-weekly not reached; credit-concurrency #1 failed there, passed in B) => nondeterministic.

Likely root cause: seeded student credit balance drained/not restored (run A killed mid-test, finally blocks skipped) plus accumulated residue. Fix path: restore balance (setCreditBalance) or fresh seeded DB, then rerun. Not done (no DB writes permitted).
