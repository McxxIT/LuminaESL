# Phase 01 — UI e2e deferral note

**Date:** 11-12-26
**Phase:** 01 — Preferences foundation
**Related plan:** `phase-01-preferences-foundation_PLAN_11-12-26.md` (Step F3)

## Deferral

The plan asked for a browser e2e that changes a setting, reloads, logs out and back in, and confirms
persistence (API mode), plus a demo-mode reload check. No dedicated `frontend/e2e/api/settings.spec.ts`
was added in Phase 01.

## Why

- The Phase 01 UI change is the Settings save plumbing; the visible Appearance card still offers only
  Light/System and does nothing until Phase 02. A browser test would assert an inert control.
- The API persistence contract was proven directly: `GET → PATCH → GET`, DB row inspection, activity row,
  self-only isolation, and bootstrap v4 all passed on a throwaway Postgres.
- Full backend/frontend unit suites, typecheck, lint, and build are green.

## Resolution plan

Phase 02 adds the real Light/Dark/System Appearance card and will add
`frontend/e2e/api/settings.spec.ts` + `frontend/e2e/demo/settings.spec.ts` covering:

1. choose Dark → `<html data-theme="dark">` → reload → still dark;
2. choose System + emulated dark OS → resolves dark;
3. demo mode theme survives reload with no network writes;
4. (API) logout/login keeps the saved theme.

This note is closed when those specs land.
