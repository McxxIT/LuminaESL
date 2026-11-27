---
name: report:per-sender-invite-limit
description: "Report: pre-Phase-06 follow-up #3 — one shared in-memory 20/hour per-actor invite budget across create, resend and admin email-change, plus a render-time display-name sanitiser for the invite email"
date: 27-11-26
feature: launch-readiness
metadata:
  node_type: memory
  type: report
  feature: launch-readiness
  phase: pre-06-followup-3
---

# Per-Sender Invite Limit — Report

**Program:** lumina-v1-finish (umbrella: `active/lumina-v1-finish_23-11-26/lumina-v1-finish-umbrella_PLAN_23-11-26.md`)
**Task folder:** `completed/per-sender-invite-limit_26-11-26/`
**Plan:** `per-sender-invite-limit_PLAN_26-11-26.md`
**Backlog item retired:** `per-sender-invite-limit_NOTE_25-11-26.md` (resolved, archived in this folder)
**Status:** COMPLETE — code approved, EVL PASS with one accepted environmental gap, high-risk pack approved by the user; execution commit `4fe6d01`
**Date:** 26–27-11-26

## 1. What this closed

Two gaps left open by `account-invites` and widened by `manager-team-edits`:

1. **Unbounded mail from one actor.** Rate limiting was per IP and per route only. A signed-in admin or manager could create or resend invitations without limit, each a real outbound email. `manager-team-edits` added a third vector — an admin changing an *invited* person's email re-issues the invitation with the 30 s recipient cooldown bypassed — bounded only by admin-only access and the coarse per-IP ceiling.
2. **User-supplied names rendered into mail.** The invite greeting interpolated the stored name into both the text and HTML bodies with only HTML escaping: CRLF header-injection characters, bidi/zero-width spoofing characters and clickable `http(s)://` / `www.` / `mailto:` tokens all survived.

**Decision (user, 26-11-26):** one shared in-memory limiter with a single cap of **20 mail-sending invitations per actor per rolling hour** (`INVITE_SEND_MAX_PER_HOUR`), and a **render-time** name sanitiser. A database-backed ledger (migration `0008` with `auth_tokens.created_by`) and role-split caps (manager 20 / admin 60) were considered and rejected: the ledger needs a migration and a schema column for a bound the single-container v1 does not need, and role splits add a second config key and a `max`-as-function for a benefit the low-cap probe already provides.

## 2. Change

| Surface | Change |
|---|---|
| `backend/src/lib/invite-budget.ts` (new) | `DEFAULT_INVITE_SEND_MAX_PER_HOUR = 20`; `resolveInviteSendMax(env)`; `inviteBudgetKey(request)` → `invite:{sub}` / `invite:anonymous` (total, never throws); `createInviteBudget(app, max)` wraps `app.createRateLimit({ max, timeWindow: "1 hour", keyGenerator })` and throws `AppError(429, "RATE_LIMITED", "Too many invitations, retry in N seconds")` when the window is exhausted |
| `backend/src/config/env.ts` | Optional `INVITE_SEND_MAX_PER_HOUR` (`emptyToUndefined`, `z.coerce.number().int().positive().optional()`), no zod default so the code default of 20 applies and literal `Env` test objects keep compiling |
| `backend/src/routes/users.ts` | One limiter instance per plugin registration (`:227`); called inside the existing transaction on all three mail paths — `POST /users` only when a token was issued (`if (account.token)`, `:366`), `POST /users/:id/invite` after `issueInvite` (`:410`), `PATCH /users/:id` in the `effects.reinvite` branch (`:519`) |
| `backend/src/lib/invite-email.ts` | New exported `sanitizeDisplayName`: NFKC → strip `\p{Cc}\p{Cf}` → strip `https?://`/`www.`/`mailto:` tokens → collapse whitespace → trim → cap 80 code points → empty becomes `there`; the greeting uses `safeName`, HTML still escaped, subject unchanged |
| `backend/tests/invite-budget.test.ts` (new) | 3 DB-free tests: defaults/keying, direct helper at max 1 (second call 429, second actor unaffected), injected HTTP route at max 2 (200, 200, 429, other actor 200) |
| `backend/tests/invites.test.ts` | +2 tests: hostile name stripped and capped; rendered greeting sanitised, HTML escaped, subject unchanged |
| `backend/tests/db-types.test.ts` | +1 test: env key absent/empty → undefined, `5` → 5, `0`/`-1` rejected |
| `backend/scripts/smoke.ts` | Harness `INVITE_SEND_MAX_PER_HOUR: "100000"`; +8 checks in `invitesScenario` on a hostile display name through the real array-mailer outbox |
| `frontend/playwright.config.ts` | Backend webServer env gains `INVITE_SEND_MAX_PER_HOUR: "100000"` with the existing rationale comment |
| `backend/.env.example` | Documented `INVITE_SEND_MAX_PER_HOUR=20` with the bulk-onboarding and harness-override notes |
| `process/context/all-context.md`, `process/context/auth/jwt-cookie-flow.md` | Env key and the per-actor budget (three vectors, key, transaction/rollback rule, restart/per-process scope, harness override) |

