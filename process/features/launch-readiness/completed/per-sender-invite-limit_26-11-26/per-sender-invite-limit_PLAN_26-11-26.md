---
name: plan:per-sender-invite-limit
description: "Pre-Phase-06 follow-up #3: cap mail-sending invitations per actor at 20 per hour across create, resend and admin email-change, and sanitise user-supplied names rendered into the invite email"
date: 26-11-26
metadata:
  node_type: memory
  type: plan
  feature: launch-readiness
  phase: pre-06
---

# Per-Sender Invite Limit — 20 Mail-Sending Invites per Actor per Hour

Date: 26-11-26
Status: COMPLETE (27-11-26) — EXECUTE S1-S6 implemented, EVL PASS with the accepted dev-quota gap, high-risk pack approved by the user, UPDATE PROCESS (S7) closed and archived to `completed/per-sender-invite-limit_26-11-26/`
Complexity: SIMPLE (one new lib file, one env key, three call sites, one render helper, two test files, harness env, docs; no schema, no migration, no dependency, no frontend code)
**Related program:** lumina-v1-finish — pre-Phase-06 follow-up #3 of 3 (follow-up #1 manager-team-edits and follow-up #2 public-self-register-disable VERIFIED and archived; Phase 06 runs next)
**Umbrella plan (context only, not modified by this plan until UPDATE PROCESS):** `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md`
**Backlog item retired by this plan:** `process/features/launch-readiness/backlog/per-sender-invite-limit_NOTE_25-11-26.md` (status OPEN, HIGH-ish; moves to `completed/` with the report)
**Report destination:** `process/features/launch-readiness/completed/per-sender-invite-limit_26-11-26/per-sender-invite-limit_REPORT_26-11-26.md`

TL;DR: Three authenticated paths cause outbound mail — `POST /users` (create + invite), `POST /users/:id/invite` (resend) and `PATCH /users/:id` (admin email change on an invited person) — and today only the per-IP limiter and a per-recipient 30 s cooldown bound them, so one signed-in actor can send unlimited mail. This plan gives every actor a **shared budget of 20 mail-sending invitations per rolling hour** (one in-memory `app.createRateLimit` store keyed `invite:{actor.sub}`, called from all three paths, `429 RATE_LIMITED` on the 21st) and sanitises the user-supplied name rendered into the invite email (strip control/bidi/zero-width characters and links, collapse whitespace, cap at 80 characters, fall back to "there"). No schema, no migration, no dependency, no frontend change.

---

## Overview

Research (26-11-26, verified in this session) established the exact current state:

- **Three mail vectors, all in `backend/src/routes/users.ts`:**
  - `POST /users` (`:305-377`) → `insertAccount` (`:120-170`) → `issueInvite(..., cooldownSeconds: 0)` (`:157-158`) → `deliverInvite` (`:367`).
  - `POST /users/:id/invite` (`:379-422`) → `issueInvite` (`:401`) → `deliverInvite` (`:412`); the only guard is the per-recipient 30 s cooldown inside `issueInvite` (`lib/invites.ts:129-188`).
  - `PATCH /users/:id` admin email change on an `invited` person → `effects.reinvite` → `issueInvite(..., cooldownSeconds: 0)` (`:506-508`) → `deliverInvite` (`:558-564`). Added by the manager-team-edits fix and explicitly recorded as the second vector in the backlog note.
- **Not mail vectors:** school import creates `invited` rows with no email (`backend/src/lib/school-import.ts:513-533`); `POST /auth/set-password` sends nothing; `POST /auth/register` is a permanent 403.
- **Existing limits:** global per-IP `RATE_LIMIT_MAX` = 300/min (`app.ts:120`); auth routes have route-level `AUTH_RATE_LIMIT_MAX` = 30/min with `hook: "preHandler"` (`auth.ts:195-219`). Neither is per actor. No per-actor cap exists anywhere.
- **Mechanism:** `app.createRateLimit(options)` returns a callable limiter that shares the plugin's store (`node_modules/@fastify/rate-limit/index.js:128-132`). One instance with a fixed key generator, called from three handlers, therefore gives **one shared atomic budget**; `auth.ts:195-208` already uses the same callable-limiter pattern for the per-IP ceiling.
- **In-memory trade-off:** the store resets on restart and each replica gets its own buckets. Phase 06 deploys a single API container, so this is acceptable and is documented as a known gap (Redis or a DB ledger if the API is ever scaled out).
- **Name rendering:** `renderInviteEmail` interpolates `name` into the text and HTML bodies (`lib/invite-email.ts:33-53`). HTML is escaped, but control characters, bidi overrides, zero-width characters and URLs pass through. Input is `min(1).max(120)` (`users.ts:68,85`), yet import, demo and legacy rows bypass that schema, so the robust place to sanitise is at render time.
- **Harness facts:** smoke runs the app in-process with an injected array mailer and can read `mailer.outbox` (`smoke.ts:63-77`, `1378-1394`), so it can assert sanitised content. The seeded smoke admin sends **~30+ invite mails per run**, so smoke and Playwright must raise any per-actor cap exactly as they already raise `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX` (`smoke.ts:69-74`, `frontend/playwright.config.ts:52-58`).

Read first for context: `process/context/all-context.md`, `process/context/auth/{all-auth,jwt-cookie-flow}.md`, `process/context/tests/all-tests.md`.

## Purpose

1. Bound outbound invitation mail per signed-in actor so a compromised or careless manager/admin cannot mail-bomb addresses or damage the sender reputation.
2. Cover **all three** mail vectors with one shared budget, including the admin email-change path that bypasses the resend cooldown.
3. Keep the successful paths byte-compatible: same status codes, same `invite` response object, same link-exposure rules.
4. Make the invite email safe against content injection from user-supplied names without breaking normal names or imported data.
5. Add no schema, no migration and no dependency; stay inside the existing in-memory limiter mechanism.

## Decision Summary

**Chosen approach (user, 26-11-26):** one shared in-memory per-actor budget of **20/hour**, enforced by a single `app.createRateLimit` instance keyed `invite:{actor.sub}` and called from the three mail paths; plus a render-time name sanitiser.

| # | Decision | Rationale |
|---|---|---|
| D1 | Enforce with **one shared in-memory limiter** (`app.createRateLimit`), not route-level `config.rateLimit` | Route-level limits give one bucket per route, so an actor could send 20 creates + 20 resends + 20 email changes. One callable limiter keyed by actor gives a single shared budget. It also leaves the global per-IP limiter in place: a route-level `config.rateLimit` would *replace* it on that route (`auth.ts:189-194`). |
| D2 | Limit = **20 mail-sending invitations per rolling hour**, env-configurable via `INVITE_SEND_MAX_PER_HOUR` (optional, resolved default 20) | The backlog's suggested value, configurable for bulk onboarding and for test harnesses. No zod default, matching the `INVITE_RESEND_COOLDOWN_SECONDS` precedent, so existing literal `Env` objects in tests keep compiling. |
| D3 | Count **only calls that actually issue an invite/mail** | `POST /users` with an admin-supplied password creates an active account and sends nothing (`users.ts:328-331`); it must not consume the budget. The limiter is called inside the transaction only when a token was issued, so a duplicate-email 409, a manager 403, an active-user resend 409 and a cooldown 429 do **not** burn a slot. |
| D4 | Call the limiter **inside the existing transaction, after `issueInvite` and before commit** | A 429 then rolls the account/token/email change back, so the actor can never get an account or an email change without the accompanying mail. The in-memory increment is atomic and is not rolled back; the 21st attempt is refused before any mail. `insertAccount` writes its own activity row (`users.ts:161-167`) before returning, so a 429 rolls that row back with the rest. |
| D5 | Applies to **admins and managers alike** (single cap) | The threat model includes a compromised admin. 20/hour can block a legitimate bulk onboarding beyond 20 invited accounts in an hour; raise `INVITE_SEND_MAX_PER_HOUR` for that window and document it. |
| D6 | New 429 body reuses the existing error vocabulary: `429 RATE_LIMITED`, message `Too many invitations, retry in {ttl} seconds` | Matches the auth limiter wording (`auth.ts:202-206`). No new error helper, no new code, no `Retry-After` header (the existing ceiling has none either; Phase 06 carries that item). |
| D7 | Sanitise at **render time** in `renderInviteEmail` (not in the zod schema) | Covers route input, school import, demo/seed and legacy rows in one place. Rejecting at input would break existing names and still leave stored hostile names unsanitised. Stored names are not rewritten (no data mutation). |
| D8 | Sanitiser contract: NFKC normalise; strip C0/C1 controls, soft hyphen, bidi overrides and zero-width characters; remove `http(s)://`, `www.` and `mailto:` tokens; collapse whitespace; cap at **80 characters** (code points); empty → `there`; HTML still escaped | Removes header-injection characters (CR/LF), invisible text-spoofing characters and clickable/phishing links from the greeting, while keeping normal names and accents intact. The subject is static today and needs no change. |
| D9 | Test split: **DB-free vitest** for the budget helper and the sanitiser; **smoke** for the rendered mail in the captured outbox; **agent-probe** for the live 429 on a low-cap backend | The smoke backend runs with a high cap (it must, for its own ~30 mails), so a live 21st-invite check cannot live in the normal smoke run. The helper test proves the limiter wiring deterministically; the EVL probe proves the route call sites against a real backend started with `INVITE_SEND_MAX_PER_HOUR=2`. |
| D10 | No schema, no migration (`0008` stays free), no dependency, no frontend change | The in-memory store is part of `@fastify/rate-limit`, already installed. Demo mode never calls `/api/v1`, so it is unaffected. |

