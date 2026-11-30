---
name: report:public-self-register-disable
description: "Report: pre-Phase-06 follow-up #2 — public POST /auth/register retained but always 403 (invite-only school)"
date: 26-11-26
feature: launch-readiness
metadata:
  node_type: memory
  type: report
  feature: launch-readiness
  phase: pre-06-followup-2
---

# Public self-registration disabled — Report

**Program:** lumina-v1-finish (umbrella: `active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md`)
**Task folder:** `completed/public-self-register-disable_26-11-26/`
**Plan:** `public-self-register-disable_PLAN_26-11-26.md`
**Backlog item retired:** `public-self-register-decision_NOTE_25-11-26.md` (resolved, archived in this folder)
**Status:** ✅ COMPLETE — code approved, EVL approved-with-concerns, e2e API gate accepted as a known environmental gap by user decision
**Date:** 26-11-26

---

## 1. What this closed

`POST /api/v1/auth/register` was the last unauthenticated account-creation path and sat outside the invite-only model the account-invites fix established. It accepted a self-chosen password, created an `active` student with an empty profile and no manager, and returned a full session (access JWT + refresh cookie) in one call — while every other account path was invite-only with an unusable hash until activation.

**Decision (user, 26-11-26):** keep the public URL but refuse every caller with `403 FORBIDDEN`. Deletion (404) and `410 Gone` were considered and rejected; the URL stays stable and the refusal is explicit.

## 2. Change

| Surface | Change |
|---|---|
| `backend/src/routes/auth.ts` | `registerSchema` deleted; handler replaced with a synchronous `throw forbidden(PUBLIC_REGISTER_DISABLED_MESSAGE)`; `conflict` import dropped, `forbidden` added; `PUBLIC_REGISTER_DISABLED_MESSAGE` constant added |
| `backend/tests/contract.test.ts` | One DB-free regression lock (11 → 12 tests): `hasRoute` true, real payload → 403 + `FORBIDDEN` + exact message, empty body → 403, no `set-cookie`, no `accessToken`/`user`, two emails → deep-equal bodies |
| `backend/scripts/smoke.ts` | 3 checks in the existing `auth` domain (58 → 61): register → 403 + `FORBIDDEN`, then login with those credentials → 401 |
| `README.md` | API table row now says `POST /auth/register` (retained; always `403` — accounts are invite-only) |
| `process/context/auth/jwt-cookie-flow.md`, `all-auth.md` | Route list, policy users and the open-follow-up paragraph now describe the closed endpoint and the legacy-account gap |

**Public message:** `Self-registration is disabled. Accounts are created by invitation only.`

**Not changed (deliberately):** route path, public (no `authenticate`) status, absence of a route-level limiter (the handler does no I/O; the global `RATE_LIMIT_MAX` limiter still bounds volume), the inert `/auth/register` entry in `frontend/app/lib/api/client.ts:99-106`, `POST /users` optional-password admin path, demo mode, and every frontend file (byte-identical to HEAD).

Diff: **6 files, +57 / −46**.

## 3. Gate results (EVL, re-run independently on 26-11-26)

| Gate | Result |
|---|---|
| `npm run typecheck` | ✅ 0 |
| `npm run lint` | ✅ 0 |
| `npm run test --workspace @lumina/backend` | ✅ 13 files / **112 tests** (`contract.test.ts` 11 → 12) |
| `npm run test --workspace @lumina/frontend` | ✅ 14 files / 87 tests (unchanged) |
| `npm run smoke` | ✅ 18/18 domains, **1063 checks**; `auth` **61**; team-edits 224, invites 131, library 170 |
| `npm run e2e` (API) | ❌ **31/33** — `cache-keys.spec.ts:25`, `no-demo-seed.spec.ts:99`; both `QuotaExceededError` on `lumina-school:api-cache` (see §4) |
| `npm run e2e:demo` | ✅ 6/6 |
| `git diff --check` | ✅ 0 |
| `validate-plan-inventory.mjs` | ✅ `failures: []` (4 pre-existing umbrella/stub warnings) |
| `validate-context-discovery.mjs` | ⚠️ exit 1 on the documented `.agents/skills` non-symlink deviation only |
| `validate-all-context.mjs` | ✅ `failures: []`, `warnings: []` |

**Live HTTP probe** (real backend on `PORT=4000`, stopped afterwards; port verified free):

- `POST /auth/register` with a realistic payload → `403`, `code: FORBIDDEN`, exact message; **no `Set-Cookie`**
- empty body, no JSON content-type → `403` (parser never reached)
- two different emails → **byte-identical** bodies (no existence oracle)
- login with the credentials just "registered" → `401` (no usable account)
- responses **0.73–3.12 ms**, versus 490 ms for the 5.64 MB bootstrap on the same process → the handler performs no database work

