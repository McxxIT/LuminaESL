---
name: note:e2e-spec-residue-hardening
description: "Backlog: make API e2e specs idempotent on the shared dev DB"
date: 01-12-26
---
# E2E spec residue hardening (backlog)

**Update 05-12-26:** on an isolated throwaway Postgres, the full `e2e:api` suite passed 50/50 twice in a row on the same (dirty) DB. The 12 API failures previously attributed to residue were caused by a missing CORS header (`CORS_ORIGIN` from `backend/.env`), now pinned in `frontend/playwright.config.ts`. The "2xx-then-not-visible" write pattern did not reproduce. The cleanup items below remain optional idempotency hardening, not blockers.

- booking.spec.ts (~line 33), cancellation-refund.spec.ts (~line 40), request-history.spec.ts: call setCreditBalance(max(start,5)) up front and restore in finally.
- booking-collision.spec.ts test 1 (~line 70): delete its 2027-01-10 slot and cancel its lesson in finally. Tests 133/179/231 leave Collision lessons (2027-01-17, 2027-01-31) too.
- openTeacherSlot in frontend/e2e/support/flows.ts leaves slots open; add cleanup.
- manager-weekly-schedule and curriculum-library API specs leave a scheduled lesson (cancelled manually in EVL cycle 2).
- Unexplained: writes returning 2xx but not visible in the next read (Slot not found after openSlot; Lesson not found after create; teacher-weekly open slot rendered as shift-off). Seen in the interrupted run and again in cycle 2. Investigate if it recurs on a clean DB; check for concurrent actors on the dev DB. (Did not reproduce on the isolated DB, 05-12-26; see update above.)