**Rejected alternatives (explicit):**

- **DB ledger count** (add `auth_tokens.created_by` + `(created_by, created_at)` index, migration `0008`, count rows in the last hour). Survives restarts and works across replicas, but adds a migration, an extra query on every mail path and a check-then-act race. Deferred to the scaling known gap.
- **Counting `activity` rows** as-is. `user.created` / `student.created` / `teacher.created` also fire for password-created accounts that send no mail, so the budget would be wrong; fixing the action vocabulary would change activity semantics and existing smoke assertions.
- **Role-split caps** (manager 20 / admin 60). Would let smoke prove a live 429 with a fresh manager, but adds a second config key and a `max`-as-function for a benefit the EVL probe already provides.
- **Rejecting hostile names at input (zod refine).** Breaks existing/imported names, does not clean legacy rows, and turns a rendering concern into validation errors.
- **Per-route `config.rateLimit`.** Three separate buckets and it disables the global limiter on those routes.

## Phase Completion Rules

- **CODE DONE** = S1-S6 implemented, `npm run typecheck`, `npm run lint`, backend vitest, frontend vitest, `npm run smoke`, `npm run e2e` (subject to the documented dev-data quota gap), `npm run e2e:demo`, `git diff --check` and the five harness validators at their documented outcomes.
- **VERIFIED** = an independent EVL run repeats the gates, records the low-cap live 429 probe, and the report is written. No user-gated hard-stop exists in this plan: no real mail (log/array mailers only), no migration, no data mutation beyond disposable `smoke-`/probe fixtures that are archived by existing cleanup.
- **S7** (report, backlog resolution/archive, umbrella, registry, `all-context.md` / `all-tests.md` final counts) belongs to UPDATE PROCESS and is never counted as EXECUTE completion.

## Entry Gate

- Phase 05 VERIFIED; pre-Phase-06 follow-ups #1 (manager-team-edits) and #2 (public-self-register-disable) VERIFIED and archived.
- Working tree clean at `a5bb5a5` (execution `ef0f547`, process `a5bb5a5`); `frontend/AGENTS.md` is auto-managed by `next dev` — leave it alone and never commit it as part of this plan.
- Migrations `0001`-`0007` applied on dev `lumina`; this plan adds none (next free number stays `0008`).
- Baseline to keep or beat: backend vitest **13 files / 112 tests**; frontend vitest **14 files / 87 tests**; smoke **18 domains / 1063 checks** (`invites` 131, `team-edits` 224, `auth` 61); e2e **33 API + 6 demo** (the API run is **31/33** locally because the 5.64 MB dev bootstrap overflows localStorage — `backlog/e2e-api-cache-quota_NOTE_26-11-26.md`); typecheck + lint exit 0; harness validators at their documented outcomes.
- Code anchors re-verified 26-11-26 (see `Resume and Execution Handoff`).

## Blast Radius

**Four backend source files (one new), three backend test files (one new), one smoke script, one Playwright config, one example env file, three context docs.** No schema, no migration, no dependency, no new route, no frontend code.

- Risk class: public API behaviour (a new `429` on three existing endpoints) and untrusted input rendered into email. Minimum tier Hybrid for the behavioural claim (smoke + probe), Fully-Automated for the helper and sanitiser.
- No data mutation: no `UPDATE`/`DELETE`; the only new datastore is in-memory, and smoke/probe fixtures are archived by existing cleanup.
- Overlap: `backend/scripts/smoke.ts` and `frontend/playwright.config.ts` are shared with Phase 06 (which runs them); `backend/src/routes/users.ts` was last touched by manager-team-edits (archived). Strictly sequential; no shared edit region with Phase 06's Docker/CI files.
- The `20/hour` cap changes operator behaviour for bulk onboarding — documented, not silent.

## Touchpoints

| File | Change |
|---|---|
| `backend/src/config/env.ts` | Add optional `INVITE_SEND_MAX_PER_HOUR` (`emptyToUndefined`, `z.coerce.number().int().positive().optional()`), no zod default, comment "resolved default 20". |
| `backend/src/lib/invite-budget.ts` (new) | `DEFAULT_INVITE_SEND_MAX_PER_HOUR = 20`, `resolveInviteSendMax(env)`, `inviteBudgetKey(request)` (total, never throws, `invite:{sub}` / `invite:anonymous`), `createInviteBudget(app, max)` returning an async `(request) => void` that throws `AppError(429, "RATE_LIMITED", ...)` when `isExceeded`. |
| `backend/src/routes/users.ts` | Create the budget once at the top of `usersRoutes`; call it inside the transaction after a token is issued in all three paths (`POST /` after `insertAccount`, `POST /:id/invite` after `issueInvite`, `PATCH /:id` in the `effects.reinvite` branch). |
| `backend/src/lib/invite-email.ts` | Export `sanitizeDisplayName`; use `safeName` for the text and HTML greeting; keep `escapeHtml`. |
| `backend/tests/invite-budget.test.ts` (new) | Pure resolver + key tests; a bare Fastify app with the rate-limit plugin proves 2 allowed then `429`, per-actor buckets, and a total key when `user` is absent. |
| `backend/tests/invites.test.ts` | `sanitizeDisplayName` cases (CRLF, bidi/zero-width, URL, 120→80 cap, empty → `there`, normal names) and a `renderInviteEmail` assertion that the hostile name is sanitised in text and escaped in HTML. |
| `backend/scripts/smoke.ts` | Env: `INVITE_SEND_MAX_PER_HOUR: "100000"` in `loadEnv` (like the other rate limits). Checks in `invitesScenario`: a hostile-name create returns 201, the captured message has no URL/CR/LF, the HTML carries `&lt;script&gt;` and no raw `<script>`, the subject is unchanged, greeting ≤ 88 chars; the existing positive invite path still succeeds. |
| `frontend/playwright.config.ts` | Backend webServer env gains `INVITE_SEND_MAX_PER_HOUR: "100000"` (with the existing explanatory comment). |
| `backend/.env.example` | New documented line `INVITE_SEND_MAX_PER_HOUR=20`. |
| `process/context/all-context.md` | Environment line: `INVITE_SEND_MAX_PER_HOUR` (default 20; smoke/e2e 100000; in-memory per actor). |
| `process/context/auth/jwt-cookie-flow.md` | Rate-limit section: the three mail vectors, the shared per-actor 20/hour budget, and the new env key. |
| `process/features/launch-readiness/backlog/per-sender-invite-limit_NOTE_25-11-26.md` | Status → RESOLVED with the chosen approach, then moved to `completed/` with the report (UPDATE PROCESS). |
| `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md` | `## Current Execution State` + `## Resume and Execution Handoff`: follow-up #3 done, next is Phase 06 (UPDATE PROCESS). |
| `process/features/launch-readiness/active/lumina-v1-finish_23-11-26/phase-blast-radius-registry.md` | New "Pre-06 per-sender-invite-limit (addendum 26-11-26)" section (UPDATE PROCESS). |
| `process/context/tests/all-tests.md` | Test counts, smoke check count and the last-verified entry (UPDATE PROCESS). |