## 4. The one red gate, and why it ships

`npm run e2e` API is red, and **not** because of this change:

- `frontend/**` is byte-identical to HEAD; no e2e spec references `/auth/register`.
- Both failing traces show `QuotaExceededError: Failed to execute 'setItem' on 'Storage': Setting the value of 'lumina-school:api-cache' exceeded the quota`, raised in `store.save ← hydrateSchool ← loadSchoolFromApi`.
- Measured cause: dev `lumina` bootstrap = **5,914,502 bytes (5.64 MB)** against a ~5 MB localStorage origin quota (976 users / 154 courses / 1594 lessons / 171 library items / 584 attachments).
- `account-invites.spec.ts` timed out in the EXECUTE run and passed in the EVL run — same root cause (hydration consumes the 180 s budget).

**User decision (26-11-26):** accept as a known environmental gap; record it (`e2e-api-cache-quota_NOTE_26-11-26.md`) and let **Phase 06 CI** prove the 33-case API gate against a fresh seeded database. No dev-data prune and no cache change in this pass.

## 5. Review findings (approved-with-concerns)

| # | Severity | Finding |
|---|---|---|
| N1 | environmental | e2e API red from the 5.64 MB dev bootstrap vs localStorage quota; masked the API gate. Accepted; Phase 06 CI covers it |
| N2 | flake | `account-invites.spec.ts` 180 s timeout in EXECUTE, passed in EVL; same root cause as N1 |
| N3 | by design | exact message literal asserted in one tier (`contract.test.ts`), smoke asserts the code only |
| N4 | accepted | no gate proves "no row written"; handler has no DB call and answers < 4 ms; a disposable DB (Phase 06) could assert it |
| N5 | accepted | Fastify answers `400` to syntactically invalid JSON before the handler; non-oracle |
| N6 | accepted | pre-26-11-26 self-registered accounts remain active, unmarked, invisible to managers |
| N7 | process | the high-risk pack was missing at EXECUTE hand-off (PVL required it but the execute-agent instructions never listed it); written during EVL; template gap to fix |
| N8 | nit | README table cell is longer than its neighbours; Phase 06 rewrites the table anyway |

Full pack: `harness/public-self-register-disable/{risk-gate,context-snippets,verification,adversarial-validation,review-decision}.json` (5 files, valid JSON).

## 6. Backlog produced / retired

- **Retired:** `public-self-register-decision_NOTE_25-11-26.md` → `status: RESOLVED 26-11-26`, `## Resolution` added, moved into this task folder.
- **New:** `backlog/legacy-self-registered-accounts_NOTE_26-11-26.md` — pre-26-11-26 rows, no marker, invisible to managers.
- **New:** `backlog/e2e-api-cache-quota_NOTE_26-11-26.md` — dev-school volume overflows localStorage; freshen the DB or make the cache quota-aware; Phase 06 CI must run the API suite on a fresh seed.
- **New:** `backlog/pvl-high-risk-pack-instruction_NOTE_26-11-26.md` — N7 template gap.

## 7. Process / context updates

- Umbrella `## Current Execution State` + `## Resume and Execution Handoff`: follow-up #2 done; next is follow-up #3 (per-sender invite limit), then Phase 06.
- `phase-blast-radius-registry.md`: pre-06 addendum for this task (claims, no migration — `0008` stays free, sequential overlap).
- `process/context/all-context.md`: care-area + open-work bullets (two follow-ups → one).
- `process/context/tests/all-tests.md`: backend 111 → 112, `contract.test.ts` 11 → 12, smoke 1060 → 1063 with `auth` 58 → 61, e2e total corrected to 39 (33 API + 6 demo) with `account-invites.spec.ts` added and `auth.spec.ts` corrected to 5.
- `process/context/auth/*`: already updated in EXECUTE.

## 8. What this does not prove

- That no external consumer ever posts to the old URL (user-confirmed none; the loud 403 is the mitigation).
- That no database row was written (behavioral proof only: 401 login + no DB call in the handler).
- That the API e2e suite is green on this machine's dev data — it is not, by design of this decision.
- Anything about legacy self-registered accounts beyond their existence: they are unmarked and cannot be enumerated without a heuristic.

## 9. Verification pointers

- `harness/public-self-register-disable/verification.json` — 11 gates, 7 confirmed claims, live probe numbers.
- `harness/public-self-register-disable/adversarial-validation.json` — 13 scenarios, 6 with recorded residuals.
- `harness/public-self-register-disable/review-decision.json` — verdict, N1–N8, residuals, user decision.

**Next:** pre-Phase-06 follow-up #3 — `backlog/per-sender-invite-limit_NOTE_25-11-26.md` (RESEARCH first), then Phase 06.
