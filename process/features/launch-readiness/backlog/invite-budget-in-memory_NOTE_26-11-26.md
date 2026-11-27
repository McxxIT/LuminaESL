---
name: note:invite-budget-in-memory
description: "Backlog: the per-actor invite budget is in-memory and per-process — resets on restart and multiplies per replica"
date: 26-11-26
feature: launch-readiness
---

# Invite budget is in-memory and per-process

status: OPEN — accepted for v1 (single API container in Phase 06); must be revisited before any horizontal scale-out
item: per-sender-invite-limit follow-up
priority: MEDIUM. Not a defect for the v1 topology; becomes one the moment the API runs more than one container.

## Gap

`backend/src/lib/invite-budget.ts` builds its limiter from `app.createRateLimit`, which uses `@fastify/rate-limit`'s default in-memory store. Two consequences:

- **Restart resets the window.** A process restart clears every bucket, so an actor who had spent 20 invitations gets 20 more immediately.
- **N replicas = N × the cap.** Each container keeps its own buckets, so a load-balanced deployment with 3 API containers allows up to 60 invitations per actor per hour, and the effective cap depends on how the load balancer distributes that actor's requests.

Neither is exploitable by a normal user in the current topology: the budget is a mail-volume bound on *authenticated admins and managers*, and the actor cannot force a restart or choose a replica. The residual risk is a compromised admin in a scaled-out deployment getting a larger-than-documented bound.

## Why it is acceptable for v1

Phase 06 ships a **single API container** behind Docker Compose (see `phase-06-ci-and-docker-compose_PLAN_23-11-26.md`). With one process there is exactly one bucket set and the documented 20/hour is the true bound. The same limitation already applies to every other limiter in the app (`RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, the named auth limits) — see `trust-proxy-and-limiter-store_NOTE_24-11-26.md` — so this note does not introduce a new class of problem, it just makes the invite cap's version of it explicit.

## Upgrade paths

1. **Shared store (preferred, smallest change).** `@fastify/rate-limit` accepts a `redis` option. Point every limiter (global, auth and invite) at one Redis instance, add `REDIS_URL` to the env schema, and the cap becomes cluster-wide and restart-proof. Requires a Redis service in Compose and a new dependency; both are Phase 06+ scope, not this change's.
2. **Database ledger (no new service).** Migration `0008` adds `auth_tokens.created_by` (the issuing actor). The budget then counts `auth_tokens` rows created in the last hour for that actor, which is exact, survives restarts and is replica-safe, at the cost of one indexed count per invite and a backfill decision for pre-existing rows. `0008` is still free — this change deliberately added no migration.

## Trigger to act

Revisit this note when any of the following becomes true:

- the API runs more than one container or process;
- the cap is lowered or the invite flow becomes a user-facing self-service path;
- an incident review shows invite mail volume above the documented bound.
