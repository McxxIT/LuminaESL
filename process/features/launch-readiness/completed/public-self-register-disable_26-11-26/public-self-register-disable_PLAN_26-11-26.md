---
name: plan:public-self-register-disable
description: "Pre-Phase-06 follow-up #2: keep POST /auth/register but always reject with 403 FORBIDDEN (invite-only school), delete the unused registerSchema, lock it with a contract test and one smoke check, and document the legacy self-registered accounts as a known gap"
date: 26-11-26
metadata:
  node_type: memory
  type: plan
  feature: launch-readiness
  phase: pre-06
---

# Public Self-Register Disable — `POST /auth/register` Always Answers `403`

Date: 26-11-26
Status: COMPLETE (26-11-26) — PVL CONDITIONAL PASS, EXECUTE S1-S4 done, EVL approved-with-concerns; e2e API gate accepted as a known environmental gap by user decision; archived to `completed/public-self-register-disable_26-11-26/`
Complexity: SIMPLE (one route body replaced, one schema deleted, one test added, one optional smoke check, doc/README wording; no schema, no migration, no dependency, no env key, no frontend code)
**Related program:** lumina-v1-finish — pre-Phase-06 follow-up #2 of 3 (follow-up #1 manager-team-edits VERIFIED and archived; follow-up #3 per-sender invite limit runs next, then Phase 06)
**Umbrella plan (context only, not modified by this plan until UPDATE PROCESS):** `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md`
**Backlog item retired by this plan:** `process/features/launch-readiness/backlog/public-self-register-decision_NOTE_25-11-26.md` (status OPEN, HIGH-ish; moves to `completed/` with the report)
**Report destination:** `process/features/launch-readiness/completed/public-self-register-disable_26-11-26/public-self-register-disable_REPORT_26-11-26.md`

TL;DR: `POST /api/v1/auth/register` is the last account path outside the invite model: an anonymous caller can create an active `student` with a self-chosen password, and a duplicate email answers `409`, which is an unauthenticated email-existence oracle. After this fix the route stays at the same URL but every request — with any body — answers `403 FORBIDDEN` with one fixed, generic message, before any body read, database access, session or cookie. `registerSchema` is deleted, `conflict` is dropped from the imports, a DB-free contract test and one smoke check lock the behavior, and the accounts created by the old path are left untouched and recorded as a known gap. Zero frontend changes.

---

## Overview

Research (26-11-26, verified in this session) established the exact current state:

- `backend/src/routes/auth.ts:231-258` is the handler; `registerSchema` at `auth.ts:46-58`; `conflict` imported at `auth.ts:18` and used only at `auth.ts:239`.
- Today it 409s on a duplicate email, scrypt-hashes the password, inserts a `users` row hardcoded `role: "student"` with default `status: "active"`, inserts an empty `student_profiles` row with no `managerId`, then `issueSession` → `201` with an access JWT and a refresh-token cookie. No activity row, no email, no manager, no enrollment.
- No route-specific rate limit exists (only the global `RATE_LIMIT_MAX` plugin limiter at `backend/src/app.ts:120`).
- ZERO consumers: no frontend register function (`frontend/app/lib/api/auth.ts` has none); one dead public-path allowlist entry at `frontend/app/lib/api/client.ts:99-106`; no signup UI (`LoginScreen.tsx` is login + invite note only); no backend vitest / contract / smoke / e2e assertion anywhere; `README.md:86` advertises the endpoint; docs at `process/context/auth/jwt-cookie-flow.md:15,25,57` and `process/context/auth/all-auth.md:52`.
- The archived account-invites review already recorded the oracle explicitly: "Information disclosure: email enumeration via 409 on manager create | ACCEPTED: `/auth/register` already exposes duplicate emails" (`process/features/launch-readiness/completed/account-invites_25-11-26/account-invites_PLAN_25-11-26.md:219`). This plan closes that accepted residual.
- Demo mode never calls the backend (`frontend/app/lib/auth/mode.ts:6-17`), so a backend-only change cannot affect demo parity.
- Adjacent exception KEPT and not changed: `POST /users` optionally accepts a `password` and creates an `active` account with no invite; it is admin/manager-authenticated and smoke locks it (`backend/scripts/smoke.ts:1598-1604`).

Read first for context: `process/context/all-context.md`, `process/context/auth/{all-auth,jwt-cookie-flow,roles-and-scope}.md`, `process/context/tests/all-tests.md`.

## Purpose

1. Remove the last unauthenticated account-creation path so every account in an API-mode deployment originates from an invitation (or from an authenticated admin/manager action).
2. Keep the public URL stable and self-describing: the same path answers `403 FORBIDDEN` instead of disappearing into a generic 404, so an old client gets an explicit refusal.
3. Eliminate the unauthenticated duplicate-email oracle: no request may reveal whether an email exists.
4. Leave the historical rows created through the old path untouched, and record them as a documented known gap rather than mutating data.

## Decision Summary

**Chosen approach:** keep the route, replace its body with an unconditional `throw forbidden(...)`, delete `registerSchema`, and lock the behavior with a DB-free contract test plus one smoke check.

| # | Decision | Rationale |
|---|---|---|
| D1 | Keep `POST /auth/register` and always answer `403 FORBIDDEN` (do not delete the route) | User decision. A stable public URL that explicitly refuses is observable and diagnosable; a deleted route would answer the global 404 handler (`backend/src/app.ts:101-108`) with `NOT_FOUND`, which is indistinguishable from a typo and gives no policy signal. |
| D2 | **Reject before reading or validating the body** — no `schema.parse`, no `request.body` access, no route schema | Reject-first removes the validation oracle entirely: a 400-vs-403 difference would let a caller probe payload shape, and a duplicate-email 409 (today) leaks account existence. With reject-first there is nothing to validate and nothing to leak. |
| D3 | **Delete `registerSchema`** (`auth.ts:46-58`) and drop `conflict` from the `errors` import (`auth.ts:18`) | Both become unused; `@typescript-eslint/no-unused-vars` is `error` in `backend/eslint.config.mjs:15-18`, so `npm run lint` would fail. `passwordSchema` stays imported: `setPasswordSchema` (`auth.ts:61-66`) still uses it. |
| D4 | Response shape reuses `forbidden(...)` from `backend/src/lib/errors.ts:28-30`, i.e. `{ error: { code: "FORBIDDEN", message } }` | One error vocabulary for the whole API; no new helper, no new code, no new status. |
| D5 | **Exact message string:** `Self-registration is disabled. Accounts are created by invitation only.` | Generic and policy-only. It never mentions the email, never distinguishes new/existing addresses, and never hints at internals (no schema names, no "contact support", no timing hints). Defined once as `const PUBLIC_REGISTER_DISABLED_MESSAGE` in `auth.ts`; the contract test repeats the literal on purpose (the test is the contract). |
| D6 | **Keep** the `/auth/register` entry in `frontend/app/lib/api/client.ts:99-106`, and change no frontend file | The path still exists and is still public (it just always refuses), so the allowlist entry stays semantically correct. It is inert either way: the client refreshes only on `401`, and this route answers `403`. Recorded as intentional so a future cleanup does not "fix" it. |
| D7 | **No new rate limit** on the rejecting route | The handler performs no I/O, no hashing and no database work, so it is cheaper than any 404. The global `RATE_LIMIT_MAX` limiter (`app.ts:120`, default 300/min) already bounds request volume, and a route-specific limit would add config surface plus a new env consumer that every test harness would then have to override (see `AUTH_RATE_LIMIT_MAX` precedent). |
| D8 | **Legacy accounts untouched** — no UPDATE, no archive, no migration | User decision. Rows created by the old path are indistinguishable from other data at rest, they carry no marker, and rewriting them is a data migration with more risk than the gap it closes. Recorded as a known gap (see Known Gaps). |
| D9 | Regression lock = **one new `it` block in `backend/tests/contract.test.ts`** (DB-free, modelled on the `set-password` test at `contract.test.ts:260-286`) + **one optional smoke check** in the `auth` domain | The contract test proves the route exists and refuses with the fixed shape; smoke proves no account is actually created, which needs a database. Backend vitest stays DB-free by design. |
| D10 | No `410 Gone`, no `501`, no approval/email-verification path, no feature flag | `410` would say "this used to exist", which is true but adds a new status code to an API that has none (`errors.ts` has no 410/501 helper); an approval or verification flow is a product feature that contradicts the invite model and would need `auth_tokens` work; a flag would leave the insecure branch reachable. |

