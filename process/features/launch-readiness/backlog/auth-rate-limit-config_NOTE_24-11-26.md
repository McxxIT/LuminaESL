---
name: note:auth-rate-limit-config
description: "Backlog: 429 responses from the global and auth rate limiters carry no Retry-After header"
date: 24-11-26
feature: launch-readiness
---

# Auth rate-limit follow-ups — remaining scope

status: MOSTLY RESOLVED 28-11-26 — only the `Retry-After` header is still open; it now lives in `retry-after-header_NOTE_27-11-26.md`
reason: Phase 06 absorbed the config and topology items; the header was deferred by decision D8.
item: Phase 03 reviewer findings L5 and L6, plus Phase 06 carry-ins
priority: low

## Resolved by Phase 06 (28-11-26)

- **No production cap** → `PRODUCTION_LIMITER_MAX = 1000` in `backend/src/config/env.ts`, enforced by `checkProductionLimits` inside the production `superRefine` for both `RATE_LIMIT_MAX` and `AUTH_RATE_LIMIT_MAX`. Development and test still accept 100000.
- **NODE_ENV dependence** → both compose files assert `NODE_ENV` explicitly (`development` in `docker-compose.yml`, `production` in `docker-compose.prod.yml`), and the CI `integration` job runs `NODE_ENV=test`.
- **sameSite lax** → accepted, not changed. The chosen topology is same-site (web and API on one host, different ports) or reverse-proxied; a split-origin deploy stays unsupported.
- **Cookieless refresh bucket** → reviewed, no change: the client treats a 429 on refresh as anonymous and does not loop or show an error on the login screen.

## Still open

- **`Retry-After`** on the global, auth and invite-budget 429s. Moved to `retry-after-header_NOTE_27-11-26.md`; do not track it here as well.

## Next step

None for this note. See `retry-after-header_NOTE_27-11-26.md`.
