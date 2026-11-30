---
name: note:e2e-api-cache-quota
description: "Backlog: the dev school bootstrap (5.64 MB) overflows localStorage, so two API e2e specs fail regardless of product code"
date: 26-11-26
feature: launch-readiness
---

# API e2e blocked by dev-data localStorage quota

status: OPEN — accepted by user 26-11-26; Phase 06 CI must prove the suite on a fresh database
item: public self-registration closure (pre-Phase-06 follow-up #2)
priority: MEDIUM (blocks the local API e2e gate, not the product)

## Gap

`npm run e2e` (API mode) fails 2 of 33 specs on this machine:

- `e2e/api/cache-keys.spec.ts:25` — "the API cache lives in its own key / Received: null"
- `e2e/api/no-demo-seed.spec.ts:99` — "the stale cached payload is replaced, never adopted"

Both traces carry `QuotaExceededError: Failed to execute 'setItem' on 'Storage': Setting the value of 'lumina-school:api-cache' exceeded the quota`, raised in `store.save ← hydrateSchool ← loadSchoolFromApi`. `e2e/api/account-invites.spec.ts` intermittently times out for the same reason (hydration consumes the 180 s budget).

Measured 26-11-26: `GET /api/v1/school/bootstrap` on dev `lumina` = **5,914,502 bytes (5.64 MB)** against a ~5 MB localStorage origin quota. Dev data: 976 users / 154 courses / 1594 lessons / 171 library items / 584 attachments.

This is **not** caused by any product change: `frontend/**` is byte-identical to the code that last passed, and no failing spec touches a changed route. It is a function of accumulated dev data.

## Options

- **CI on a fresh DB (chosen for Phase 06):** seed a throwaway PostgreSQL 17 service container and run the API suite there. The payload is small, the suite is green, and the gate finally proves behaviour instead of local data volume.
- **Freshen dev `lumina`:** prune/reseed to a realistic school size. Destructive; needs row-level approval and a snapshot. Would restore a green local gate.
- **Make the cache quota-aware:** trim or skip persistence above a threshold, or compress the payload, with a visible degradation path. Real product benefit (a big school currently loses the offline cache silently) but a frontend behaviour change that needs its own plan and PVL.

## For Phase 06

- The CI workflow MUST run `npm run e2e` against the fresh service container, not a reused dev database.
- If CI still shows the quota path, treat it as a product defect (a real school at ~900 users would hit it too) rather than a test problem.
- Do not add a `retries` band-aid to hide the timeout variant.