**Rejected alternatives (explicit):**

- **Delete the route → 404.** Rejected by the user. It also produces the generic `NOT_FOUND` body and hides the policy.
- **`410 Gone`.** Rejected: semantically accurate but introduces a new status code and a new helper for no caller benefit; no client distinguishes 403 from 410 here.
- **Keep it active, add admin approval or an email-verification token.** Rejected: duplicates the invite model that already exists (`auth_tokens`, `invited` status, 72 h single-use links) and keeps an unauthenticated account-creation surface.
- **Keep as is and document only.** Rejected: leaves an anonymous `active`-student creation path and the duplicate-email oracle in a school that is otherwise invite-only.
- **Parse-then-403** (validate the body first, `400` on malformed payloads). Rejected: needs the schema we are deleting and re-introduces a body-shape oracle for no benefit.

**Recorded nuance (honest scope of "reject before body parsing"):** Fastify's JSON content-type parser runs before the handler, so a syntactically invalid JSON body is answered by the framework with `400` (`error.code` from Fastify, e.g. `FST_ERR_CTP_INVALID_JSON_BODY`) instead of our `403`. That path is not an account oracle (it depends only on the caller's own bytes) and creates nothing. The alternative — a route-level `onRequest` hook that throws before parsing — was considered and rejected as extra machinery for no security gain. Accepted residual, listed under Known Gaps.

## Phase Completion Rules

- **CODE DONE** = S1-S4 implemented, `npm run typecheck`, `npm run lint`, backend vitest, frontend vitest, `npm run smoke` and `npm run e2e` green, `git diff --check` clean, `git status --porcelain -- backend/src/db` empty.
- **VERIFIED** = an independent vc-tester EVL run confirms the same gates plus the harness validators, and the report is written to the report destination. No user-gated hard-stop step exists in this plan (no real mail, no migration, no data mutation), so a fully green EVL run can be marked VERIFIED.
- S5 (process artifacts: backlog resolution, umbrella state, registry addendum, `all-context.md` / `all-tests.md` final counts) belongs to UPDATE PROCESS and is never counted as EXECUTE completion.
- The legacy-account gap is recorded, never counted as PASS.

## Entry Gate

- Phase 05 VERIFIED (execution commit `5c1b4b9`); pre-Phase-06 follow-up #1 manager-team-edits VERIFIED and archived in `process/features/launch-readiness/completed/manager-team-edits_26-11-26/`.
- Working tree clean at `19b36b0` (`git status --porcelain` empty, verified 26-11-26). `frontend/AGENTS.md` is auto-managed by `next dev`; if it reappears modified, leave it alone and never commit it as part of this plan.
- Migrations `0001`-`0007` applied on dev `lumina`; this plan adds none (next free number stays `0008`).
- Baseline to keep or beat: backend vitest **13 files / 111 tests**; frontend vitest **14 files / 87 tests**; smoke **18 domains / 1060 checks**; e2e **33 API + 6 demo**; `npm run typecheck` + `npm run lint` exit 0; the five harness validators listed in Verification Evidence at their documented expected outcomes (two of them exit 1 in this checkout solely on the accepted `.agents/skills` non-symlink deviation).
- Code anchors re-verified 26-11-26 (see Resume and Execution Handoff).

## Blast Radius

**One backend source file, one backend test file, one optional script, three docs, one README row.** No schema, no migration, no dependency, no env key, no new route, no frontend file.

