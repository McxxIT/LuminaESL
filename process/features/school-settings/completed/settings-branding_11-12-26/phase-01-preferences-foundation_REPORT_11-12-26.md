# Phase 01 Report — Preferences Foundation

**Date:** 11-12-26
**Plan:** `phase-01-preferences-foundation_PLAN_11-12-26.md`
**Status:** ✅ COMPLETE
**Code commit:** `d3663e6` — `feat(settings): persist user preferences on the server`

---

## 1. What shipped

A server-backed per-user preference store with a dual-mode client, wired into both Settings screens.

**Backend**

- `user_preferences` table (`user_id` PK/FK cascade, `preferences` jsonb, `updated_at`) via additive
  migration `0013_public_sasquatch.sql` (create table + FK only).
- `src/lib/preferences.ts`: `DEFAULT_PREFERENCES`, per-field fallback normalizer, strict patch schema,
  pure merge.
- `src/routes/preferences.ts`: self-only `GET` / `PATCH /api/v1/preferences`; upsert on write; activity
  action `user.preferences_updated` logs only the changed key names.
- `GET /school/bootstrap` now returns `preferences` + `preferencesUpdatedAt`;
  `SCHOOL_SCHEMA_VERSION` 3 → 4 both sides.

**Frontend**

- `SchoolPreferences` type and `SchoolData.preferences` / `preferencesUpdatedAt`.
- `lib/school/preferences.ts`: normalizer, student/teacher ↔ preference mappings, legacy workspace reader,
  demo/migration key helpers.
- `lib/school/services/preferences.ts`: API-mode PATCH service.
- `lib/hooks/usePreferences.ts`: API mode hydrates from bootstrap and saves with optimistic rollback;
  demo mode persists to `lumina-preferences:v1:<email>`; one-time legacy migration guarded by
  `lumina-preferences:migrated:v1:<email>`.
- `applySchoolPreferences` store helper; seed/empty/upgrade snapshots include preferences.
- `parseSchoolData` accepts versions 1..4 and defaults/sanitizes older payloads.
- Student/teacher workspace hooks derive their `settings` from the shared preferences; both Settings
  screens await the save and only show "Settings saved." on success.

## 2. Verification evidence

| Gate | Command | Result |
|---|---|---|
| Backend typecheck | `npm run typecheck --workspace @lumina/backend` | exit 0 |
| Backend lint | `npm run lint --workspace @lumina/backend` | exit 0 |
| Backend tests | `npm run test --workspace @lumina/backend` | 244 tests / 29 files green (new `preferences.test.ts` 6; contract 15) |
| Backend build | `npm run build --workspace @lumina/backend` | exit 0 |
| Frontend typecheck | `npm run typecheck --workspace @lumina/frontend` | exit 0 |
| Frontend lint | `npm run lint --workspace @lumina/frontend` | exit 0 (4 pre-existing `<img>` warnings) |
| Frontend tests | `npm run test --workspace @lumina/frontend` | 207 tests green (new `preferences.test.ts` 5; bootstrap-compat 5) |
| Frontend build | `npm run build --workspace @lumina/frontend` | exit 0 (static `/`, `/_not-found`, `/privacy`) |

**Hybrid DB evidence** — throwaway Postgres 17 on `127.0.0.1:5433` (temp data dir). `backend/.env`
points at the production Supabase pooler, so it was never used; `DATABASE_URL`/`NODE_ENV` were
overridden per command and the cluster was deleted afterwards.

- `npm run db:migrate` — all 14 migrations applied (including `0013`); `user_preferences` present.
- `npm run db:seed` — seed complete.
- `npm run smoke` — **17/18 domains, 1153 checks**. Only `lessons` failed with
  `400 That time has already passed` because `nextSlot(0)` schedules today at 08:00 and the run was at
  13:39; this is the pre-existing fixture bug recorded in `process/context/tests/all-tests.md`
  (11-12-26 entry), not a diff regression. `notifications` (21) and `auth` (78) passed.
- Live HTTP probe on a temporary backend (`:4300`, `MAIL_MAILER=log`):
  - login student → `GET /preferences` returns defaults with `updatedAt: null`
  - `PATCH {theme:"dark",compactSchedule:true}` → 200 with `updatedAt`
  - `GET` again → same values; DB row holds the full normalized object
  - activity row: `user.preferences_updated | compactSchedule, theme`
  - unauthenticated `GET` → 401; invalid enum → 400 `VALIDATION_ERROR`; unknown key → 400
  - teacher `GET` returns their own defaults (self-only isolation)
  - `GET /school/bootstrap` → `version=4`, `preferences.theme=dark`, `preferencesUpdatedAt` set

## 3. Deviations from the plan

1. **One jsonb column** instead of per-preference columns (documented decision) so Phases 03/05 need no
   preference migration.
2. **Superset field set** (`studentMessages`, `productUpdates` kept) even though some controls are still
   inert until Phases 03/05.
3. **`theme` already widened to `"light" | "dark" | "system"`** on both Settings types in Phase 01; the
   UI still offers Light/System until Phase 02.
4. **Local branch lives in the hook** rather than the service: `savePreferencesToApi` rejects in demo mode;
   `usePreferences` writes the browser key directly.
5. **No automated concurrent-PATCH test.** Upsert uses `onConflictDoUpdate`; the live probe exercised a
   real insert and update. A dedicated concurrency test is optional follow-up.
6. **Hook rollback is review-verified, not unit-tested** (no React hook test harness in this repo).
7. **UI e2e deferred.** The API persistence half is proven by the live probe; browser reload/relogin e2e
   lands with the Phase 02/03 Settings UI. See `phase-01-e2e-deferral_NOTE_11-12-26.md`.

## 4. Regression notes

- `notification_state` (manager bell mutes) untouched; full frontend suite green.
- Demo mode never touches the API cache or the legacy workspace key for preferences; it writes only
  `lumina-preferences:v1:<email>`.
- No real email sent: the probe ran with `MAIL_MAILER=log`; smoke injects an array mailer.
- `backend/.env`, Supabase, and the dev `lumina` database were not contacted or modified.

## 5. Follow-ups carried into later phases

- Phase 02 consumes the persisted `theme` and implements the real dark UI.
- Phase 03 consumes `compactSchedule` / `showLocalTimezone` and removes no-op controls.
- Phase 05 removes the remaining inert notification toggles and gates delivery on preferences.

## 6. Next valid state

Phase 02 — Dark mode. Research the CSS surface inventory and no-flash boot, then token layer + Appearance
UI + evidence.
