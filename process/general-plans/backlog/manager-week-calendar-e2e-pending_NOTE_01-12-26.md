---
name: note:manager-week-calendar-e2e-pending
description: "Manager week calendar shipped; e2e:api failures on shared dev DB are unattributed (baseline not run) - run failing specs against pre-change code and investigate 2xx-then-not-visible writes"
date: 01-12-26
feature: none
---

# Manager week calendar - e2e API gap

**Status:** RESOLVED / CLOSED 05-12-26 — no longer actionable; kept for the historical record. Root cause was CORS, not the change: the backend sent no `Access-Control-Allow-Origin` for `http://localhost:3000` because `CORS_ORIGIN` came from `backend/.env`. `frontend/playwright.config.ts` now pins `CORS_ORIGIN`/`APP_URL`. On an isolated throwaway Postgres, `npm run e2e:api` passed 50/50 twice in a row on the same (dirty) DB, including `manager-weekly-schedule` and `curriculum-library`; `cancellation-refund` also passed. The "2xx-then-not-visible" pattern did not reproduce. AC8 agent-probe: the automated demo specs assert no horizontal overflow at 390px for both manager and teacher screens; a separate visual probe is no longer blocking.

**State:** e2e:demo 31/31 green; `manager-weekly-schedule` api spec passes (full run and rerun); curriculum-library and cancellation-refund api pass on rerun. `e2e:api` showed 12 failures on the shared dev DB after residue repair: teacher-weekly:139 (+14 serial skips), request-history:67, booking:29, booking-collision:70/133/179/231/268, credit-concurrency:150/236, account-invites:112, manager-team-edits:107.

**Attribution:** unattributed. Triage found no link to the change (TeacherWeekGrid diff only adds `openFootLabel`; cell kind comes from unchanged `teacherWeek.ts`; the demo twin passes). Common pattern: an API write returns 2xx but is not visible to the next read. The pre-change baseline was NOT run, so "pre-existing" is likely but unproven.

**Next step:**
1. Run the failing API specs against pre-change code (checkout `ec4c925`) on the same DB state.
2. Investigate the 2xx-then-not-visible write pattern.
3. Also outstanding: AC8 agent-probe (manager vs teacher screen at 1280px and 390px).

See `e2e-spec-residue-hardening_NOTE_01-12-26.md` for suite idempotency.