- Risk class: auth/identity, public API contract (a public endpoint's response changes from `201`/`409`/`400` to a uniform `403`). Minimum tier Hybrid for the behavioral claim (smoke), Fully-Automated for the contract.
- No data mutation of any kind. No secret, token, cookie or email surface is touched.
- Overlap: `backend/src/routes/auth.ts` is also touched by Phase 03 (done) and is not in the per-sender-invite-limit follow-up's file list (`backend/src/routes/users.ts`, `backend/src/lib/invites.ts`, `backend/scripts/smoke.ts`); `backend/scripts/smoke.ts` and `backend/tests/contract.test.ts` are shared with that follow-up and with Phase 06 (which only runs them). Strictly sequential; no shared edit region with Phase 06's Docker/CI files.

## Touchpoints

| File | Change |
|---|---|
| `backend/src/routes/auth.ts` | `:231-258` handler body replaced with the unconditional 403; `registerSchema` (`:46-58`) deleted; `conflict` removed from the `:18` import and `forbidden` added; new `PUBLIC_REGISTER_DISABLED_MESSAGE` constant. Nothing else in the file changes. |
| `backend/tests/contract.test.ts` | One new `it` block after the set-password test (`:260-286`): `hasRoute` true, `403` + `code: "FORBIDDEN"` + exact message for a well-formed body and for an empty body, no `set-cookie`, no `accessToken`/`user` in the body. |
| `backend/scripts/smoke.ts` (optional, recommended) | Three checks at the top of `authScenario()` (`:1203`), before the fixture user is created: register attempt → `403` `FORBIDDEN`; login with the same credentials → `401` (no usable account was created). No new domain, no helper change. |
| `README.md` | `:86` Auth row: `POST /auth/register` annotated as retained but always `403`. |
| `process/context/auth/jwt-cookie-flow.md` | `:15` route list, `:25` password-policy consumers, `:57` open follow-ups. |
| `process/context/auth/all-auth.md` | `:52` known-gaps sentence (drop "public `POST /auth/register` sits outside the invite model"). |
| `process/context/all-context.md` | Account-creation care-area line + Open Questions bullet (self-register closed; next follow-up is the per-sender invite limit). |
| `process/context/tests/all-tests.md` | `contract.test.ts` coverage row (**11 → 12** tests — the file measures 11 today, not 10), totals (111 → 112), smoke checks (1060 → 1063 if S3 is taken; `auth` domain 58 → 61), new "Last Verified Test Run" entry, and the stale "41 tests" e2e total (33 + 6 = 39). |
| `process/features/launch-readiness/backlog/public-self-register-decision_NOTE_25-11-26.md` | Status → RESOLVED with the chosen approach, then moved to `completed/` with the report. |
| `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md` | `## Current Execution State` + `## Resume and Execution Handoff` (follow-up #2 done, next is per-sender invite limit). |
| `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-blast-radius-registry.md` | New "Pre-06 public-self-register-disable (addendum 26-11-26)" row/section. |

**NOT touched:** `frontend/**` (including `frontend/app/lib/api/client.ts` and `LoginScreen.tsx`), `backend/src/routes/users.ts`, `backend/src/lib/{errors,password,invites,activity}.ts`, `backend/src/db/*`, `backend/src/app.ts`, `backend/src/plugins/*`, `package.json` / `package-lock.json`, env files, any archived plan/report.

## Implementation Checklist

### S1 — Auth route: unconditional 403 and schema/import cleanup (`backend/src/routes/auth.ts`)

- [ ] S1.1 Delete `registerSchema` (`:46-58`). Keep `passwordSchema` (still used by `setPasswordSchema` at `:61-66`).
- [ ] S1.2 Add the constant next to the other module constants (near `MAX_KEY_PART`, `:44`):
      `const PUBLIC_REGISTER_DISABLED_MESSAGE = "Self-registration is disabled. Accounts are created by invitation only.";`
- [ ] S1.3 Replace the whole handler (`:231-258`) with a sync handler that throws immediately — no `request`/`reply` params, no body access, no schema, no rate-limit config:
      ```ts
      // Public self-registration is closed: the school is invite-only. The route is kept
      // so the public URL answers explicitly instead of a generic 404. No body is read,
      // so there is no validation oracle and no schema.
      app.post("/register", () => {
        throw forbidden(PUBLIC_REGISTER_DISABLED_MESSAGE);
      });
      ```
- [ ] S1.4 Import `forbidden` instead of `conflict` on `:18`: `import { AppError, forbidden, unauthorized } from "../lib/errors";`. Then grep `auth.ts` for `conflict` (must be zero hits) and for `hashPassword` / `studentProfiles` / `verifyPassword` / `passwordSchema` / `logActivity` — each must still have at least one remaining use before you consider the import list final.
- [ ] S1.5 Gate: `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/backend`.

### S2 — Contract test lock (`backend/tests/contract.test.ts`)

- [ ] S2.1 Add one `it` block after the set-password test (`:286`), same DB-free `buildApp({ env })` + `app.inject` style:
      - `expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/register" })).toBe(true);` (the URL stays stable by contract)
      - inject with a well-formed payload (`{ name: "Nobody", email: "nobody@example.com", password: "Password123!" }`) → `statusCode === 403`, body `toMatchObject({ error: { code: "FORBIDDEN", message: "Self-registration is disabled. Accounts are created by invitation only." } })`, `response.headers["set-cookie"]` `undefined`, body has no `accessToken` and no `user` key.
      - inject with no payload → `403` and the same `code`.
      - inject a second time with a **different** email and assert the two response bodies are identical (`JSON.stringify` equality) — this is the no-oracle assertion.
- [ ] S2.2 Do **not** attempt a "no user row created" assertion here: the suite is DB-free and the handler never reaches the driver. That claim is proven in S3.
- [ ] S2.3 Gate: `npm run test --workspace @lumina/backend` (expect 13 files / 112 tests).

### S3 — Smoke check, optional but recommended (`backend/scripts/smoke.ts`)

- [ ] S3.1 At the top of `authScenario()` (`:1203`), before the `pwuser` fixture is created, using the existing `call(null, ...)` helper and a `smoke-{runId}-` email from `emailFor`:
      ```ts
      const regEmail = emailFor("reg");
      const reg = await call(null, "POST", "/auth/register", { name: "Smoke reg", email: regEmail, password });
      expectStatus(reg, 403, "public register is refused");
      check(errorCode(reg) === "FORBIDDEN", `public register code: ${JSON.stringify(reg.body)}`);
      const regLogin = await call(null, "POST", "/auth/login", { email: regEmail, password });
      expectStatus(regLogin, 401, "no account was created by a public register attempt");
      ```
- [ ] S3.2 Do not add a `set-cookie` assertion here: the smoke `Res` type (`smoke.ts:155`) carries only `status` and `body`, and extending the helper is out of scope. That assertion lives in S2.
- [ ] S3.3 If S3 is declined, record "smoke check not added" in the report and keep the baseline at 1060 checks; the "no account created" claim then rests on the removed code path plus S2 (state that explicitly).
- [ ] S3.4 Gate: `npm run smoke` (18 domains; expect 1063 checks with S3).

### S4 — Docs and README (`README.md`, auth context docs)

- [ ] S4.1 `README.md:86`: keep the endpoint listed but annotate it, e.g. `POST /auth/register` (retained; always `403` — accounts are invite-only).
- [ ] S4.2 `process/context/auth/jwt-cookie-flow.md:15`: replace the `/register` description with "`/register` (retained public URL, always `403 FORBIDDEN`; no schema, no session, no account)". `:25`: remove `/auth/register` from the `passwordSchema` consumer list (it is now `POST /users`, change-password, reset, set-password). `:57`: drop the public-register follow-up and note the legacy-account gap.
- [ ] S4.3 `process/context/auth/all-auth.md:52`: remove "public `POST /auth/register` sits outside the invite model" from the open-gaps sentence and add "self-registration is closed (403); accounts created before 26-11-26 remain".
- [ ] S4.4 Expected-count updates: backend vitest 112, smoke 1063 (or 1060 if S3 declined). Exact EVL numbers are reconciled in S5.
- [ ] S4.5 Gate: `git diff --check` and a read-back of every edited sentence for accuracy.

### S5 — Process artifacts (UPDATE PROCESS, not EXECUTE)

- [ ] S5.1 Backlog note `public-self-register-decision_NOTE_25-11-26.md`: status → RESOLVED 26-11-26 with the chosen approach (keep + 403), the rejected options, and the legacy-account gap; move it into `completed/public-self-register-disable_26-11-26/` with the plan and report.
- [ ] S5.2 Umbrella `## Current Execution State` + `## Resume and Execution Handoff`: follow-up #2 done; next action is RESEARCH for `per-sender-invite-limit`; validator run line updated.
- [ ] S5.3 `phase-blast-radius-registry.md`: add the pre-06 addendum (claimed files, no migration, sequential overlap note with the per-sender-limit follow-up and Phase 06).
- [ ] S5.4 `process/context/all-context.md` (care-area + Open Questions) and `process/context/tests/all-tests.md` (per-file row, totals, last-verified entry with the EVL numbers).
- [ ] S5.5 Run the four harness validators listed in Verification Evidence.

## Public Contracts

- **Changed endpoint:** `POST /api/v1/auth/register` (public, unauthenticated). New behavior: **`403` with `{ error: { code: "FORBIDDEN", message: "Self-registration is disabled. Accounts are created by invitation only." } }` for every well-formed request, regardless of body shape, and for a request with no body.** No `Set-Cookie`, no `accessToken`, no `user`, no database read, no activity row, no account. The `400`/`409`/`201` responses of the old implementation are gone.
- **Unchanged:** every other auth route (`/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, `/auth/change-password`, `/auth/set-password`) and their rate limits; `POST /users` including its optional-password admin/manager path; bootstrap keys (18) and `SCHOOL_SCHEMA_VERSION` 3; DB schema and migrations; env contract; frontend behavior in both modes.
- **Frontend contract:** no code change. `frontend/app/lib/api/client.ts:99-106` keeps `/auth/register` in the public-path allowlist deliberately — the path is still public and still answers without a session; the entry is inert because the client refreshes only on `401`.
- **Demo mode:** unchanged and unaffected (demo never calls the backend).

## Acceptance Criteria

| ID | Criterion |
|---|---|
| AC-1 | `POST /api/v1/auth/register` exists (`hasRoute` true) and answers `403` with `code: "FORBIDDEN"` and the exact fixed message for a well-formed payload and for an empty body; no `Set-Cookie` header; no `accessToken`/`user` in the body. |
| AC-2 | No account is created: a `POST /auth/register` attempt followed by `POST /auth/login` with the same credentials answers `401`. |
| AC-3 | No duplicate-email oracle: two requests with different emails produce byte-identical `403` bodies, and no request distinguishes an existing from a new address. |
| AC-4 | All other auth routes behave exactly as before (login, refresh, logout, me, change-password, set-password) and the admin `POST /users` optional-password path is untouched. |
| AC-5 | Demo mode and the whole frontend are unaffected: zero frontend file changes, frontend vitest and the demo e2e suite green. |
| AC-6 | Static soundness: typecheck, lint, `git diff --check` clean; no schema, migration, dependency or env change. |
| AC-7 | Docs and README describe the new contract, and the legacy accounts created before 26-11-26 are documented as a known gap with no data mutation. |

## Verification Evidence

| Gate / Scenario | Strategy | Proves SPEC criterion |
|---|---|---|
| `npm run test --workspace @lumina/backend` — new `contract.test.ts` block (`hasRoute`, 403 + `FORBIDDEN` + exact message, empty body, no `set-cookie`, no session payload) | Fully-Automated | AC-1 |
| Same test: two different emails → identical response bodies | Fully-Automated | AC-3 |
| `npm run smoke` — `auth` domain: register → 403 `FORBIDDEN`, then login with the same credentials → 401 | Hybrid (local Postgres + `backend/.env`) | AC-2 |
| `npm run test --workspace @lumina/backend` + `npm run smoke` (`auth`, `invites`, `profile`, `team-edits` domains) + `npm run e2e` (`auth.spec.ts`, `account-invites.spec.ts`) | Hybrid | AC-4 |
| `npm run test --workspace @lumina/frontend` + `npm run e2e` (demo suite, 6 tests) + `git status --porcelain -- frontend` empty | Hybrid + Fully-Automated | AC-5 |
| `npm run typecheck`, `npm run lint`, `git diff --check`, `git status --porcelain -- backend/src/db` (empty), `git diff --stat -- package.json package-lock.json backend/package.json frontend/package.json` (empty) | Fully-Automated | AC-6 |
| Diff read-back of `README.md`, `jwt-cookie-flow.md`, `all-auth.md`, backlog note | Agent-Probe | AC-7 |
| `node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/launch-readiness/active/public-self-register-disable_26-11-26/public-self-register-disable_PLAN_26-11-26.md` | Fully-Automated | artifact integrity |
| `node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs` | Fully-Automated | plan inventory |
| `node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs` | Fully-Automated — expected: exit 1 with the single `.agents/skills does not resolve to .claude/skills` failure (documented accepted deviation, `AGENTS.md`); counted green only if no other failure appears | context routing |
| `node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs` | Fully-Automated | context structure |
| `node .claude/skills/vc-audit-vc/scripts/validate-skills.mjs` — expected: the `.agents/skills` tree is a tracked copy rather than a symlink; this is a documented accepted deviation in `AGENTS.md`, not a regression | Fully-Automated (accepted deviation) | harness integrity |

## Exit Gate

```powershell
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend        # expect 13 files / 112 tests
npm run test --workspace @lumina/frontend       # expect 14 files / 87 tests (no frontend change)
npm run smoke                                   # expect 18 domains / 1063 checks (1060 if S3 declined)
# pre-e2e port check: netstat -ano | findstr ":3000 :3100 :4000" must print no listener; else STOP and ask
npm run e2e                                     # expect 33 API + 6 demo
git diff --check
git status --porcelain -- backend/src/db        # must print nothing (no schema change)
git diff --stat -- package.json package-lock.json backend/package.json frontend/package.json   # must print nothing
git status --porcelain -- frontend              # must print nothing (no frontend change)
node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/launch-readiness/active/public-self-register-disable_26-11-26/public-self-register-disable_PLAN_26-11-26.md
node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs
node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs   # exit 1: only `.agents/skills` non-symlink (accepted deviation)
node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs      # failures: []
node .claude/skills/vc-audit-plans/scripts/validate-umbrella-state.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md   # S5 only: failures: []
node .claude/skills/vc-audit-vc/scripts/validate-skills.mjs   # .agents/skills non-symlink is an accepted deviation
```

- [ ] `POST /auth/register` answers `403 FORBIDDEN` with the fixed message for every well-formed request, and the contract test asserts **no `Set-Cookie` on the 403**.
- [ ] **No duplicate-email oracle remains unauthenticated** anywhere in the auth surface (the old `409 Email is already registered` is gone; two different emails produce identical bodies).
- [ ] `registerSchema` is gone and `conflict` is no longer imported in `auth.ts`; typecheck and lint exit 0.
- [ ] No account can be created by an anonymous caller (`login` after a register attempt is `401`).
- [ ] All other auth routes and the admin `POST /users` optional-password path are unchanged and green.
- [ ] **Legacy accounts created through the old path are documented as a known gap** in the report and in `process/context/auth/all-auth.md`, with no DB mutation performed.
- [ ] README and the auth context docs describe the retained-but-refusing endpoint.
- [ ] EVL recorded exact counts (backend 112 tests, smoke 1063 or 1060, e2e 33 + 6) and the report is written to the report destination.

## Known Gaps / Accepted Residuals

1. **Legacy self-registered accounts are untouched.** Rows created before 26-11-26 remain `active` students with a self-chosen password, an empty `student_profiles` row, no `managerId` and no enrollment. They can still sign in; they do not appear on any manager's team (team scope derives from `managerId`/enrollment); an admin sees them. No marker exists to identify them, so no automated cleanup is possible without a heuristic. Accepted by user decision; documented in the report and the auth context docs.
2. **Admin `POST /users` keeps its optional-password path.** An authenticated admin (or manager for teachers/students on their own team) can still create an `active` account without an invite. Admin-only by authorization, locked by smoke (`smoke.ts:1598-1604`); unchanged by this plan.
3. **A syntactically invalid JSON body is answered by Fastify's parser with `400`, not `403`.** Pre-handler, non-oracle (depends only on the caller's own bytes), creates nothing. Documented above under Decision Summary; the alternative `onRequest` hook was rejected for minimality.
4. **No way to prove the absence of external consumers.** User-confirmed on 26-11-26 (no external consumers post to the endpoint), and the repo has zero first-party callers, but a third party outside the repo cannot be disproved. The stable `403` is the mitigation: any such caller now fails loudly and explicitly instead of silently creating accounts.
5. **Smoke check count changes** if S3 is declined (1060 instead of 1063). Recorded, not a gap.
6. **No automated test asserts the absence of a database write.** The DB-free contract test cannot, and the smoke check proves "no usable account" rather than "no row at all". Accepted; the handler has no DB call to reach.

## Test Infra Improvement Notes

- `backend/tests/contract.test.ts` is DB-free by design; there is still no DB-backed vitest tier, so "no row was written" can only be shown indirectly (login 401). A disposable test database (Phase 06 compose) would let a direct row-count assertion run per commit.
- The smoke `Res` type (`smoke.ts:155`) exposes only `status` and `body`, so header assertions are impossible there. A tiny `headers` addition to the helper would let smoke assert `Set-Cookie` absence; out of scope here (contract test covers it), recorded for the Phase 06 smoke work.
- `backend/scripts/smoke.ts` remains the shared surface for the next follow-up and Phase 06: this plan adds three checks inside the existing `auth` domain and no new domain, so no coordination cost.

## Loop Progress

- [x] 1. RESEARCH — 26-11-26: handler `auth.ts:231-258`, schema `:46-58`, `conflict` only at `:239`; no route limit; zero consumers (no frontend function, one inert allowlist entry, no signup UI, no test); README `:86` and three auth docs advertise it; demo mode never calls the backend.
- [x] 2. INNOVATE — 26-11-26: keep + always `403` chosen; delete→404, `410 Gone`, keep-active-with-approval and parse-then-403 rejected (Decision Summary D1-D10).
- [x] 3. PLAN — 26-11-26: this file written.
- [x] 4. PVL — 26-11-26: contract written below (CONDITIONAL PASS, 10 plan corrections, 9 execute-agent instructions); signed by the user in the same session.
- [x] 5. EXECUTE — 26-11-26: S1-S4 implemented (6 files, +57/-46); backend 112 tests, smoke 1063 checks, demo e2e 6/6 green; `npm run e2e` API red on the dev-data quota gap (see EVL).
- [x] 6. EVL — 26-11-26: 11 gates re-run independently, 7 claims confirmed, live HTTP probe (403, no cookie, identical bodies, 401 login, 0.7-3.1 ms); review approved-with-concerns; high-risk pack written (review-decision.json). e2e API classified environmental; user accepted it as a known gap and deferred the proof to Phase 06 CI.
- [x] 7. UPDATE PROCESS — 26-11-26: report written, backlog note resolved and archived with this plan, umbrella + blast-radius registry + context + test-count docs reconciled, two new backlog notes (legacy rows, e2e cache quota), execution and process commits split.

## Validate Contract

Status: **CONDITIONAL PASS**
Date: 26-11-26
Gate: CONDITIONAL — 0 blocking defects; 10 plan corrections applied (expectation/count/consistency fixes only, no scope change); 9 execute-agent instructions; 6 accepted residuals. Safe to EXECUTE once the acceptance line at the bottom is signed.

**Parallel strategy:** sequential — 1 execute-agent (S1 → S4), then 1 independent vc-tester (EVL), then UPDATE PROCESS (S5). Signals 3/7 (S2 auth surface, S6 high-risk auth, S7 5+ files); dominant S6. Every step depends on the previous one (schema deletion gates lint; the constant gates both test tiers) and `backend/src/routes/auth.ts`, `backend/tests/contract.test.ts`, `backend/scripts/smoke.ts` are single-writer files. Fan-out costs more than the ~1-file change.

### V1–V7 gate table

| Gate | Verdict | Evidence (independently re-verified 26-11-26) |
|---|---|---|
| **V1 Scope & decision fidelity** | PASS | D1 (keep URL + always 403), D2 (reject before body read), D8 (legacy rows untouched), D9 (contract test + smoke), D10 (no 410/flag/approval flow) match the four binding user decisions. "Zero consumers" verified by grep: the only `auth/register` hits in code are `backend/src/routes/auth.ts:46,232`, `frontend/app/lib/api/client.ts:102`, `README.md:86`; `frontend/app/lib/api/auth.ts` has no register function; no `/auth/register` in `backend/scripts/smoke.ts`, `backend/tests/*`, or `frontend/e2e/**`. Admin password-on-create is explicitly out of scope and unchanged. |
| **V2 Requirement completeness** | PASS | Every RESEARCH touchpoint maps to a checklist step: handler (`S1.3`), schema+import (`S1.1/S1.4`), contract lock (`S2`), smoke (`S3`), README (`S4.1`), `jwt-cookie-flow.md:15,25,57` (`S4.2`), `all-auth.md:52` (`S4.3`), backlog note / umbrella / registry / `all-context.md` / `all-tests.md` (`S5`). All cited anchors exist: `auth.ts:18,44,46-58,61-66,231-258`; `errors.ts:28-30,36-38`; `app.ts:43-99,101-108,120`; `contract.test.ts:49-62,260-286,287`; `smoke.ts:155,183,219-225,1203,1598-1604,2271-2274`; `client.ts:99-106`; `README.md:86`; `all-auth.md:52`; `jwt-cookie-flow.md:15,25,57`; `all-context.md:279,370`. |
| **V3 Contract & test design** | PASS-WITH-CONDITIONS | New `it` fits exactly where claimed (`contract.test.ts` currently holds 11 `it` blocks and the single `describe` closes at `:287`). `buildApp({ env })` is DB-free (`:49-62`), `hasRoute` + `inject` + `set-cookie`-absent + two-email byte equality is a real no-oracle proof, and "no usable account" is correctly deferred to smoke. Count arithmetic verified: backend vitest today is **13 files / 111 tests** with `contract.test.ts` at **11**, so 112 total and a per-file **11 → 12** (plan said 10 → 11). Smoke: `expectStatus` calls `check` once (`smoke.ts:223-224`), `check` increments once (`:219-222`), `errorCode` increments **zero** (`:1190-1193`) → the three S3 statements add exactly **+3** (1060 → 1063). Conditions: (a) the empty-body case must **omit** `payload` entirely (a JSON content-type with an empty body answers `400 FST_ERR_CTP_EMPTY_JSON_BODY`, not 403); (b) do not run the new test red-first against the old handler (see instruction 4). |
| **V4 Safety & blast radius** | PASS | No migration, no schema, no dependency, no env key, no secret surface, no data mutation; `git status --porcelain -- backend/src/db` empty is a gate. Deleting the schema cannot strand another import: `AppError` still used at `auth.ts:139,212,397`, `hashPassword` at `:296,404`, `verifyPassword` at `:275,396`, `studentProfiles` at `:464`, `logActivity` at `:316,418`, `passwordSchema` at `:64`, `z` at `:63,68,74`. `conflict` is used only at `:239` (verified) and `forbidden` already exists. Demo mode cannot be affected: `frontend/app/lib/auth/mode.ts:6-17`, and the demo e2e spec asserts zero `/api/v1/` requests. |
| **V5 Evidence plan** | PASS-WITH-CONDITIONS | Tiers assigned correctly: fully-automated (contract test, typecheck, lint, diff/status checks, validators), hybrid (smoke + e2e), agent-probe (diff read-back of the four doc edits), known-gap (no DB-backed vitest tier). Hybrid gates are runnable **now** on this machine: TCP `localhost:5432` succeeds and `backend/.env` exists (checked 26-11-26, matching the 26-11-26 green EVL record in `all-tests.md`). `docker` is absent but no gate in this plan needs it (Docker is Phase 06 only). Conditions: `validate-context-discovery.mjs` **and** `validate-skills.mjs` both exit 1 in this checkout on the single `.agents/skills` non-symlink line — that is the deviation documented in `AGENTS.md`; any *other* failure text is a real regression. |
| **V6 Process/artifact correctness** | PASS-WITH-CONDITIONS | `validate-plan-artifact.mjs` on this file: `failures: 0, warnings: 0`. `validate-plan-inventory.mjs`: `failures: []` (its 4 "missing phase rules" warnings are pre-existing umbrella/stub noise). Frontmatter, Required sections, Loop Progress and placeholder removal are now consistent. Backlog resolution matches the newest repo precedent (`completed/manager-team-edits_26-11-26/manager-edit-team-member-403_NOTE_25-11-26.md`: note moves into the task folder, `status: RESOLVED <date> …` line + `## Resolution`, historical `## Gap`/`## Options` kept). Umbrella scope correctly limited to `## Current Execution State` + `## Resume and Execution Handoff`. Conditions: two stale context numbers to fix in S5 (see instruction 8) — `all-tests.md` "41 tests" (33 + 6 = **39**) and its per-spec table (omits `account-invites.spec.ts` = 3; lists `auth.spec.ts` as 3, actual 5). |
| **V7 Risk & residuals** | PASS-WITH-CONDITIONS | Six residuals are real and correctly accepted; each is recorded below with its location. Conditions: the legacy-row residual gets a durable backlog note (not just prose), and the message literal stays asserted in exactly one tier (contract test only — smoke asserts the code, so a wording future-change breaks one test by design, which is the point of a contract test). |

### Plan updates applied

- [x] **P1** — `Touchpoints` → `all-tests.md` row: per-file count corrected `10 → 11` ⇒ **`11 → 12`**, with the measured basis (`contract.test.ts (11 tests)` in a 13-file/111-test run on 26-11-26); added the `auth` domain `58 → 61` detail and the stale e2e "41" total to the S5 scope.
- [x] **P2** — `Entry Gate`: "the four harness validators" ⇒ **five** (the Verification Evidence table lists five) plus the documented-expected-outcome wording.
- [x] **P3** — `Verification Evidence` + `Exit Gate`: `validate-context-discovery.mjs` now records its expected outcome (exit 1, single `.agents/skills` non-symlink failure) instead of implying a green exit; `validate-umbrella-state.mjs` added as an S5 gate; `validate-all-context.mjs` expected `failures: []` made explicit.
- [x] **P4** — `Status` line: `awaiting PVL` ⇒ PVL written (CONDITIONAL PASS), awaiting user EXECUTE approval.
- [x] **P5** — `Loop Progress` step 4 annotated with the contract outcome; box intentionally left unchecked until the user accepts.
- [x] **P6** — `Resume and Execution Handoff`: `Validate-contract status: pending` ⇒ CONDITIONAL PASS.
- [x] **P7** — `Resume and Execution Handoff` next-step line: removed "S2 can be written red first" (a red-first run of the new test executes the **old** handler, which inserts a real `users` row whenever `lumina_test` is reachable — that would contradict the plan's own no-DB-mutation claim) and fixed the fallback gate instruction.
- [x] **P8** — Placeholder removed; this contract written (full V1–V7, gates, instructions, high-risk pack, backlog, residuals, approval line).
- [x] **P9** — `Resume and Execution Handoff`: `Last completed step` `step 3 PLAN` ⇒ `step 4 PVL (contract written, CONDITIONAL PASS)`.
- [x] **P10** — `Resume and Execution Handoff` closing line: "after the Validate Contract section is replaced with a PASS verdict" ⇒ "after the user signs the `Accepted by` line" (the contract is written; the remaining gate is user acceptance, not authorship).

No checklist step was added, removed, or re-scoped; no acceptance criterion changed.

### Execute-agent instructions

Line numbers shift as you edit — anchor on code text, not on the numbers below.

1. **S1 — handler + constant (`backend/src/routes/auth.ts`).** Add the constant directly below `const MAX_KEY_PART = 256;`:

   ```ts
   /** Fixed public message for the retired self-registration endpoint. */
   const PUBLIC_REGISTER_DISABLED_MESSAGE =
     "Self-registration is disabled. Accounts are created by invitation only.";
   ```

   Replace the entire `app.post("/register", async (request, reply) => { … });` block (currently `:231-258`) with:

   ```ts
     // Public self-registration is closed: the school is invite-only. The route is kept
     // so the public URL answers explicitly instead of a generic 404. No body is read,
     // so there is no validation oracle and no schema.
     app.post("/register", () => {
       throw forbidden(PUBLIC_REGISTER_DISABLED_MESSAGE);
     });
   ```

   The message text is exactly `Self-registration is disabled. Accounts are created by invitation only.` — one sentence pair, trailing period, no em dash, no email/contact hint. The route keeps its path, its public (no `authenticate`) status and its absence of a route-level rate limit.

2. **S1 — schema and import cleanup, proven by grep.** Delete `const registerSchema = z.object({ … });` (currently `:46-58`). Change the import to `import { AppError, forbidden, unauthorized } from "../lib/errors";`. Then run, in `backend/src/routes/auth.ts`, `rg -n "registerSchema|conflict" backend/src/routes/auth.ts` (expect **zero** hits) and `rg -n "hashPassword|verifyPassword|studentProfiles|passwordSchema|logActivity|AppError|z\." backend/src/routes/auth.ts` (expect at least one remaining hit for each; `z.` survives in `setPasswordSchema`/`loginSchema`).

3. **S2 — contract test (`backend/tests/contract.test.ts`).** Add one `it` inside the existing `describe("school contract", …)`, after the set-password block and before the closing `});` (currently `:287`), in the existing `buildApp({ env })` + `app.inject` style. Assertions, all of them:
   - `expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/register" })).toBe(true);`
   - well-formed payload `{ name: "Nobody", email: "nobody@example.com", password: "Password123!" }` → `statusCode === 403`, `body` `toMatchObject({ error: { code: "FORBIDDEN", message: "Self-registration is disabled. Accounts are created by invitation only." } })`, `response.headers["set-cookie"]` is `undefined`, and `body` has no `accessToken` and no `user` key (`expect(body).not.toHaveProperty("accessToken")`, same for `"user"`).
   - **no `payload` key at all** on the second inject (an empty object or an empty string with a JSON content-type is a different case — see instruction 3a) → `403` with the same `code`.
   - a third inject with a **different** email → `expect(third.json()).toEqual(first.json())` (deep equality of the whole body; this is the no-oracle assertion).
   - Do **not** assert "no row was created" here: the suite is DB-free by design. That claim belongs to S3.
   - 3a. For the empty-body case omit `payload` entirely. Passing `payload: ""` or `headers: { "content-type": "application/json" }` with no body is answered by Fastify's content-type parser with `400 FST_ERR_CTP_EMPTY_JSON_BODY` before the handler — a false red, not a product defect.

4. **S1 before S2 — never run this new test against the old handler.** A red-first run would execute the old route, which hashes a password and inserts `users` + `student_profiles` rows whenever the test `DATABASE_URL` (`lumina_test`) is reachable. Order is S1 → S2; no `git stash` tricks.

5. **S3 — smoke (`backend/scripts/smoke.ts`).** Insert at the top of `authScenario()` (currently `:1203`, before `const email = emailFor("pwuser")`), using the existing helpers only:

   ```ts
     const regEmail = emailFor("reg");
     const reg = await call(null, "POST", "/auth/register", { name: "Smoke reg", email: regEmail, password });
     expectStatus(reg, 403, "public register is refused");
     check(errorCode(reg) === "FORBIDDEN", `public register code: ${JSON.stringify(reg.body)}`);
     const regLogin = await call(null, "POST", "/auth/login", { email: regEmail, password });
     expectStatus(regLogin, 401, "no account was created by a public register attempt");
   ```

   No `set-cookie` assertion here (the `Res` type at `:155` has only `status`/`body`), no new domain, no helper change, `emailFor("reg")` is unused today (checked). Exactly three check increments, so the run must report **18/18 domains, 1063 checks** and `auth` must move 58 → 61. If the total is not 1063, the difference is an edit outside S3 — investigate before DONE; do not "fix" the expectation.

6. **S4 — README and auth context docs.** `README.md:86` (only register hit in that file — verified): keep the endpoint listed, append `(retained; always 403 — accounts are invite-only)`. `process/context/auth/jwt-cookie-flow.md:15`: `/register` described as "retained public URL, always `403 FORBIDDEN`; no schema, no session, no account". `:25`: drop `/auth/register` from the `passwordSchema` consumer list (leaving `POST /users`, change-password, reset, set-password). `:57`: drop the public-register follow-up, note the legacy-account gap. `process/context/auth/all-auth.md:52`: remove "public `POST /auth/register` sits outside the invite model" and add "self-registration is closed (403); accounts created before 26-11-26 remain". Change no other sentence; re-read each edited line for accuracy (`git diff --check` clean).

7. **S5 belongs to UPDATE PROCESS, not EXECUTE.** Do not touch the backlog note, umbrella, registry or context totals during S1–S4.

8. **S5 — durable capture (for the UPDATE PROCESS agent).** (a) `public-self-register-decision_NOTE_25-11-26.md`: `status: RESOLVED 26-11-26 …` + a `## Resolution` section (chosen approach, rejected options, legacy gap), then move it into `completed/public-self-register-disable_26-11-26/` with the plan and report — same shape as the archived `manager-edit-team-member-403_NOTE_25-11-26.md`. (b) Umbrella `## Current Execution State` (follow-up #2 done; next is per-sender invite limit) and `## Resume and Execution Handoff`. (c) `phase-blast-radius-registry.md`: `## Pre-06 public-self-register-disable (addendum 26-11-26)` with claims / no migration (`0008` stays free) / sequential-overlap note. (d) `all-context.md:279` care-area clause + `:370` Open Questions bullet (one follow-up left). (e) `all-tests.md`: line 17 BLUF count 111 → 112; line 96 heading; the `contract.test.ts` row (11 → 12); line 119 smoke 1060 → 1063 with `auth 58 → 61`; line 123 "41 tests: 33 API + 6 demo" → **39** and add `account-invites.spec.ts` (3) to the table, correcting `auth.spec.ts` to 5; a new "Last Verified Test Run" entry with the EVL numbers. (f) Phase 06 carry-in: keep the retained-but-403 wording when Phase 06 rewrites README clean-checkout steps.

9. **High-risk pack before DONE** (see below). If it is missing, say so explicitly; the work is not "ready" without `review-decision.json`.

**Do NOT touch:** any file under `frontend/**` (including `frontend/app/lib/api/client.ts:99-106` and `LoginScreen.tsx`); `backend/src/routes/users.ts` and the `POST /users` optional-password path; `backend/src/lib/{errors,password,invites,activity,refresh-tokens}.ts`; `backend/src/app.ts`; `backend/src/db/**`; `backend/src/plugins/**`; `package.json` / `package-lock.json` / any env file; demo mode; any archived plan or report; the umbrella YAML frontmatter (do not add one to make `validate-umbrella-artifact.mjs` pass — that validator has two pre-existing failures on the umbrella file: no frontmatter block and no umbrella phase declaration; fixing them is out of scope); any other route.

### Test gates

Run from the repo root in PowerShell. Tier tags: **FA** = fully-automated, **HY** = hybrid (local Postgres + `backend/.env`, both verified available 26-11-26), **AP** = agent-probe.

**After S1** (handler + schema/import)
```powershell
npm run typecheck                                  # FA  exits 0, no output beyond tsc's silence
npm run lint                                       # FA  exits 0 (would fail if `conflict`/`registerSchema` survived)
npm run test --workspace @lumina/backend           # FA  13 files / 111 tests (S2 not written yet)
```
Proves: the file compiles with an unreachable-body handler, no unused import/schema, and no existing backend test regressed.

**After S2** (contract lock)
```powershell
npm run test --workspace @lumina/backend           # FA  13 files / 112 tests; tests/contract.test.ts 12
```
Proves AC-1 (exists, 403, exact code + message, no `set-cookie`, no session payload, empty body) and AC-3 (two different emails → identical body). Does not prove: any database effect (DB-free suite).

**After S3** (smoke)
```powershell
npm run smoke                                      # HY  18/18 domains, 1063 checks (auth 58 -> 61), exit 0
```
Proves AC-2: the register attempt answers `403 FORBIDDEN` **and** a subsequent login with those credentials answers `401`, i.e. no usable account. Does not prove: that zero rows were written (no DB count assertion), or `Set-Cookie` absence (the `Res` type carries no headers).

**After S4** (docs)
```powershell
git diff --check                                   # FA  exit 0, no whitespace damage
git diff -- README.md process/context/auth/jwt-cookie-flow.md process/context/auth/all-auth.md   # AP  read every changed line
```

**Full exit gate (after S4, re-run by EVL)**
```powershell
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend           # 13 / 112
npm run test --workspace @lumina/frontend          # 14 / 87 (unchanged - no frontend file touched)
npm run smoke                                      # 18 domains / 1063 checks
netstat -ano | findstr ":3000 :3100 :4000"         # must print no listener; if it does, STOP and ask
npm run e2e                                        # 33 API + 6 demo (39 cases, measured 26-11-26)
git diff --check
git status --porcelain -- backend/src/db           # must print nothing
git status --porcelain -- frontend                 # must print nothing
git diff --stat -- package.json package-lock.json backend/package.json frontend/package.json   # must print nothing
```
Tiers: typecheck/lint/vitest/git checks = FA; smoke and e2e = HY; the smoke `auth`/`invites`/`profile`/`team-edits` domains and `e2e/auth.spec.ts` + `e2e/account-invites.spec.ts` are the regression proof for AC-4; frontend vitest + the 6 demo tests + empty `frontend` status are the proof for AC-5. There is no Docker gate here and `docker` is not installed — that is irrelevant to this plan (Compose/CI is Phase 06).

**Harness validators (FA; expected output on the right)**
```powershell
node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/launch-readiness/active/public-self-register-disable_26-11-26/public-self-register-disable_PLAN_26-11-26.md   # failures: [], warnings: []
node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs                 # failures: []; 4 pre-existing "missing phase rules" warnings on umbrella/phase plans
node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs            # exit 1, exactly one failure: ".agents/skills does not resolve to .claude/skills" (accepted, AGENTS.md)
node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs               # failures: []
node .claude/skills/vc-audit-vc/scripts/validate-skills.mjs                            # exit 1, same single accepted failure
node .claude/skills/vc-audit-plans/scripts/validate-umbrella-state.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md   # S5 only; failures: []
```
Two validators exit 1 by construction in this Windows checkout; count them green **only** when the sole failure line is the `.agents/skills` non-symlink one. Do not add `validate-backlog-notes.mjs` (its vocabulary is BLOCKED/done-with-gap and it already reports 20+ pre-existing failures on this backlog) and do not add `validate-umbrella-artifact.mjs` (2 pre-existing failures: no umbrella frontmatter).

### High-risk pack

**Required: yes.** Two classes apply — **auth or identity** and **public API / external contract change** (an unauthenticated endpoint's response set changes from `201`/`409`/`400` to a uniform `403`, and an email-existence oracle is removed). Minimum tier Hybrid, satisfied by smoke + e2e.

Location (task-folder colocated, matching the `manager-team-edits` precedent): `process/features/launch-readiness/completed/public-self-register-disable_26-11-26/harness/public-self-register-disable/`

- `risk-gate.json` — classes above, `riskLevel: "high"`, `mustStopBeforeFinalize: true`, `humanApprovalRequired: true`, plan path, one-paragraph "why" (anonymous account creation + enumeration oracle removed; no schema/env change).
- `context-snippets.json` — `auth.ts:18,44,46-58,231-258` before/after, `errors.ts:28-30`, `app.ts:43-53` (AppError mapping), `contract.test.ts:260-287` (pattern), `smoke.ts:1190-1193,1203`.
- `verification.json` — happy path (well-formed body → 403) plus boundaries: empty body, two different emails (identical bodies), login-after-register 401, the full gate list with observed numbers.
- `review-decision.json` — explicit APPROVE/REJECT + rationale + timestamp from `vc-code-reviewer` and the user; no implicit approval.
- `adversarial-validation.json` — scenarios ruled out: duplicate-email oracle, session/cookie issuance, body-shape oracle (400 vs 403), cross-tenant account creation, rate-limit bypass, demo-mode leakage, admin `POST /users` regression.

### Backlog artifacts

- Move + resolve: `process/features/launch-readiness/backlog/public-self-register-decision_NOTE_25-11-26.md` → `completed/public-self-register-disable_26-11-26/`, with `status: RESOLVED 26-11-26 …` and a `## Resolution` section (keep the historical `## Gap`/`## Options`).
- New, stays in backlog: `process/features/launch-readiness/backlog/legacy-self-registered-accounts_NOTE_26-11-26.md` — records that pre-26-11-26 self-registered rows are `active` students with a self-chosen password, no `managerId`, no enrollment and no marker; lists the identification heuristic (students with an empty `student_profiles` row, no `managerId`, no enrollment, created before 26-11-26) and states that cleanup is user-gated and deliberately not done. Without this note the residual lives only in prose.
- Annotate: `per-sender-invite-limit_NOTE_25-11-26.md` (the next follow-up; nothing inherited from this one).
- Phase 06 carry-in: when Phase 06 rewrites README clean-checkout steps, keep `POST /auth/register` documented as retained-but-always-403.

### Known gaps / accepted residuals

1. **Legacy self-registered rows are not enumerated or cleaned** — they remain valid accounts. Acceptable for v1 because rewriting them is a user-gated data migration with more risk than the gap; untracked by any manager, invisible in team scope, visible to an admin. Recorded: report, `all-auth.md:52`, and the new `legacy-self-registered-accounts` backlog note.
2. **A syntactically invalid JSON body answers Fastify's `400`, not `403`** — pre-handler, depends only on the caller's own bytes, creates nothing and reveals nothing about accounts. Recorded in Decision Summary + Known Gaps; the `onRequest` alternative was rejected for minimality.
3. **`POST /users` still creates an `active` account with an admin-chosen password, no invite** — admin/manager-authenticated and smoke-locked (`smoke.ts:1598-1604`); an explicit user decision, unchanged here.
4. **The absence of external consumers cannot be proven** — user-confirmed 26-11-26, zero first-party callers by grep. The stable `403` is the mitigation: any unknown caller now fails loudly instead of silently creating accounts.
5. **"No row was written" is not asserted anywhere** — the contract test is DB-free and smoke proves "no usable account" (login 401). Accepted because the new handler has no database call to reach; a disposable DB (Phase 06 compose) would allow a row-count assertion.
6. **Message wording is asserted in exactly one tier** (`contract.test.ts`), while smoke asserts only `code` — a future reword breaks one test by design (it is the contract) and cannot silently drift in two places. If the user later changes the wording, both the constant and that single literal change together.

Not in scope and not proven by any gate here: `Set-Cookie` absence in smoke (helper has no headers), legacy-row counts, real-browser behavior (no frontend change).

### Accepted by

> `Accepted by: user — 26-11-26 — accepted with the 6 residuals above and the 10 plan corrections; execute S1 → S4 only, S5 in UPDATE PROCESS.`
>
> Approval channel: explicit "ENTER EXECUTE MODE — approve S1-S4" in the orchestrator session, 26-11-26.

## Resume and Execution Handoff

- **Selected plan file path (archived):** `process/features/launch-readiness/completed/public-self-register-disable_26-11-26/public-self-register-disable_PLAN_26-11-26.md`
- **Last completed step:** step 7 UPDATE PROCESS (26-11-26) — follow-up closed and archived.
- **Validate-contract status:** CONDITIONAL PASS, accepted by the user and executed as written (S1-S4).
- **Supporting context files loaded:** `process/context/all-context.md`; `process/context/auth/{all-auth,jwt-cookie-flow,roles-and-scope}.md`; `process/context/tests/all-tests.md`; `.claude/skills/vc-generate-plan/SKILL.md` + `references/example-simple-prd.md`; `process/features/launch-readiness/backlog/public-self-register-decision_NOTE_25-11-26.md`; umbrella `lumina-v1-finish-umbrella_PLAN_23-11-26.md` (§ Current Execution State, Resume handoff); precedent `completed/manager-team-edits_26-11-26/manager-team-edits_PLAN_26-11-26.md`; `phase-blast-radius-registry.md`.
- **Code anchors verified 26-11-26:** `backend/src/routes/auth.ts:18,44,46-49,221-228` after the change; `backend/src/lib/errors.ts:28-30` (`forbidden`); `backend/src/app.ts:120` (global limiter), `:45-97` (error handler preserves AppError 4xx); `backend/tests/contract.test.ts:287-321` (the new DB-free lock); `backend/scripts/smoke.ts:1204-1211` (3 new checks), `:1598-1604` (`POST /users` password path, unchanged); `frontend/app/lib/api/client.ts:99-106` (inert allowlist entry, intentionally kept); `README.md:86`.
- **Next step for a fresh agent:** this follow-up is closed. Continue the program with pre-Phase-06 follow-up #3 (`per-sender-invite-limit_NOTE_25-11-26.md`) as its own RIPER-5 pass starting at RESEARCH, then Phase 06 (`phase-06-ci-and-docker-compose_PLAN_23-11-26.md`, loop step 1 RESEARCH).
- **Carry-ins for Phase 06:** `e2e-api-cache-quota_NOTE_26-11-26.md` (CI must run the API e2e suite against a fresh seeded DB; a 5.64 MB bootstrap overflows localStorage and fails cache-keys/no-demo-seed); `legacy-self-registered-accounts_NOTE_26-11-26.md`; keep the retained-but-403 README wording when the clean-checkout steps are rewritten.

**Next instruction:** none for this plan — archived. Start follow-up #3 RESEARCH.
