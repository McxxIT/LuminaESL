---
name: note:public-self-register-decision
description: "Backlog: product decision on public POST /auth/register student sign-up with a self-chosen password, which sits outside the invite model"
date: 25-11-26
feature: launch-readiness
---

# Public self-registration decision

status: RESOLVED 26-11-26 — endpoint retained but always refuses with 403 FORBIDDEN (invite-only); archived with the task folder `completed/public-self-register-disable_26-11-26/`
item: account-invites review
priority: HIGH-ish

## Gap

`POST /auth/register` (public student sign-up with a password the user picks) was not changed by the invite fix. Every other account path is now invite-only with an unusable hash until activation, so open self-registration was an inconsistent trust boundary.

## Options

- Remove or disable it in API mode (invite-only school).
- Keep it, but require approval or an email-verification token through `auth_tokens`.
- Keep as is and document the decision.

## Resolution

**Chosen:** keep the public URL, disable self-registration by always answering `403 FORBIDDEN` with the fixed message `Self-registration is disabled. Accounts are created by invitation only.`

- The handler is a synchronous throw before any body access: no schema, no validation oracle, no DB call, no session, no `Set-Cookie`, no `users`/`student_profiles` insert, and no duplicate-email oracle (two addresses produce byte-identical bodies).
- Rejected: delete the route (404 hides the policy), `410 Gone` (new status code for no caller benefit), keep-active-with-approval (duplicates the invite model and keeps an anonymous creation path), keep-as-is-and-document.
- The replacement path is the existing invite flow: admin/manager `POST /users` → `auth_tokens` invitation → `POST /auth/set-password`.
- "API mode" is the backend: demo mode never calls `/api/v1`, so the change cannot affect demo parity.
- Deliberately unchanged: the inert `/auth/register` allowlist entry in the frontend client, and the admin-only `POST /users` optional-password path.

**Evidence:** plan and report in `completed/public-self-register-disable_26-11-26/`; high-risk pack in `harness/public-self-register-disable/`. Backend 112 tests, smoke 18/18 1063 checks, demo e2e 6/6; the local API e2e gate is red only on the dev-data localStorage quota gap (`backlog/e2e-api-cache-quota_NOTE_26-11-26.md`), deferred to Phase 06 CI by user decision.

**Residual:** accounts created through the old path before 26-11-26 remain active (`backlog/legacy-self-registered-accounts_NOTE_26-11-26.md`).
