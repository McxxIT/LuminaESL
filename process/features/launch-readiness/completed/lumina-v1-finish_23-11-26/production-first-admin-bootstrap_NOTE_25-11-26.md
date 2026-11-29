---
name: note:production-first-admin-bootstrap
description: "Backlog: no first-admin path in production once the seed refuses NODE_ENV=production"
date: 25-11-26
feature: launch-readiness
---

# Production first-admin bootstrap

status: RESOLVED 28-11-26 — `npm run admin:bootstrap` creates the first admin as an `invited` account and refuses when one exists
reason: The account-invites fix (25-11-26, Step C6) made `backend/src/db/seed.ts` refuse `NODE_ENV=production` (`assertSeedAllowed`). The seed was the only way to create the first admin.
item: account-invites plan, Open Item 3
priority: MEDIUM. Blocks a real production deploy. Phase 06 prerequisite: resolve or accept before Phase 06 ships production.

## Gap

- A fresh production database has no admin, and every route that creates accounts needs one.
- The seed's dev-only password must never reach production, so re-enabling the seed is not an option.

## Proposed fix

- A one-off CLI (for example `npm run admin:bootstrap --workspace @lumina/backend`) that creates the
  first admin as `invited`, issues an invite token through `lib/invites.ts`, sends it through the
  configured mailer, and prints nothing secret (no token, no link).
- Refuse to run when any admin already exists.
- Decide together with Phase 06 (Docker compose and the deploy runbook).

## Resolution (28-11-26)

Plan: `phase-06-ci-and-docker-compose_PLAN_23-11-26.md`; report: `phase-06-ci-and-docker-compose_REPORT_23-11-26.md` (both in this folder).

- **`backend/scripts/bootstrap-admin.ts`** (`npm run admin:bootstrap`, bundled to `dist/bootstrap-admin.mjs`): argv `<admin-email> [display-name]`, zod-validated, lowercase-normalised address.
- **Refusal first, before any write:** `assertBootstrapAllowed(adminCount)` in `backend/src/db/bootstrap-guard.ts`, kept pure so it is unit-testable without a database (2 tests, mirrors `seed-guard.ts`).
- **Creation:** one transaction inserts the admin as `invited` with `unusablePasswordHash()` and issues a single token through `issueInvite(tx, id, { now, cooldownSeconds: 0 })`; `deliverInvite` runs **after commit** with the configured mailer and `actorRole: "admin"`, so a mail failure cannot leave a half-created user.
- **No secret printed:** the CLI logs the address and whether the mail was sent. With `MAIL_MAILER=log` the address is masked and the link is never logged.
- **Production usage** is documented in the README and in the header of `docker-compose.prod.yml`: `docker compose -f docker-compose.yml -f docker-compose.prod.yml run --rm api node backend/dist/bootstrap-admin.mjs`.
- **Evidence:** pure-guard unit tests in the backend suite (15 files / 131 tests) and a disposable-database probe with `MAIL_MAILER=log` — first run created an `invited` admin with a `!unset$` hash, exactly one invite token, no token/link/password in stdout; second run exited 1 and created nothing.

## Next step

None for this note. The production deploy still needs TLS termination (the refresh cookie is `Secure` under `NODE_ENV=production`) — see the README and `backlog/compose-boot-verification_NOTE_27-11-26.md`.
