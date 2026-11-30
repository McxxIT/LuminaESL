---
name: note:trust-proxy-and-limiter-store
description: "Backlog: trustProxy is unconditionally true and the rate-limit store is per-process, so IP-keyed limits are spoofable and not shared across instances"
date: 24-11-26
feature: launch-readiness
---

# Trust proxy and limiter store

status: RESOLVED 28-11-26 — `TRUST_PROXY` is env-driven with a `false` default; the limiter store stays in-memory by design for the single-container v1
reason: Depends on the Phase 06 deploy topology (reverse proxy or not).
item: Phase 03 known gap, adversarial scenario "X-Forwarded-For spoofing"
priority: medium (settle with the Phase 06 deploy topology)

## Gap

- `buildApp` sets `trustProxy: true` unconditionally. When the API is reachable without a trusted
  proxy in front, a client can send its own `X-Forwarded-For` and get a fresh IP bucket per request,
  which defeats every IP-keyed limiter (global, per-IP ceiling, login/refresh/change-password).
- `@fastify/rate-limit` uses its default in-memory LRU (5000 entries) per process. Multi-instance
  deploys do not share counters.

## Options

- Env-driven `TRUST_PROXY` (default `false`; hop count or CIDR list in production), documented in the
  Phase 06 compose/CI setup.
- A shared limiter store (Redis or Postgres) only if more than one API instance is deployed.

## Resolution (28-11-26)

Plan: `phase-06-ci-and-docker-compose_PLAN_23-11-26.md`; report: `phase-06-ci-and-docker-compose_REPORT_23-11-26.md` (both in this folder).

- **`TRUST_PROXY`** (`backend/src/config/env.ts`, `backend/src/app.ts`): the unconditional `trustProxy: true` is gone. Absent, `false` or `0` means no proxy is trusted; `true` trusts every hop; anything else is passed through as an IP/CIDR list for Fastify's proxy-addr parser. Documented in `backend/.env.example`, the root `.env.example`, both compose files and the README. Tests: four `resolveTrustProxy` cases plus the hop-count rejection.
- **Hop counts are rejected on purpose.** Fastify 5 omits `number` from its `trustProxy` type and fails closed on hop-only trust, so accepting one would silently disable `X-Forwarded-For` — the exact spoofing hole this note is about. The env schema refuses an all-digit value other than `0` with an explanatory message. This is the phase's single EXECUTE deviation from the plan.
- **Topology decision:** the shipped Compose stack has no reverse proxy, so `false` is correct and both compose files set it explicitly. A proxied deployment opts in; if it forgets, rate limiting becomes stricter (one shared bucket), never bypassable.
- **Limiter store:** stays the `@fastify/rate-limit` in-memory LRU, one process, one API container. A shared store is v1.1+ and is tracked by `backlog/invite-budget-in-memory_NOTE_26-11-26.md`.

## Next step

None for this note. See `backlog/compose-boot-verification_NOTE_27-11-26.md` for the untested container surfaces.
