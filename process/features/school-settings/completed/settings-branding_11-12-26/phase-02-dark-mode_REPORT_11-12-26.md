# Phase 02 Report — Dark Mode

**Date:** 11-12-26
**Plan:** `phase-02-dark-mode_PLAN_11-12-26.md`
**Status:** ✅ COMPLETE
**Program:** settings-branding

---

## 1. What shipped

A real Light / Dark / System preference, painted before first paint, backed by the Phase 01
server preference in API mode and the browser store in demo mode.

**Theme model (`frontend/app/lib/theme.ts`, new)**

- `ThemePreference = "light" | "dark" | "system"`, `ResolvedTheme = "light" | "dark"`.
- `isThemePreference`, `resolveTheme(preference, systemPrefersDark)`, `parseThemeCookie`.
- `THEME_COOKIE = "lumina-theme"`, `THEME_COOKIE_MAX_AGE` (1 year).
- `applyThemePreference(preference, persist)` sets `<html data-theme>` and optionally writes the
  boot cookie. `applyResolvedTheme` is the paint-only half.
- `THEME_BOOT_SCRIPT`: a blocking one-liner string inlined in `<head>` that reads the cookie,
  resolves `prefers-color-scheme`, and sets `data-theme` before first paint.

**Boot and runtime**

- `frontend/app/layout.tsx`: `<html data-theme="light" suppressHydrationWarning>` plus the inline
  boot script. No `cookies()` call, so `/`, `/_not-found`, and `/privacy` stay statically
  prerendered.
- `frontend/app/lib/hooks/useTheme.ts` (new): applies the preference, refreshes the boot cookie
  when a stored preference is supplied, and adds/removes a live `matchMedia` listener for
  `system`.
- `LuminaApp.tsx` calls `useTheme()` for login/manager screens (cookie-only). Both workspace
  hooks call `useTheme(preferences.preferences.theme)` once preferences load, so the server value
  wins and the cookie is refreshed.

**CSS token layer (`frontend/app/globals.css`, ~1,466-line diff)**

- `:root` now defines ~60 semantic tokens (surfaces, text tiers, borders, accent/success/danger/
  warning/info families, violet/orange, hero, shadows, overlay) with `color-scheme: light`.
- `[data-theme="dark"]` overrides the same tokens with an accessible slate palette and
  `color-scheme: dark`; `body` and the `@theme inline` bridge consume the tokens.
- Property-aware conversion of the light-only rows: `background`/`color`/`border-*` literals map
  to the matching token instead of a blanket hex swap, so text versus surface intent is kept.
- Dark overrides for the nav-list fade, teacher-week `--tw-*` values, rings, stars, theme
  previews, text selection, and scrollbar. Theme preview swatches stay hardcoded so each option
  depicts its own theme.
- Residual light-surface literals fixed: toast, log-out nav, cancelled-lesson background,
  notification item border, segmented-control shadow, primary hover, launch button, and the
  notification-dot border.

**Appearance UI**

- `frontend/app/components/shared/ThemeOptions.tsx` (new): shared Light / Dark / System radio
  group with real preview swatches.
- `StudentSettings.tsx` / `TeacherSettings.tsx`: use `ThemeOptions`; selecting a theme previews
  instantly with no cookie write, saving persists through `usePreferences`, and Reset, unmount,
  or a failed save revert to the saved theme.

**Tests**

- `frontend/tests/theme.test.ts` (new, 8 tests): `resolveTheme` 2x2 + invalid, `isThemePreference`,
  `parseThemeCookie` (including near-miss cookie names and bad percent-encoding), boot-script
  content.
- `frontend/e2e/demo/settings.spec.ts` (new, 3 tests): dark applies instantly + persists across
  reload + first paint dark + no API calls; System follows an emulated dark OS and live changes;
  unsaved preview reverts on Reset.
- `frontend/e2e/api/settings.spec.ts` (new, 1 test): Dark saves via `PATCH /preferences`, survives
  reload, and returns after sign-out/sign-in; restores Light.

## 2. Verification evidence

| Gate | Command | Result |
|---|---|---|
| Backend typecheck | `npm run typecheck --workspace @lumina/backend` | exit 0 |
| Backend lint | `npm run lint --workspace @lumina/backend` | exit 0 |
| Backend tests | `npm run test --workspace @lumina/backend` | 244 tests / 28 files green |
| Frontend typecheck | `npm run typecheck --workspace @lumina/frontend` | exit 0 |
| Frontend lint | `npm run lint --workspace @lumina/frontend` | exit 0 (4 pre-existing `<img>` warnings) |
| Frontend tests | `npm run test --workspace @lumina/frontend` | 215 tests green (new `theme.test.ts` 8) |
| Frontend build | `npm run build --workspace @lumina/frontend` | exit 0; `/`, `/_not-found`, `/privacy` still static |