**NOT touched:** `frontend/**` except the Playwright backend env, `backend/src/db/*`, `backend/src/lib/{invites,mailer,activity,user-edit-policy}.ts`, `backend/src/routes/auth.ts`, `backend/src/app.ts`, `package.json` / `package-lock.json`, any archived plan/report.

## Implementation Checklist

### S1 — Env key and budget helper

- [ ] S1.1 `backend/src/config/env.ts`: after `INVITE_RESEND_COOLDOWN_SECONDS` (`:67-71`) add
      `INVITE_SEND_MAX_PER_HOUR: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional())`
      with a comment: "Maximum mail-sending invitations per actor per hour (resolved default 20)."
- [ ] S1.2 New `backend/src/lib/invite-budget.ts`:
  ```ts
  export const DEFAULT_INVITE_SEND_MAX_PER_HOUR = 20;
  export function resolveInviteSendMax(env: Pick<Env, "INVITE_SEND_MAX_PER_HOUR">): number {
    return env.INVITE_SEND_MAX_PER_HOUR ?? DEFAULT_INVITE_SEND_MAX_PER_HOUR;
  }
  /** Total key: never throws, one bucket per actor, anonymous fallback. */
  export function inviteBudgetKey(request: FastifyRequest): string { /* invite:{sub} */ }
  export function createInviteBudget(app: FastifyInstance, max: number) {
    const limiter = app.createRateLimit({ max, timeWindow: "1 hour", keyGenerator: inviteBudgetKey });
    return async (request: FastifyRequest): Promise<void> => {
      const result = await limiter(request);
      if (!result.isAllowed && result.isExceeded) {
        throw new AppError(429, "RATE_LIMITED", `Too many invitations, retry in ${result.ttlInSeconds} seconds`);
      }
    };
  }
  ```
- [ ] S1.3 Keep the key free of any raw user-controlled text beyond the UUID `sub`; never log the key.

### S2 — Wire the budget into the three mail paths (`backend/src/routes/users.ts`)

- [ ] S2.1 At the top of `usersRoutes`: `const inviteBudget = createInviteBudget(app, resolveInviteSendMax(app.config));`
- [ ] S2.2 `POST /users`: inside `app.db.transaction`, after the `insertAccount` call **and after** the `try/catch` that maps unique violations, call `await inviteBudget(request)` **only when the account has a token**, then return it. A 429 rolls the account, profile, token and activity row back.
- [ ] S2.3 `POST /users/:id/invite`: inside the transaction, immediately after `issueInvite` succeeds and before `logActivity`, call `await inviteBudget(request)`. A 429 rolls the token insert back and no activity row is written.
- [ ] S2.4 `PATCH /users/:id`: in the `if (effects.reinvite)` branch, after `issueInvite` and before the activity block, call `await inviteBudget(request)`. A 429 rolls the email change and the token back; no partial edit.
- [ ] S2.5 Do **not** call the budget on the admin password-create branch, on the non-reinvite PATCH paths, or on the import path.

### S3 — Render-time name sanitiser (`backend/src/lib/invite-email.ts`)

- [ ] S3.1 Export `sanitizeDisplayName(value: string): string`:
      NFKC → replace C0/C1 controls, `\u00AD`, `\u200B-\u200F`, `\u202A-\u202E`, `\u2060-\u206F`, `\uFEFF` with a space → remove `\b(?:https?://|www\.|mailto:)\S+` (case-insensitive) → collapse `\s+` → trim → cap at 80 code points (`Array.from`) → fallback `"there"`.
- [ ] S3.2 Use `const safeName = sanitizeDisplayName(name)` for the text and HTML greeting; keep `escapeHtml(safeName)` in HTML. Subject stays `"Set your Lumina ESL password"`.
- [ ] S3.3 Do not change `renderInviteEmail`'s signature or the link/hours/schoolName rendering.

### S4 — Tests

- [ ] S4.1 New `backend/tests/invite-budget.test.ts`: resolver default 20 and custom value; key is `invite:<sub>` and falls back safely with no `user`; bare Fastify + `@fastify/rate-limit` probe route (sets a fake `user`) with `max: 2` → two allowed, third rejects `statusCode 429` / `code RATE_LIMITED`; a second actor gets its own bucket.
- [ ] S4.2 Extend `backend/tests/invites.test.ts`: `sanitizeDisplayName` strips CR/LF/control/bidi/zero-width, removes `http://`, `https://`, `www.` and `mailto:` tokens, collapses whitespace, caps a 120-char hostile name at 80, returns `there` for empty/whitespace-only, and leaves `Ana María O'Neill` intact; `renderInviteEmail` with a hostile name carries the sanitised greeting in `text` and `&lt;script&gt;` (never raw `<script>`) in `html`.
- [ ] S4.3 Extend `backend/tests/db-types.test.ts` env block: `INVITE_SEND_MAX_PER_HOUR` parses `"5"`, rejects `"0"` and `"-1"`, and is `undefined` when absent.
- [ ] S4.4 Run `npm run test --workspace @lumina/backend` — expect 14 files, 112 + new tests (record the exact number).

### S5 — Harness env and smoke checks (must land before running smoke/e2e)

- [ ] S5.1 `backend/scripts/smoke.ts` `loadEnv` (`:63-75`): add `INVITE_SEND_MAX_PER_HOUR: "100000"` next to the other limiter overrides.
- [ ] S5.2 `frontend/playwright.config.ts` backend `env` (`:52-58`): add `INVITE_SEND_MAX_PER_HOUR: "100000"`.
- [ ] S5.3 `invitesScenario`: at the end of the function, after the AC-20 rollback block, add the exact 8-check hostile-name block from instruction 7 (create → `201`; one captured message; greeting starts `Hello Evil`; no control/invisible characters; no `http(s)://`/`www.`/`mailto:` token; ≤ 88 code points; HTML carries `&lt;script&gt;` and no `<script>`; subject unchanged). Exactly +8 checks. The fixture is archived by the existing `smoke-{runId}-%` cleanup.

### S6 — Documentation

- [ ] S6.1 `backend/.env.example`: add `INVITE_SEND_MAX_PER_HOUR=20` with a one-line comment.
- [ ] S6.2 `process/context/all-context.md` environment line: new key, default 20, smoke/Playwright 100000, in-memory per actor.
- [ ] S6.3 `process/context/auth/jwt-cookie-flow.md`: rate-limit section lists the three mail vectors and the shared per-actor budget, and notes that the admin email-change path is counted too.

### S7 — UPDATE PROCESS (not EXECUTE)

- [ ] S7.1 Report at the report destination; resolve and move the backlog note into the task folder.
- [ ] S7.2 Umbrella state/handoff: follow-up #3 done; next is Phase 06 (RESEARCH).
- [ ] S7.3 Registry addendum, `all-tests.md` counts, task folder archived to `completed/`.
- [ ] S7.4 Split the execution commit and the process commit.

## Public Contracts

