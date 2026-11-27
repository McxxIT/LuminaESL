---
name: note:per-sender-invite-limit
description: "Backlog: per-actor invite and mail throttle plus restricting name content in invite emails"
date: 25-11-26
feature: launch-readiness
---

# Per-sender invite limit

status: RESOLVED 26-11-26 — shared in-memory 20/hour per-actor budget across create/resend/email-change + render-time sanitiser
item: account-invites review
priority: HIGH-ish. Managers (and admins) can trigger real outbound mail.

## Gap

- Rate limiting is per IP and per route only; a single signed-in actor can create or resend many invites, each a real email.
- User-supplied names are rendered into the invite email body and subject.

## Fix options

- A per-actor limit on create and resend (for example 20 per hour, counted from `auth_tokens` or `activity`), returning 429.
- Restrict or sanitise name content in the invite email (length cap, strip links and control characters).
- Gate: smoke case for the 21st invite in an hour; unit test for the sanitiser.

## Updated by manager-team-edits (26-11-26)

- A new mail vector exists: an admin changing an INVITED person's email re-issues the invitation with the resend cooldown bypassed (`cooldownSeconds: 0`, decision D8) and mails the new address. Bounded today only by admin-only access and the per-IP route limit.
- Every invite issued by that path writes a `user.invite_resent` activity row (targetId = the user, actor = the admin), so a per-actor limit can count these rows too. Count both create and PATCH-issued invites.
- The 30 s resend cooldown stays the only per-actor guard for the Resend button; it is deliberately bypassed for the email-change path and for `POST /users`.

## Resolution (26-11-26)

Plan: `per-sender-invite-limit_PLAN_26-11-26.md`; report: `per-sender-invite-limit_REPORT_26-11-26.md` (both in this folder).

**Chosen approach.**

- One shared limiter, `backend/src/lib/invite-budget.ts`, built once per plugin registration from `app.createRateLimit({ max, timeWindow: "1 hour", keyGenerator })` with a total key `invite:{user.sub}`. `createRateLimit` calls `applyRateLimit` directly and never touches the `rateLimitRan` flag, so it is safe to call from a handler after the global hook.
- A single cap of **20 per hour per actor** (`INVITE_SEND_MAX_PER_HOUR`, optional, resolved default 20 in code). The call is made **inside the existing transaction, after the invite is actually issued**, so a 429 rolls the account, token, email change and activity rows back and no mail is delivered. A create with an admin-supplied password issues no invite and consumes no slot.
- All three vectors are covered — `POST /users` (no password), `POST /users/:id/invite`, and `PATCH /users/:id` when an admin changes an invited person's email — so mixing them cannot bypass the counter.
- The name problem is solved at **render time** in `sanitizeDisplayName` (`backend/src/lib/invite-email.ts`): NFKC, strip `\p{Cc}\p{Cf}` (CR/LF, C1, soft hyphen, bidi, zero-width), strip `http(s)://` / `www.` / `mailto:` tokens, collapse whitespace, cap 80 code points, empty → `there`. Stored names are never rewritten; HTML is still escaped and the subject is unchanged.
- Harness caps raised to `100000` in `backend/scripts/smoke.ts` and `frontend/playwright.config.ts`, mirroring `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX`.

**Rejected options.**

- **Database ledger** (count `auth_tokens` / `activity` rows, migration `0008` with `auth_tokens.created_by`): exact and restart-proof, but needs a migration and a new column for a bound the single-container v1 does not need. Kept as an upgrade path (see `invite-budget-in-memory_NOTE_26-11-26.md`).
- **Role-split caps** (manager 20 / admin 60): a second config key and a `max`-as-function for a benefit the low-cap probe already provides.
- **Input-time validation** (reject a name containing controls at `POST /users`): changes the accepted-name contract, leaves legacy rows untouched anyway, and would not help the admin email-change path.
- **Stripping every dotted token or bare e-mail address from the greeting:** mangles legitimate names; accepted residual instead.

**Evidence.** Backend 14 files / 118 tests; smoke 18/18 domains, 1071 checks (`invites` 139); low-cap live probe (cap 2) → 201, 201, 429 `RATE_LIMITED`, listing exactly 2, both archives 200. Full pack in `harness/per-sender-invite-limit/`.

**Residuals carried forward.** In-memory/per-process scope (`invite-budget-in-memory_NOTE_26-11-26.md`); bulk onboarding needs the env key raised; no `Retry-After` header (shared Phase 06 item); per-actor not per-recipient; display-only sanitiser; bare-domain auto-link; no e2e 429 test.
