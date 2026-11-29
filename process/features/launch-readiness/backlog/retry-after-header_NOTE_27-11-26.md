---
name: note:retry-after-header
description: "Backlog: both rate limiters return 429 without a Retry-After header, so clients cannot back off correctly"
date: 27-11-26
feature: launch-readiness
---

# Retry-After on rate-limit responses

status: BLOCKED — deferred out of Phase 06 by decision D8; no scheduled work
reason: The limiter 429 is raised as an `AppError` from a handler or the global hook, so adding the header means either a custom error payload per limiter or an `onSend`/`setErrorHandler` hook that computes the remaining window.
item: carried from `auth-rate-limit-config_NOTE_24-11-26.md` (Phase 03 review finding L6) and the per-sender invite limit
priority: LOW. Nothing breaks without it; clients simply retry blind.

## Gap

- The global per-IP limiter (`RATE_LIMIT_MAX`, default 300/min), the auth limiter (`AUTH_RATE_LIMIT_MAX`, default 30/min on login/refresh/change-password) and the per-actor invite budget (`INVITE_SEND_MAX_PER_HOUR`, default 20/h) all answer `429 RATE_LIMITED` with no `Retry-After` header.
- `@fastify/rate-limit` normally sends `x-ratelimit-*` headers on allowed responses, but the app converts the refusal into its own `AppError` payload, which drops the retry hint.
- A client that honours `Retry-After` would back off cleanly instead of hammering; today the frontend just surfaces the message.

## Fix options

- **Per-limiter `errorResponseBuilder`** that returns the standard error body plus a `retryAfter` field, and an `onSend` hook that copies it into the `Retry-After` header. Smallest change; needs one shared helper so all three limiters agree.
- **`setErrorHandler` branch** on `statusCode === 429` that reads `request.rateLimit.ttl` and sets the header. Central, but `request.rateLimit` is only populated on the routes the plugin instrumented.
- **Client-side only** (read `x-ratelimit-reset` when present and show a countdown). Does not fix the API contract; the invite budget returns no such header at all.

## Gate when implemented

- A unit or integration test per limiter asserting `Retry-After` is a positive integer on 429.
- Keep the existing 429 body and message byte-identical, so no frontend change is required.
- Smoke: the invite low-cap probe already produces a 429; assert the header there rather than adding a new domain.

## Next step

Pick it up with any rate-limit work (for example the shared limiter store in `invite-budget-in-memory_NOTE_26-11-26.md`), since both touch the same three call sites.