- **New env key:** `INVITE_SEND_MAX_PER_HOUR` (optional; resolved default **20**; positive integer; no zod default). Any harness that sends more than 20 invites per hour must set it high.
- **New behaviour:** a single actor's 21st mail-sending invitation within a rolling hour answers `429` with `{ error: { code: "RATE_LIMITED", message: "Too many invitations, retry in N seconds" } }`. Applies to `POST /users` (no password), `POST /users/:id/invite`, and `PATCH /users/:id` when an admin changes an invited person's email.
- **Unchanged:** successful status codes (`201` create, `200` resend/PATCH), response bodies, invite link-exposure rules (admin-only, log/array outside production), the `30 s` per-recipient resend cooldown, the global per-IP limiter, the route paths and schemas, the admin optional-password create path, and all frontend behaviour.
- **Email content:** the greeting name is sanitised (control characters, bidi/zero-width characters and links removed; whitespace collapsed; ≤ 80 characters; empty → `there`). Subject, link, expiry and school name are unchanged; HTML escaping is preserved.

## Acceptance Criteria

1. A single actor's 21st mail-sending invitation in a rolling hour answers `429 RATE_LIMITED`, and that call creates no user, no token, no email change and no mail.
2. The budget is shared: 20 creates by one actor also block that actor's next resend or admin email change.
3. Budgets are per actor: actor B can still send while actor A is exhausted.
4. `POST /users` with an admin-supplied password (no mail) does **not** consume the budget.
5. Successful creates, resends and admin email changes are behaviourally unchanged (status, body, link exposure), and the 30 s resend cooldown still applies independently.
6. `INVITE_SEND_MAX_PER_HOUR` is optional, defaults to 20, parses a positive integer, and rejects `0`/`-1`; smoke and Playwright set it to 100000.
7. Invite emails contain no CR/LF/control/bidi/zero-width characters and no `http(s)://`, `www.` or `mailto:` links in the greeting; whitespace is collapsed; the name is capped at 80 characters; an empty sanitised name renders `Hello there,`; HTML remains escaped.
8. Demo mode is untouched (no frontend source change; e2e demo 6/6).
9. All existing gates stay green with recorded deltas (backend tests, smoke checks), and the local API e2e caveat is unchanged.
10. No schema, migration, dependency or lockfile change (`backend/src/db` clean).

## Verification Evidence

| Gate / Scenario | Strategy | Proves SPEC criterion |
|---|---|---|
| `npm run typecheck` + `npm run lint` | Fully-Automated | AC 1-10 (compiles, no unused symbols) |
| `npm run test --workspace @lumina/backend` (new `invite-budget.test.ts`, extended `invites.test.ts`, `db-types.test.ts`) | Fully-Automated | AC 1, 3, 6, 7 (limiter wiring, per-actor buckets, env parsing, sanitiser) |
| `npm run test --workspace @lumina/frontend` (unchanged) | Fully-Automated | AC 8-9 (no regression) |
| `npm run smoke` (`invites` domain hostile-name checks + the full suite with the raised cap) | Hybrid (Postgres dev `lumina`, array mailer) | AC 4, 5, 7, 9 (real create/resend with sanitised mail; password-create sends nothing) |
| `npm run e2e` + `npm run e2e:demo` | Hybrid | AC 5, 8-9 (existing invite UI flows; demo parity); API suite subject to the documented dev quota gap |
| EVL low-cap probe: backend started with `INVITE_SEND_MAX_PER_HOUR=2`, `MAIL_MAILER=log`; admin creates 2 invited users, the 3rd → 429, no user row; fixtures archived | Agent-Probe | AC 1, 2, 5 (route call sites end to end) |
| `git diff --check`, `git status --porcelain -- backend/src/db`, dependency diff | Fully-Automated | AC 10 |
| `validate-plan-inventory.mjs`, `validate-context-discovery.mjs`, `validate-all-context.mjs`, `validate-plan-artifact.mjs` | Fully-Automated | Process integrity |

## Exit Gate

```bash
# ports free first: netstat -ano | findstr ":3000 :3100 :4000 :4100" must print no listener
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend
npm run test --workspace @lumina/frontend
npm run smoke
npm run e2e            # API suite; 31/33 local is the known dev quota gap
npm run e2e:demo --workspace @lumina/frontend
git diff --check
git status --porcelain -- backend/src/db    # must be empty
node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs
node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs
node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs
node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/launch-readiness/completed/per-sender-invite-limit_26-11-26/per-sender-invite-limit_PLAN_26-11-26.md --strict
```

Expected deltas: backend **14 files / 118 tests**; smoke **18 domains / 1071 checks** (`invites` 131 → 139); frontend unchanged; `validate-context-discovery.mjs` still exits 1 only on the accepted `.agents/skills` non-symlink deviation; plan-inventory keeps its 4 pre-existing `missingPhaseRules` warnings and no new ones.

## Known Gaps / Accepted Residuals

1. **In-memory budget:** resets on process restart and each replica has its own buckets. Phase 06 runs one API container. If the API is scaled out, switch to Redis (`@fastify/rate-limit` supports it) or the DB-ledger design.
2. **Bulk onboarding:** an admin creating more than 20 invited accounts in an hour will be blocked until the window rolls or `INVITE_SEND_MAX_PER_HOUR` is raised. Documented in `.env.example` and the auth context.
3. **No `Retry-After` header** on the budget 429, consistent with the existing per-IP ceiling (Phase 06 carry-in).
4. **Attempts that reach issuance still consume the slot** even if the transaction later rolls back; mail-send failures also consume. This is deliberate (attempts are counted, not successful deliveries).
5. **The cap is per actor, not per recipient or domain:** 20 different recipients and 20 resends to one recipient both count (the 30 s per-recipient cooldown still applies separately).
6. **Sanitisation is display-only:** stored names are unchanged, and in-app activity summaries still show the raw name (React escapes it; no mail path).
7. **Import-created invites send no mail** and consume no budget; a later bulk resend of imported accounts is capped at 20/hour.
8. **No dedicated e2e 429 test:** the e2e backend runs with a high cap for its own volume; the EVL low-cap probe is the end-to-end proof.
9. **Bare domains and plain e-mail addresses survive in the greeting.** The agreed sanitiser removes `http(s)://`, `www.` and `mailto:` tokens only; `evil.example` or `leak@example.test` remain as plain text (the smoke fixture deliberately keeps the latter to prove CRLF stripping). Some mail clients auto-link bare domains/addresses. Accepted because the greeting is a display string with no anchor, and stripping arbitrary dotted tokens would mangle legitimate names; recorded here and in the report.

## Test Infra Improvement Notes

- Smoke cannot exercise a live per-actor 429 because it raises every limiter for its own volume. If this becomes a recurring gap, add a second short-lived backend instance with low caps (smoke already builds the app in-process; a second `buildApp` on another port with `INVITE_SEND_MAX_PER_HOUR=2` would close it).
- The archived `e2e-api-cache-quota_NOTE_26-11-26.md` still governs the local API e2e result; Phase 06 CI must prove the suite on a fresh seeded database.

## Loop Progress

- [x] 1. RESEARCH — 26-11-26: three mail vectors (`users.ts:305-377, 379-422, 506-508/558-564`); import and set-password send nothing; only per-IP + 30 s per-recipient guards; `createRateLimit` shares the plugin store; smoke reads the array-mailer outbox and sends ~30 mails/run; names are interpolated unescaped-by-character into the mail.
- [x] 2. INNOVATE — 26-11-26: user chose shared in-memory limiter, 20/hour single cap, render-time sanitiser (D1-D10).
- [x] 3. PLAN — 26-11-26: this file written.
- [x] 4. PVL — 26-11-26: Validate Contract written (CONDITIONAL PASS, 12 plan corrections, 10 execute instructions, 9 residuals); awaiting the user's acceptance line.
- [x] 5. EXECUTE — 26-11-26: S1-S6 implemented (env key, `invite-budget.ts`, three wired paths, sanitiser, 6 new tests, harness caps, +8 smoke checks, docs). typecheck 0, lint 0, backend 14/118, frontend 14/87, smoke 18/1071 (invites 139).
- [x] 6. EVL — 26-11-26: all gates re-run green (e2e API 31/33 on the accepted dev-quota gap, e2e demo 6/6, validators at expected exits); low-cap live probe PASS (2 x 201, 3rd 429 RATE_LIMITED, listing 2, archives 200); high-risk pack written; review approved-with-concerns; user APPROVED the pack 26-11-26.
- [x] 7. UPDATE PROCESS — 27-11-26: report written, backlog note resolved and moved, `invite-budget-in-memory_NOTE_26-11-26.md` created, umbrella/registry/`all-tests.md` updated, task folder archived, execution and process commits split.