**Not changed (deliberately):** `backend/src/db/**` (no migration — `0008` stays free), `package.json`/lockfiles, `backend/src/app.ts`, `backend/src/routes/auth.ts`, `backend/src/lib/{invites,mailer,activity,user-edit-policy}.ts`, all frontend source, demo mode, and every stored name (the sanitiser is display-only).

## 3. Gate results (EVL, re-run 26-11-26)

| Gate | Result |
|---|---|
| `npm run typecheck` | PASS — 0 |
| `npm run lint` | PASS — 0 (after replacing the literal C0/C1 regex range with `\p{Cc}\p{Cf}`, which ESLint `no-control-regex` rejects) |
| `npm run test --workspace @lumina/backend` | PASS — 14 files / **118 tests** (baseline 13 / 112) |
| `npm run test --workspace @lumina/frontend` | PASS — 14 files / 87 tests (unchanged) |
| `npm run smoke` | PASS — 18/18 domains, **1071 checks**; `invites` **139** (was 131); auth 61, team-edits 224 |
| `npm run e2e:api` | **31/33** — the two known dev-quota failures only (see §4) |
| `npm run e2e:demo` | PASS — 6/6 |
| `git diff --check` | PASS — 0 |
| `git status --porcelain -- backend/src/db` | PASS — empty (no migration, no schema change) |
| dependency diff (`package.json`, lockfile, both workspaces) | PASS — empty |
| `validate-plan-artifact.mjs --strict` | PASS — 0 failures, 0 warnings, 604 lines |
| `validate-plan-inventory.mjs` | PASS — `failures: []`; 4 pre-existing `missingPhaseRules` warnings |
| `validate-context-discovery.mjs` | ACCEPTED exit 1 — single `.agents/skills` non-symlink failure (documented in `AGENTS.md`) |
| `validate-all-context.mjs` | PASS — 0 failures, 0 warnings |
| `validate-skills.mjs` | ACCEPTED exit 1 — same single failure |
| `validate-umbrella-state.mjs` | PASS — 0 failures, 0 warnings |

Post-archive note: re-running `validate-plan-artifact.mjs --strict` on the file now that it lives in `completed/` reports the content as `failures: 0, warnings: 0, lines: 604` plus one path-scope failure ("is not under `process/features/*/active/`"). That failure is inherent to the validator's active-plan scope and reproduces identically on the archived `manager-team-edits_PLAN_26-11-26.md`, so it is not a defect in this artifact.

**Low-cap live probe** (fresh backend process, `PORT=4300`, `INVITE_SEND_MAX_PER_HOUR=2`, `MAIL_MAILER=log`, local database; port verified free before start and stopped after):

- `POST /api/v1/users` ×1 → `201`
- `POST /api/v1/users` ×2 → `201`
- `POST /api/v1/users` ×3 → `429` `{"error":{"code":"RATE_LIMITED","message":"Too many invitations, retry in 3581 seconds"}}`
- `GET /api/v1/users?q=probe-budget-<ts>` → `200`, **exactly 2 items** (the refused create left no row)
- `DELETE` both fixtures → `200`, `200`

This is the end-to-end proof at the real call sites: the counter is shared state, the 429 rolls the transaction back, and no mail is sent in `log` mode.

## 4. The one red gate, and why it ships

`npm run e2e:api` is 31/33, and **not** because of this change:

- `frontend/**` is unchanged except `playwright.config.ts`; no e2e spec touches invites, the budget or the mail bodies.
- The two failures are `cache-keys.spec.ts:25` ("keeps the local store untouched and captures it for import") and `no-demo-seed.spec.ts:99` ("boots over a stale cache with no demo seed records and no reset control"), both the `QuotaExceededError` on `lumina-school:api-cache` already recorded in `e2e-api-cache-quota_NOTE_26-11-26.md`: the dev `lumina` bootstrap is ~5.64 MB against a ~5 MB localStorage origin quota.

**Decision (user, 26-11-26, unchanged):** accept as a known environmental gap; **Phase 06 CI must prove the 33-case API gate against a fresh seeded database**. No dev-data prune and no cache change in this pass.

## 5. Review findings (approved-with-concerns)

The planned independent `vc-code-reviewer` pass could not run — subagent dispatch is unavailable in this environment (provider usage limit) — so the diff was reviewed in-session and the substitution is recorded in the pack (N6). Full pack: `harness/per-sender-invite-limit/{risk-gate,context-snippets,verification,adversarial-validation,review-decision}.json` (5 files, valid JSON).

