---
name: note:e2e-absence-past-lesson-guard
description: "Backlog: the credit-concurrency absence e2e spec creates a yesterday lesson that the 2026-12-09 past-slot guard now rejects, so the spec is red at HEAD"
date: 11-12-26
feature: launch-readiness
---

# Absence e2e spec vs past-slot lesson guard

status: OPEN — found 11-12-26 while verifying the email-only password reset plan; unrelated to that diff
item: pre-Phase-06 test debt (API e2e)
priority: MEDIUM (red gate on `main`/`developing`, not a product outage)

## Gap

`frontend/e2e/api/credit-concurrency.spec.ts:236` ("two concurrent absences record one absence and one refund") builds its fixture with `isoDaysFromNow(-1)` and then expects `POST /lessons` to answer `201`:

```ts
const date = isoDaysFromNow(-1);
...
const created = await post<{ id: string }>("/lessons", adminToken, { teacherId, studentId, date, time, title });
expect(created.status, JSON.stringify(created.body)).toBe(201);
```

Since commit `39510fc` (2026-12-09, "fix google meeting url"), `backend/src/routes/lessons.ts:279` rejects any lesson whose slot is in the past:

```
400 BAD_REQUEST "That time has already passed. Choose a future slot"
```

The absence route itself (`backend/src/routes/lessons.ts:987`) still requires the lesson to have **started**, so the spec cannot simply move the lesson into the future. Result: the spec fails at fixture creation and the API e2e gate is 47/48 (with the two documented localStorage-quota specs excluded) on `main` at `479b55c` + the email-reset work.

Evidence: the spec is unchanged since `29093ac` (2026-11-23); the guard arrived two days before this note. Confirmed on 11-12-26 by re-running the file against the local `lumina` DB (`npx playwright test --config playwright.config.ts e2e/api/credit-concurrency.spec.ts`).

## Options

1. **Admin backfill window (product decision).** Allow admin/manager `POST /lessons` to create a lesson dated up to N days in the past (e.g. 7) with an activity audit row, so real schools can record missed lessons. Needs a decision on scope and a test for the boundary.
2. **Test-only past-lesson fixture.** Keep the API strict and give Playwright a way to seed a past lesson directly (SQL helper or a guarded test route), then mark the absence. Keeps production behaviour unchanged; adds DB coupling to the spec.
3. **Reuse a seeded past lesson.** Pick a seed lesson from yesterday with a charged credit and no absence. No production change, but the spec becomes stateful and can collide across runs.
4. **Skip the test with a reference to this note.** Last resort; loses the only proof of the "one absence, one refund" race.

## Recommendation

Option 1 is the product-correct fix if schools need backfill; otherwise option 2 keeps the API honest. Decide before Phase 06's green-gate claim, and update `process/context/tests/all-tests.md` when the spec is green again.