**E2E** — throwaway Postgres 17 on `127.0.0.1:5433` (temp data dir, `NODE_ENV=test`,
`DATABASE_URL` overridden per command; `backend/.env` and Supabase were never contacted).

- Demo suite: **35/35 green** (includes the 3 new appearance tests).
- API suite: **52/53 green**. Only `credit-concurrency` "two concurrent absences" fails with
  `400` creating a past-dated lesson — the pre-existing fixture failure, not a diff regression.
- New API settings spec: 1/1 green against the migrated/seeded throwaway cluster.

**No-flash evidence** — the demo spec asserts `data-theme="dark"` and a dark body background
immediately after a full `page.reload()`, before hydration, proving the blocking boot script
paints dark on first paint.

**Visual evidence** — 10 screenshots in
`process/features/school-settings/completed/settings-branding_11-12-26/evidence/`:

| File | Surface |
|---|---|
| `01-login-light.png` | Login, light |
| `02-login-dark.png` | Login, dark (cookie boot) |
| `03-student-dashboard-light.png` | Student overview, light |
| `04-student-settings-light.png` | Student Settings, light |
| `05-student-settings-dark.png` | Student Settings after saving Dark |
| `06-student-dashboard-dark.png` | Student overview, dark |
| `07-student-lessons-dark.png` | Student lessons, dark |
| `08-teacher-dashboard-dark.png` | Teacher overview, dark |
| `09-admin-activity-dark.png` | Admin activity log, dark |
| `10-help-modal-dark.png` | Help modal, dark |

Reviewed for readability: shell, panels, tables, forms, the admin activity table, and a modal all
render with sufficient contrast and no washed-out or invisible text.

## 3. Deviations from the plan

1. **Theme persists on Save, not instantly.** The plan's C2 said "apply instantly and persist";
   the implementation previews instantly in the Attribute only and writes the preference (and boot
   cookie) on Save. This keeps the Settings form one atomic save, matches the existing student/
   teacher Settings contract, and lets Reset/failed-save revert cleanly. Documented in the card
   copy.
2. **No `ThemePreview.tsx`.** Previews live inside `ThemeOptions.tsx` rather than a separate
   component; the separate file was optional in the plan.
3. **Manager/admin have no Appearance card.** `ManagerSettings`/`AdminSettings` render whatever
   cookie/theme is active but expose no picker. They still get a working theme; a self-serve picker
   for staff is out of Phase 02 scope (same table exists, so it is a small follow-up if wanted).
4. **A few intentionally light-only decorations remain** where a safe dark equivalent was unclear
   (e.g. the brand-mark accent chip, some gradient hero accents). Core text/surface/border pairs
   were converted; each remaining literal is decorative, not a readability surface.
5. **Unused token names** (`--muted`, `--accent`, `--on-accent`, `--shadow-strong`, `--violet-soft`,
   `--orange-soft`, the `--color-*`/font/radius bridge entries) are defined but not consumed yet;
   kept so later phases can use the same vocabulary without another token pass.

## 4. Regression notes

- Phase 01 preference persistence unchanged; `PATCH /preferences` still returns 200 and the boot
  cookie mirrors the saved value.
- Static prerender preserved: the build still reports `/`, `/_not-found`, `/privacy` as static,
  so the theme boot did not turn pages request-dynamic.
- Demo mode performs zero API calls for theme (asserted in the demo spec).
- `SCHOOL_SCHEMA_VERSION` was already 4 from Phase 01; the Phase 01 test debt (`local-school.ts`,
  `cache-keys.spec.ts`, backend import guard) was fixed here by introducing
  `backend/src/lib/school-schema.ts` and using `z.literal(SCHOOL_SCHEMA_VERSION)` so the import
  preview cannot drift from the bootstrap version again.
- No real email sent; e2e/smoke use log/array mailers.

## 5. Follow-ups carried into later phases

- **Phase 03:** compact schedule, local timezone, remove no-op controls (lesson length, buffer,
  auto-accept, product updates, student messages), and hide/lock the Language select.
- **Phase 04:** admin-editable school name + logo; brand in sidebar, auth screens, page title.
- **Phase 05:** real reminder/booking/weekly email delivery gated by preferences.
- Optional: add an Appearance card for manager/admin roles using the same `ThemeOptions`.

## 6. Next valid state

Phase 03 — Display preferences. Consume `compactSchedule` and `showLocalTimezone` in the
lesson/schedule views, remove the remaining inert controls, and hide the language select as a
separate deferred program.