| # | Severity | Finding |
|---|---|---|
| N1 | by design | no `Retry-After` header on the budget 429; the TTL is in the message only, matching the existing per-IP ceiling (residual R3) |
| N2 | cosmetic | the budget 429 also carries the **global** limiter's `x-ratelimit-limit: 300` / `x-ratelimit-remaining` headers, which describe the wrong limit |
| N3 | accepted | "a password create never burns a slot" is proven by `if (account.token)` inspection, not by a test; smoke cannot cover it because it uses the invite path |
| N4 | nit | the smoke bound is `<= 88` code points for an 80-cap greeting (`Hello ` + 80 + `,` = 87) — one looser than necessary |
| N5 | nit | the `invite:anonymous` fallback bucket is unreachable (all three call sites are behind `requireRole`); defensive only |
| N6 | process | the review is **not independent**; the user decision is the only external check on the pack |

## 6. Accepted residuals

1. **In-memory, per-process:** N replicas = N × the cap; a restart clears the buckets. Durable note: `backlog/invite-budget-in-memory_NOTE_26-11-26.md`. Acceptable because Phase 06 runs one API container.
2. **Bulk onboarding:** more than 20 hand-sent invitations per actor per hour needs the env key raised for that window. The school importer sends no mail and is unaffected.
3. **No `Retry-After`** on either limiter's 429 — carried into Phase 06 as a shared item.
4. **Attempts that reach issuance consume the slot** even if a later step rolls back, and a mail-send failure also consumes. Deliberate: attempts are counted, not deliveries.
5. **Per actor, not per recipient:** 20 invitations/hour may go to 20 arbitrary addresses. This is the bound the previous change left open, strictly improved but not a per-recipient ceiling.
6. **Display-only sanitiser:** stored and imported names keep their original bytes; only the invite greeting is cleaned.
7. **Import-created invites send no mail** and consume no budget; a later bulk resend is capped.
8. **No dedicated e2e 429 test:** the e2e backend runs with a raised cap for its own volume; the low-cap probe is the proof.
9. **Bare domains and plain e-mail addresses survive** in the greeting (only `http(s)://`, `www.` and `mailto:` are stripped), so a mail client may auto-link them. The greeting is a display string with no anchor; stripping arbitrary dotted tokens would mangle legitimate names.

## 7. Backlog produced / retired

- **Retired:** `backlog/per-sender-invite-limit_NOTE_25-11-26.md` → `status: RESOLVED 26-11-26`, `## Resolution` added, moved into this task folder with the historical `## Gap` / `## Fix options` / 26-11-26 addendum intact.
- **New:** `backlog/invite-budget-in-memory_NOTE_26-11-26.md` — restart reset and per-replica multiplication; the two upgrade paths (Redis store, or migration `0008` ledger with `auth_tokens.created_by`); why a single API container makes it acceptable for v1.

## 8. Process / context updates

- Umbrella `## Current Execution State` + `## Resume and Execution Handoff`: follow-up #3 done; next is **Phase 06 (CI + Docker Compose)** at RESEARCH.
- `phase-blast-radius-registry.md`: pre-06 addendum for this task (claims, no migration — `0008` stays free, sequential overlap with Phase 06's smoke/e2e and Playwright config).
- `process/context/all-context.md`: env key documented next to `INVITE_RESEND_COOLDOWN_SECONDS`.
- `process/context/tests/all-tests.md`: backend 112 → **118**, new `invite-budget.test.ts` (3), `invites.test.ts` 9 → 11, `db-types.test.ts` 6 → 7, smoke 1063 → **1071** with `invites` 131 → **139**.
- `process/context/auth/jwt-cookie-flow.md`: the per-actor budget paragraph (already landed in EXECUTE).

## 9. What this does not prove

- Multi-replica behaviour or restart persistence — the store is in-memory and per process by design.
- Real SMTP delivery or any specific mail client's header handling; every gate used the `array` or `log` mailer.
- That a legacy or imported display name renders safely anywhere other than the invite greeting.
- That the API e2e suite is green on this machine's dev data — it is not, by the accepted decision in §4.
- That a compromised admin is bounded per recipient: 20/hour per actor is the added bound, not a per-address one.

## 10. Verification pointers

- `harness/per-sender-invite-limit/verification.json` — 17 gate entries, 6 confirmed claims, the full probe transcript.
- `harness/per-sender-invite-limit/adversarial-validation.json` — 15 scenarios, 4 with recorded residuals (replicas, bulk onboarding, `Retry-After`, per-recipient).
- `harness/per-sender-invite-limit/review-decision.json` — verdict, N1–N6, R1–R9, user APPROVE 26-11-26.
- `harness/per-sender-invite-limit/risk-gate.json` — auth/identity + untrusted-email-content, `mustStopBeforeFinalize: true`.
- `harness/per-sender-invite-limit/context-snippets.json` — the 18 changed regions with line anchors.

**Next:** Phase 06 — CI + Docker Compose (`active/lumina-v1-finish_23-11-26/phase-06-ci-and-docker-compose_PLAN_23-11-26.md`), starting at RESEARCH. Carry-ins: `INVITE_SEND_MAX_PER_HOUR` in any CI process that runs smoke/e2e, the fresh-database API e2e proof, and the shared `Retry-After` item.