## Validate Contract

Status: **CONDITIONAL PASS**
Date: 26-11-26
Gate: CONDITIONAL — 0 blocking defects; 12 plan corrections applied (count, anchor and instruction fixes only, no scope change); 10 execute-agent instructions; 9 accepted residuals. Safe to EXECUTE once the acceptance line at the bottom is signed.

**Parallel strategy:** sequential — 1 execute-agent (S1 → S6), 1 independent EVL pass, then UPDATE PROCESS (S7). Signals 3/7 (S2 auth surface, S6 high-risk auth + untrusted content, S7 10+ files); dominant S6. S2 depends on S1 (the helper), S4 depends on S1-S3, S5.3 must land before any smoke/e2e run, and `backend/src/routes/users.ts`, `backend/scripts/smoke.ts` and `frontend/playwright.config.ts` are single-writer files. Fan-out would serialise on the same three files.

### V1–V7 gate table

| Gate | Verdict | Evidence (independently re-verified 26-11-26) |
|---|---|---|
| **V1 Scope & decision fidelity** | PASS | D1 (one shared callable limiter), D2 (single 20/hour cap, optional `INVITE_SEND_MAX_PER_HOUR`), D7/D8 (render-time sanitiser, agreed character/link rules) match the three user choices exactly. No migration `0008`, no zod input rejection, no role split, no frontend source change. Vector set re-verified: `POST /users` (`users.ts:305-377`), `POST /users/:id/invite` (`:379-422`), admin email change (`:506-511`, mail `:558-566`); `school-import.ts:513-533` sends no mail; `POST /auth/set-password` sends nothing; `POST /auth/register` is a permanent 403 (follow-up #2). |
| **V2 Requirement completeness** | PASS | Every touchpoint maps to a step: env (`S1.1`), helper (`S1.2`), wiring (`S2.1-S2.5`), sanitiser (`S3.1-S3.3`), tests (`S4.1-S4.4`), harness env + smoke (`S5.1-S5.3`), docs (`S6.1-S6.3`), process capture (`S7`). All cited anchors exist: `env.ts:41-43,67-71`; `errors.ts:1-18`; `app.ts:120,133`; `auth.ts:195-219`; `invite-email.ts:14-21,27-55`; `invites.ts:129-188,249-287`; `smoke.ts:218-225,1378-1394,1424-1661`; `playwright.config.ts:52-58`; `types/fastify.d.ts:26-30`. |
| **V3 Contract & test design** | PASS-WITH-CONDITIONS | Conditions (a)-(g) below. `createRateLimit` is safe from a handler: it calls `applyRateLimit` directly (`node_modules/@fastify/rate-limit/index.js:128-132`) and never touches the `rateLimitRan` flag used by `rateLimitRequestHandler` (`:277-285`), so the global `onRequest` hook (`app.ts:120`) does not suppress it. `applyRateLimit` rejects when `current > max`, so `max: 2` allows exactly two calls and refuses the third. `timeWindow: "1 hour"` parses to 3,600,000 ms. |
| **V4 Safety & blast radius** | PASS | No schema, no migration, no dependency, no secret, no data mutation (in-memory store only); `git status --porcelain -- backend/src/db` is a gate. A 429 is thrown inside the existing `app.db.transaction`, so the account, profile, token, email change and activity rows roll back together. `insertAccount` writes its create activity row itself (`users.ts:161-167`) before returning; the rollback removes it. The in-memory increment is not rolled back (residual 4, deliberate). |
| **V5 Evidence plan** | PASS-WITH-CONDITIONS | Tiers: FA (typecheck, lint, vitest, git checks, validators), HY (smoke, e2e), AP (low-cap probe). The normal smoke run **cannot** prove a live 429 because it raises the cap for its own ~30 mails, so the EVL probe is mandatory and fully specified in instruction 9 / `verification.json`. Probe prerequisites verified: dev seed admin `admin@lumina.school` / `Password123!` (README:107-117), `PORT=4300` free, `MAIL_MAILER=log` (no real mail), 2 disposable fixtures archived through the API at the end. |
| **V6 Process/artifact correctness** | PASS-WITH-CONDITIONS | This file re-validates with `failures: 0, warnings: 0` after this section; plan-inventory keeps only its 4 pre-existing `missingPhaseRules` warnings. The backlog note moves into the task folder with `status: RESOLVED 26-11-26` + `## Resolution` (historical `## Gap`/`## Options` kept), matching the archived `manager-edit-team-member-403_NOTE_25-11-26.md` shape. Umbrella edits are limited to `## Current Execution State` + `## Resume and Execution Handoff`. |
| **V7 Risk & residuals** | PASS-WITH-CONDITIONS | Nine residuals are real and accepted; each is recorded in `Known Gaps / Accepted Residuals` and restated in the report. Condition: the new in-memory limitation gets a durable backlog note (not prose only), and the bare-domain/plain-email auto-link limitation is recorded as residual 9. |

#### V3 conditions (binding for EXECUTE)

- **a. Never hand `applyRateLimit` a plain object without `routeOptions`.** It reads `req.routeOptions.config?.rateLimit?.groupId`, so a bare fake request throws. Either inject through a real route or pass `{ routeOptions: { config: {} } }`.
- **b. Register the plugin before using the decorator.** `await app.register(rateLimit, …)` must complete (as `app.ts:120` does before `apiRoutes` at `:133`) before `createRateLimit` is called; register routes before `app.ready()`, close the app in `finally`.
- **c. Cast the principal.** `request.user` is typed non-optional by the `@fastify/jwt` augmentation (`types/fastify.d.ts:26-30`) but is `undefined` before auth. The key helper must use `request.user as TokenPayload | undefined` so the anonymous fallback is real and lint-clean.
- **d. Test arithmetic.** +3 tests in the new `invite-budget.test.ts`, +2 in `invites.test.ts`, +1 in `db-types.test.ts` ⇒ **14 files / 118 tests** (112 today). Smoke: `check` increments once (`smoke.ts:218-222`) and `expectStatus` calls `check` once (`:223-225`), so the S5.3 block adds exactly **+8** ⇒ **1071 checks**, `invites` **131 → 139**.
- **e. Hostile name fits the schema.** The fixture name is 79 characters, inside `z.string().trim().min(1).max(120)` (`users.ts:68`); `.trim()` removes only the ends, so the internal CRLF reaches the renderer.
- **f. Env test home.** The new `it` goes in `db-types.test.ts` → `describe("env defaults")`, beside `AUTH_RATE_LIMIT_MAX` (`:41-52`).
- **g. Ordering inside S5.** S5.1 and S5.2 (raised caps) must be saved **before** any smoke/e2e run; otherwise the seeded admin's own volume returns 429 and the run is a false red.

### Plan updates applied

- [x] **P1** — `Blast Radius`: "two backend test files (one new)" ⇒ **three** (`invite-budget.test.ts` new; `invites.test.ts` and `db-types.test.ts` extended).
- [x] **P2** — `Exit Gate` expected deltas: `112 + N` ⇒ **118**; smoke `1070` ⇒ **1071**; `invites 131 → 138` ⇒ **139**.
- [x] **P3** — `Decision Summary` D4: noted that `insertAccount` writes the create activity row (`users.ts:161-167`), so a 429 rolls it back with the account and token.
- [x] **P4** — `S2.2`: the budget call is placed **after** the unique-violation `try/catch` (an `AppError` rethrown through that catch is correct but easy to misplace).
- [x] **P5** — `S5.3`: replaced the prose with the exact 8-check block (instruction 7) and its placement after AC-20.
- [x] **P6** — `Status` line: `PVL pending` ⇒ PVL CONDITIONAL PASS, awaiting acceptance.
- [x] **P7** — `Loop Progress` step 4 annotated with the contract outcome; box intentionally unchecked until the user accepts.
- [x] **P8** — `Resume and Execution Handoff`: last step and contract status updated.
- [x] **P9** — Placeholder removed; this contract written (V1-V7, corrections, instructions, gates, high-risk pack, backlog, residuals, approval line).
- [x] **P10** — `Known Gaps`: added residual 9 (bare domains / plain e-mail addresses survive as display text).
- [x] **P11** — EXECUTE instructions: the high-risk pack files and location are now explicit (instruction 9), and the backlog note for the in-memory limitation is named (Backlog artifacts).
- [x] **P12** — Test-count expectation stated once (`14 files / 118 tests`) in `Exit Gate`, `Acceptance Criteria` evidence and `Resume and Execution Handoff`.

No checklist step was added, removed, or re-scoped; no acceptance criterion changed.

### Execute-agent instructions

Line numbers shift as you edit — anchor on code text, not on the numbers below.

1. **S1.1 — env key (`backend/src/config/env.ts`).** Directly below `INVITE_RESEND_COOLDOWN_SECONDS` (`:67-71`), add:

   ```ts
       /** Maximum mail-sending invitations per actor per hour (resolved default 20). */
       INVITE_SEND_MAX_PER_HOUR: z.preprocess(
         emptyToUndefined,
         z.coerce.number().int().positive().optional(),
       ),
   ```

   No zod default (the resolved default lives in code, matching the cooldown key). `.positive()` is what rejects `0` and `-1`; an empty string becomes `undefined` through `emptyToUndefined`.

2. **S1.2 — new `backend/src/lib/invite-budget.ts`.** Exact shape:

   ```ts
   import type { FastifyInstance, FastifyRequest } from "fastify";
   import type { Env } from "../config/env";
   import { AppError } from "./errors";
   import type { TokenPayload } from "../types/fastify";

   export const DEFAULT_INVITE_SEND_MAX_PER_HOUR = 20;

   /** Resolve the cap in code: the env schema deliberately has no zod default. */
   export function resolveInviteSendMax(
     env: Pick<Env, "INVITE_SEND_MAX_PER_HOUR">,
   ): number {
     return env.INVITE_SEND_MAX_PER_HOUR ?? DEFAULT_INVITE_SEND_MAX_PER_HOUR;
   }

   /** One bucket per authenticated actor; a missing principal shares one bucket. */
   export function inviteBudgetKey(request: FastifyRequest): string {
     const user = request.user as TokenPayload | undefined;
     return user?.sub ? `invite:${user.sub}` : "invite:anonymous";
   }

   export type InviteBudget = (request: FastifyRequest) => Promise<void>;

   /**
    * Shared per-actor invitation budget. `app.createRateLimit` uses the same
    * in-memory store as the global limiter but is not subject to its
    * "already ran" request flag, so it can be called from a handler after the
    * global hook. Call it only when an invite is actually issued.
    */
   export function createInviteBudget(
     app: FastifyInstance,
     max: number = DEFAULT_INVITE_SEND_MAX_PER_HOUR,
   ): InviteBudget {
     const limiter = app.createRateLimit({
       max,
       timeWindow: "1 hour",
       keyGenerator: inviteBudgetKey,
     });
     return async (request) => {
       const result = await limiter(request);
       if (!result.isAllowed && result.isExceeded) {
         throw new AppError(
           429,
           "RATE_LIMITED",
           `Too many invitations, retry in ${result.ttlInSeconds} seconds`,
         );
       }
     };
   }
   ```

   Keep the key free of user-controlled text beyond the UUID `sub`; never log it.

3. **S2 — wire the three mail paths (`backend/src/routes/users.ts`).** At the very top of the exported `usersRoutes` plugin body add:

   ```ts
     const inviteBudget = createInviteBudget(app, resolveInviteSendMax(app.config));
   ```

   Then, changing nothing else:

   - `POST /users` (`:334-361`) — give the transaction result a name and call the budget after the `try/catch`, only when a token exists:

     ```ts
         const created = await app.db.transaction(async (tx) => {
           let account: Awaited<ReturnType<typeof insertAccount>>;
           try {
             // ... existing managerId check and insertAccount call, unchanged ...
             account = await insertAccount(tx, { /* existing fields */ });
           } catch (error) {
             if (isUniqueViolation(error)) throw conflict("Email is already registered");
             throw error;
           }
           // Count only a create that issued an invite; a 429 rolls this account back.
           if (account.token) await inviteBudget(request);
           return account;
         });
     ```

   - `POST /users/:id/invite` (`:401-408`) — immediately after `issueInvite` succeeds and **before** `logActivity`:

     ```ts
         const token = await issueInvite(tx, id, { now, cooldownSeconds });
         // Count the issuance before the activity row: a 429 rolls both back.
         await inviteBudget(request);
         await logActivity(tx, { /* unchanged */ });
     ```

   - `PATCH /users/:id` (`:505-511`) — inside the `effects.reinvite` branch only, after `issueInvite`:

     ```ts
         let token: string | null = null;
         if (effects.reinvite) {
           token = await issueInvite(tx, id, { now, cooldownSeconds: 0 });
           // A 429 rolls the email change, the token and the activity rows back.
           await inviteBudget(request);
         } else if (effects.expireInvites) {
     ```

   - **Do not** call the budget on the password-create branch, the `expireInvites` branch, `revokeSessions`, any non-reinvite PATCH, the import path, or `set-password`. A 409/403/cooldown/validation failure must not consume a slot.

4. **S3 — render-time sanitiser (`backend/src/lib/invite-email.ts`).** Add above `renderInviteEmail`:

   ```ts
   const CONTROL_OR_INVISIBLE =
     /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g;
   const LINK_TOKEN = /(?:https?:\/\/|www\.|mailto:)\S*/gi;

   /** Display-only cleaning: stored names are never rewritten. */
   export function sanitizeDisplayName(value: string): string {
     const cleaned = value
       .normalize("NFKC")
       .replace(CONTROL_OR_INVISIBLE, " ")
       .replace(LINK_TOKEN, " ")
       .replace(/\s+/g, " ")
       .trim();
     const capped = Array.from(cleaned).slice(0, 80).join("");
     return capped.length > 0 ? capped : "there";
   }
   ```

   In `renderInviteEmail`, compute `const safeName = sanitizeDisplayName(name);` once and use `Hello ${safeName},` in `text` and `<p>Hello ${escapeHtml(safeName)},</p>` in `html`. Do not change the signature, the subject, the link, the hours or `schoolName`.

5. **S4 — tests.**

   - New `backend/tests/invite-budget.test.ts` with exactly three `it` blocks: (1) `DEFAULT_INVITE_SEND_MAX_PER_HOUR === 20`, `resolveInviteSendMax({}) === 20`, `resolveInviteSendMax({ INVITE_SEND_MAX_PER_HOUR: 5 }) === 5`, `inviteBudgetKey` → `invite:<sub>` and `invite:anonymous`; (2) direct helper with `max: 1` and a request object `{ user, routeOptions: { config: {} } }`: first resolves, second rejects with `{ statusCode: 429, code: "RATE_LIMITED" }` and a message matching `/^Too many invitations, retry in \d+ seconds$/`, a second actor still resolves; (3) an injected HTTP probe with `max: 2`: actor A → `200`, `200`, `429` (body message asserted), actor B → `200`. Build the app with `Fastify()`, `await app.register(rateLimit, { max: 1000, timeWindow: "1 minute" })`, then `createInviteBudget`, then the route, then `await app.ready()`; `await app.close()` in `finally`. The probe route sets `request.user` in a `preHandler` from an `x-actor` header (`{ sub, role: "manager", email }`).
   - Extend `backend/tests/invites.test.ts` with two `it` blocks: (a) `sanitizeDisplayName` strips CR/LF/C0/C1, soft hyphen, bidi/zero-width and `\uFEFF`; removes `http://`, `https://`, `WWW.`, `mailto:` tokens; collapses runs of whitespace; caps a 120-character hostile string at 80 code points; returns `there` for `""` and `"   "`; leaves `"Ana María O'Neill"` and `"Zoë"` intact; (b) `renderInviteEmail` with `name: "Evil\r\nBcc: x http://evil.example <script>alert(1)</script>"` → `text` greeting starts `Hello Evil`, contains no `\r`/`\n` in the greeting and no `http`; `html` contains `&lt;script&gt;` and never `<script>`; subject stays `"Set your Lumina ESL password"`.
   - Extend `backend/tests/db-types.test.ts` `describe("env defaults")` with one `it`: absent → `undefined`, `""` → `undefined`, `"5"` → `5`, `"0"` and `"-1"` → `safeParse(...).success === false`.
   - Run `npm run test --workspace @lumina/backend`; expect **14 files / 118 tests**. If the number differs, the difference is an edit outside S4 — investigate; do not "fix" the expectation.

6. **S5.1/S5.2 — harness env (must be saved before any smoke/e2e run).** `backend/scripts/smoke.ts` `loadEnv` (`:63-75`): add `INVITE_SEND_MAX_PER_HOUR: "100000"` beside `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX`. `frontend/playwright.config.ts` backend `env` (`:52-58`): add `INVITE_SEND_MAX_PER_HOUR: "100000"`. Update the existing explanatory comment to say the invite budget is raised for the suite's own volume.

7. **S5.3 — smoke block.** Insert at the **end** of `invitesScenario()`, after the AC-20 rollback block and before the closing brace (currently `:1660`):

   ```ts
     // 10. Invite mail content: a hostile display name is sanitised, never markup or a link.
     const hostileEmail = emailFor("inv-hostile");
     const hostile = await call(tok("admin"), "POST", "/users", {
       name: "Evil\r\nBcc: leak@example.test http://evil.example/path <script>alert(1)</script>",
       email: hostileEmail,
       role: "student",
     });
     expectStatus(hostile, 201, "create with a hostile display name");
     const hostileMessages = outboxFor(hostileEmail);
     check(hostileMessages.length === 1, "the hostile-name invite was captured once");
     const hostileMessage = hostileMessages[0]!;
     const greeting = hostileMessage.text.split("\n")[0] ?? "";
     check(greeting.startsWith("Hello Evil"), `hostile greeting is sanitised: ${JSON.stringify(greeting)}`);
     check(!/[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/.test(greeting), "the greeting carries no control or invisible characters");
     check(!/(?:https?:\/\/|www\.|mailto:)/i.test(greeting), "the greeting carries no link token");
     check(Array.from(greeting).length <= 88, "the greeting is capped at 80 code points");
     check(hostileMessage.html.includes("&lt;script&gt;") && !hostileMessage.html.includes("<script>"), "hostile markup is escaped in the HTML body");
     check(hostileMessage.subject === "Set your Lumina ESL password", "the invite subject is unchanged");
   ```

   Exactly eight check increments (`expectStatus` + 7 `check`s) ⇒ smoke total **1071**, `invites` **139**. The fixture matches `smoke-{runId}-%` and is archived by the existing cleanup.

8. **S6 — docs.** `backend/.env.example`: after the cooldown block add `# Maximum mail-sending invitations per actor per hour (default 20)` + `INVITE_SEND_MAX_PER_HOUR=20`. `process/context/all-context.md`: add the key to the environment list (default 20; smoke/e2e 100000; in-memory per actor). `process/context/auth/jwt-cookie-flow.md`: in the rate-limit section, name the three mail vectors (create, resend, admin email change) and the shared per-actor 20/hour budget, and say the admin email-change path is counted too. Re-read each edited line; `git diff --check` must be clean.

9. **High-risk pack before DONE** (see `High-risk pack` below). Without `review-decision.json` the work is not ready; say so explicitly rather than implying approval.

10. **Do NOT touch:** `frontend/**` except the Playwright backend env; `backend/src/db/**`; `backend/src/app.ts`; `backend/src/routes/auth.ts`; `backend/src/lib/{invites,mailer,activity,user-edit-policy,errors}.ts`; `backend/src/plugins/**`; `package.json` / lockfiles; any env file other than `backend/.env.example`; demo mode; any archived plan or report; the umbrella YAML frontmatter. Do not run `db:reset`, `db:push`, `TRUNCATE`, or mutate dev rows beyond the disposable fixtures; do not send real mail in any gate.

### Test gates

Run from the repo root in PowerShell. Tier tags: **FA** = fully-automated, **HY** = hybrid (local Postgres + `backend/.env`), **AP** = agent-probe.

**After S1** (env + helper)
```powershell
npm run typecheck                                  # FA  exits 0
npm run lint                                       # FA  exits 0
npm run test --workspace @lumina/backend           # FA  13 files / 112 tests (S4 not written yet)
```

**After S4** (tests)
```powershell
npm run test --workspace @lumina/backend           # FA  14 files / 118 tests; invite-budget 3, invites +2, db-types +1
```
Proves AC 1, 3, 6, 7 at the unit level (shared bucket, per-actor isolation, 429 code/message, env parsing, sanitiser, escaped HTML).

**After S5.1 + S5.2 + S5.3** (smoke)
```powershell
npm run smoke                                      # HY  18/18 domains, 1071 checks (invites 131 -> 139), exit 0
```
Proves AC 4, 5, 7 against the real dev database and the array mailer: password-create sends nothing, the invite flows still work, the captured message is sanitised. It does **not** prove a live 429 (the cap is raised for this run).

**EVL low-cap probe (AP; mandatory)**
```powershell
netstat -ano | findstr ":4300"                     # must print no listener; if it does, STOP and ask
# terminal 1 (fresh process, in-memory budget starts empty):
$env:PORT="4300"; $env:INVITE_SEND_MAX_PER_HOUR="2"; $env:MAIL_MAILER="log"; npm run start --workspace @lumina/backend
# terminal 2:
#   POST /api/v1/auth/login  { email: "admin@lumina.school", password: "Password123!" }        -> 200 + token
#   POST /api/v1/users  { name: "Probe one", email: "probe-budget-<ts>-1@lumina.test", role: "student" } -> 201
#   POST /api/v1/users  { name: "Probe two", email: "probe-budget-<ts>-2@lumina.test", role: "student" } -> 201
#   POST /api/v1/users  { name: "Probe three", email: "probe-budget-<ts>-3@lumina.test", role: "student" } -> 429 RATE_LIMITED
#   GET  /api/v1/users?q=probe-budget-<ts>                                                      -> exactly 2 items
#   DELETE /api/v1/users/<id1> ; DELETE /api/v1/users/<id2>                                     -> 200 (archive fixtures)
```
Proves AC 1, 2 and 5 end to end at the real call sites, including rollback (the third e-mail has no user row) and no real mail (`log`). Record the status codes, the 429 body, the listing count and the archive results in `verification.json`.

**Full exit gate (after S6, re-run by EVL)**
```powershell
npm run typecheck
npm run lint
npm run test --workspace @lumina/backend           # 14 / 118
npm run test --workspace @lumina/frontend          # 14 / 87 (unchanged - no frontend source touched)
npm run smoke                                      # 18 domains / 1071 checks
netstat -ano | findstr ":3000 :3100 :4000 :4300"   # must print no listener
npm run e2e                                        # 33 API + 6 demo; API subject to the documented dev quota gap
npm run e2e:demo --workspace @lumina/frontend
git diff --check
git status --porcelain -- backend/src/db           # must print nothing
git status --porcelain -- frontend                 # only playwright.config.ts if edited there
git diff --stat -- package.json package-lock.json backend/package.json frontend/package.json   # must print nothing
```

**Harness validators (FA; expected output on the right)**
```powershell
node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/launch-readiness/completed/per-sender-invite-limit_26-11-26/per-sender-invite-limit_PLAN_26-11-26.md   # failures: [], warnings: []
node .claude/skills/vc-audit-plans/scripts/validate-plan-inventory.mjs                 # failures: []; 4 pre-existing "missing phase rules" warnings
node .claude/skills/vc-audit-context/scripts/validate-context-discovery.mjs            # exit 1, exactly one failure: ".agents/skills does not resolve to .claude/skills" (accepted, AGENTS.md)
node .claude/skills/vc-generate-context/scripts/validate-all-context.mjs               # failures: []
node .claude/skills/vc-audit-vc/scripts/validate-skills.mjs                            # exit 1, same single accepted failure
node .claude/skills/vc-audit-plans/scripts/validate-umbrella-state.mjs process/features/launch-readiness/active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md   # S7 only; failures: []
```
Two validators exit 1 by construction in this Windows checkout; count them green **only** when the sole failure line is the `.agents/skills` non-symlink one.

### High-risk pack

**Required: yes.** Two classes apply — **auth or identity** (a new per-actor throttle on authenticated endpoints that send mail) and **untrusted input rendered into e-mail** (user-supplied names reach text and HTML bodies). Minimum tier Hybrid, satisfied by smoke + the low-cap probe.

Location (task-folder colocated, matching the `manager-team-edits` precedent; moves with the folder on archive): `process/features/launch-readiness/completed/per-sender-invite-limit_26-11-26/harness/per-sender-invite-limit/`

- `risk-gate.json` — classes above, `riskLevel: "high"`, `mustStopBeforeFinalize: true`, `humanApprovalRequired: true`, plan path, and a "why" paragraph (mail-bombing bound + content injection surface; no schema/env/secret change).
- `context-snippets.json` — `users.ts` three paths before/after, `invite-budget.ts` new, `invite-email.ts` before/after, `env.ts:67-71`, `smoke.ts:1378-1394` helpers.
- `verification.json` — unit/integration results, smoke numbers (1071, invites 139), the probe transcript (statuses, 429 body, listing count, archive results), full gate list with observed numbers.
- `review-decision.json` — explicit APPROVE/REJECT + rationale + timestamp from `vc-code-reviewer` and the user; no implicit approval.
- `adversarial-validation.json` — scenarios ruled out: mixing create + resend + email-change to bypass one bucket; per-actor isolation; password-create not consuming; cooldown/409/403 not consuming; rollback leaves no user/token/activity; CRLF header injection; HTML injection; bidi/zero-width spoofing; uppercase/`mailto:`/`www.` link variants; restart reset and replica multiplication (documented, not defects); anonymous bucket unreachable behind auth.

### Backlog artifacts

- **Move + resolve:** `process/features/launch-readiness/backlog/per-sender-invite-limit_NOTE_25-11-26.md` → the task folder, with `status: RESOLVED 26-11-26 — shared in-memory 20/hour per-actor budget across create/resend/email-change + render-time sanitiser` and a `## Resolution` section (chosen approach, rejected options, residuals). Keep the historical `## Gap` / `## Options` / 26-11-26 addendum.
- **New, stays in backlog:** `process/features/launch-readiness/backlog/invite-budget-in-memory_NOTE_26-11-26.md` — records that the budget resets on restart and is per process (N replicas = N× the cap), names the two upgrade paths (Redis store, or migration `0008` ledger with `auth_tokens.created_by`), and states that Phase 06's single API container makes this acceptable for v1.
- **Phase 06 carry-in:** CI and Compose must pass `INVITE_SEND_MAX_PER_HOUR` through to any process that runs smoke/e2e (high value), document the production default of 20, and keep the API e2e suite proving itself on a fresh seeded database.

### Known gaps / accepted residuals

The nine residuals in `Known Gaps / Accepted Residuals` (in-memory scope, bulk onboarding, no `Retry-After`, attempts consume, per-actor not per-recipient, display-only sanitiser, import sends no mail, no e2e 429, bare-domain/plain-email auto-link) are accepted as written. Two conditions from V7: residual 1 gets the durable `invite-budget-in-memory` backlog note above, and residual 9 is restated in the report and `verification.json` so it is not lost.

Not proven by any gate here: multi-replica behaviour, restart persistence, real SMTP delivery, header-level behaviour of a specific mail client, and legacy/import name cleanup (deliberately unchanged).

### Accepted by

> `Accepted by: user — 26-11-26 — "we can go ahead and ENTER EXECUTE MODE" (S1 → S6 accepted; 9 residuals and 12 plan corrections acknowledged by the plan review); S7 in UPDATE PROCESS.`
>
> Approval channel: explicit "ENTER EXECUTE MODE" in the orchestrator session, 26-11-26.

## Resume and Execution Handoff

- **Selected plan file path:** `process/features/launch-readiness/completed/per-sender-invite-limit_26-11-26/per-sender-invite-limit_PLAN_26-11-26.md` (archived from `active/` by UPDATE PROCESS, 27-11-26)
- **Last completed step:** step 7 UPDATE PROCESS (27-11-26) — all seven steps complete; report at `per-sender-invite-limit_REPORT_26-11-26.md`.
- **Validate-contract status:** CONDITIONAL PASS — see `## Validate Contract`.
- **Supporting context files loaded:** `process/context/all-context.md`; `process/context/auth/{all-auth,jwt-cookie-flow}.md`; `process/context/tests/all-tests.md`; `.claude/skills/vc-generate-plan/SKILL.md` + `references/generate-plan.md`; `process/features/launch-readiness/backlog/per-sender-invite-limit_NOTE_25-11-26.md`; umbrella `lumina-v1-finish-umbrella_PLAN_23-11-26.md`; precedent `completed/public-self-register-disable_26-11-26/public-self-register-disable_PLAN_26-11-26.md`; `phase-blast-radius-registry.md`.
- **Code anchors verified 26-11-26:** `backend/src/routes/users.ts:120-170` (`insertAccount`), `:305-377` (`POST /users`), `:379-422` (`POST /:id/invite`), `:424-566` (`PATCH /:id`, `effects.reinvite` at `:506-508`, mail at `:558-564`); `backend/src/lib/invites.ts:129-188` (`issueInvite`), `:249-287` (`deliverInvite`); `backend/src/lib/invite-email.ts:14-21` (`escapeHtml`), `:27-55` (render); `backend/src/config/env.ts:41-71`; `backend/src/lib/errors.ts:1-18` (`AppError`); `backend/src/routes/auth.ts:195-219` (callable limiter pattern); `backend/src/app.ts:120` (global limiter); `backend/src/lib/school-import.ts:513-533` (no mail); `backend/scripts/smoke.ts:63-77, 1378-1394, 1424-1443`; `frontend/playwright.config.ts:52-58`; `node_modules/@fastify/rate-limit/index.js:128-132` (shared store).
- **Next step for a fresh agent:** none for this plan — it is closed. The program continues with **Phase 06 (CI + Docker Compose)**, starting at RESEARCH on `active/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md`.
- **Carry-ins for Phase 06:** the `INVITE_SEND_MAX_PER_HOUR` override must also be present in any CI env that runs smoke/e2e against a real backend; CI must still prove the API e2e suite on a fresh seeded DB; the local dev quota gap is unchanged; and the missing `Retry-After` header is now a shared item for both limiters (residual R3).

**Next instruction:** none — plan closed 27-11-26. Re-run `validate-plan-artifact.mjs` after any further edit.
