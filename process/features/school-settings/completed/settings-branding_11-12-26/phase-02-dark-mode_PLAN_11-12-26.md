---
name: plan:settings-branding-phase-02-dark-mode
description: "Settings Integrity and Branding — Phase 02: real Light/Dark/System theming with persisted preference"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: phase-02
---

# Phase 02 — Dark Mode

**Date**: 11-12-26
**Complexity**: LARGE
**Status**: ✅ COMPLETE
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/completed/settings-branding_11-12-26/phase-02-dark-mode_REPORT_11-12-26.md

---

## Overview

The current Appearance card offers Light and System, and neither changes rendering: `theme` is
stored and never read, there is no `data-theme` hook, and `globals.css` (1,999 lines, ~1,225 hex
literals) is light-only. This phase adds a real Light/Dark/System preference, applies it before
first paint through a cookie, and introduces a semantic color-token layer plus a dark override block
covering the app shell, panels, forms, tables, tabs, and modals.

## Entry Gate

- Phase 01 complete: preferences API/store is the source of truth for `theme`.
- Baseline visual evidence captured for light mode (screenshots of dashboard, settings, lessons,
  library, modal, login).

## Blast Radius

- `frontend/app/layout.tsx` — read theme cookie, set `<html data-theme>`, inline no-flash script
- `frontend/app/globals.css` — semantic tokens + dark overrides
- `frontend/app/lib/theme.ts` (new) — pure `resolveTheme(preference, systemPrefersDark)`
- `frontend/app/lib/hooks/useTheme.ts` (new) — applies attr, listens to `matchMedia`, writes cookie
- `frontend/app/components/student/StudentSettings.tsx`, `teacher/TeacherSettings.tsx` — real 3-way card
- `frontend/app/components/shared/ThemePreview.tsx` (new, optional)
- `frontend/tests/theme.test.ts` (new)
- `frontend/e2e/api/settings.spec.ts` / `frontend/e2e/demo/settings.spec.ts` — toggle + persistence
- `frontend/app/components/LuminaApp.tsx` — remove any hardcoded surface colors that block theming

## Implementation Checklist

### Step A — Theme model and no-flash boot

- [x] A1. Extend the preference type: `theme: "light" | "dark" | "system"`.
- [x] A2. Add `resolveTheme(preference, systemPrefersDark): "light" | "dark"` as a pure function.
- [x] A3. In `layout.tsx`, read a `lumina-theme` cookie (non-HttpOnly, SameSite=Lax, 1 year) and
  render `<html data-theme="<resolved>">` with `suppressHydrationWarning`.
- [x] A4. For `system`, add a tiny blocking inline script that resolves `matchMedia("(prefers-color-scheme: dark)")`
  before paint and sets `data-theme`; add a `matchMedia` listener for live OS changes.
- [x] A5. Fall back to `light` when the cookie is absent or invalid.
- [x] A6. Unit-test `resolveTheme` (all 2x2 combinations + invalid input).

### Step B — Token layer

- [x] B1. Define semantic variables in `:root`: surfaces (`--surface`, `--surface-muted`,
  `--surface-raised`), text (`--text`, `--text-muted`, `--text-faint`), `--border`, `--accent`,
  `--accent-soft`, `--danger`, `--success`, `--warning`, `--shadow`.
- [x] B2. Add a `[data-theme="dark"]` block overriding the same variables with an accessible palette
  (target WCAG AA for body text and AA for large text/UI borders).
- [x] B3. Convert shared surface selectors to variables in priority order: app shell, sidebar,
  topbar, page headers, panels/cards, forms and inputs, tables/lists, tabs, badges, modals,
  dropdowns/popovers, toasts. Leave page-specific decorative gradients light-only where a safe
  dark equivalent is unclear, and record them.
- [x] B4. Add dark-specific fixes for avatars, chart/score colors, material chips, and disabled states.
- [x] B5. Confirm no flash: hard reload on `dark` shows dark on first paint (record a screenshot at
  first paint, not after hydration).

### Step C — Appearance UI

- [x] C1. Replace the two-option card with Light / Dark / System, each with a real preview swatch.
- [x] C2. Apply the change instantly (set attr + cookie) and persist through `usePreferences`.
- [x] C3. On API failure, revert the attr and show an inline error.
- [x] C4. Remove the "System follows your device" claim only if it is not true; otherwise keep the copy.

### Step D — Evidence and regression

- [x] D1. Screenshot light and dark for: login, student dashboard, teacher dashboard, admin settings,
  lessons list, library, a modal, and a data table. Store paths in the phase report.
- [x] D2. E2E: choose Dark → assert `<html data-theme="dark">` → reload → still dark; choose System →
  emulate `prefers-color-scheme: dark` → resolves dark.
- [x] D3. Regression: compact/timezone untouched (Phase 03), manager bell and settings save still work.
- [x] D4. Accessibility probe: tab focus visible in both themes; text contrast spot-checked.

## Phase Completion Rules

- Every checklist step's gate is run immediately after that step and fixed inline.
- No component may keep a hardcoded light-only background where it would make dark mode unreadable;
  any accepted exception is listed in the report with a reason.
- Code gates green: typecheck, lint, tests, build.

## Acceptance Criteria

- Light, Dark, and System are selectable and each visibly changes the app.
- A preference persists across reload, logout/login, and a second device in API mode.
- First paint matches the saved theme (no white flash on dark).
- Core screens (shell, panels, forms, tables, modals, login) are readable and pass a contrast spot-check.
- Demo mode honors the theme locally.

## Exit Gate

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run e2e
# Expected: API + demo settings specs green (or documented environment blocker)
```

- Screenshots for both themes recorded in the phase report.
- No-flash evidence recorded.
- Phase report written.

## Blockers That Would Justify BLOCKED Status

- A design decision on the dark palette is required (record a proposed palette and pause for approval).
- Playwright cannot run in this environment (record; rely on manual screenshots + unit tests).
- A third-party embed (if any) cannot be themed and dominates a core screen.

## Phase Loop Progress

- [x] 1. RESEARCH — research-agent: CSS surface inventory, layout/cookie mechanics, existing tests
- [x] 2. INNOVATE — innovate-agent: tokenization scope vs override layer decided; Decision Summary written
- [x] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [x] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [x] 5. EXECUTE — checklist done; per-section gates green
- [x] 6. EVL — gates + regression + visual evidence green; EVL HANDOFF SUMMARY written
- [x] 7. UPDATE PROCESS — phase report, umbrella state, commit

**Validate-contract required before execute.**

## Touchpoints

- `frontend/app/layout.tsx`
- `frontend/app/globals.css`
- `frontend/app/lib/theme.ts`
- `frontend/app/lib/hooks/useTheme.ts`
- `frontend/app/components/student/StudentSettings.tsx`
- `frontend/app/components/teacher/TeacherSettings.tsx`
- `frontend/app/components/shared/ThemePreview.tsx`
- `frontend/app/components/LuminaApp.tsx`
- `frontend/tests/theme.test.ts`
- `frontend/e2e/api/settings.spec.ts`
- `frontend/e2e/demo/settings.spec.ts`

## Public Contracts

- No backend API change beyond the `theme` value set already covered by Phase 01.
- Existing `dark`-less browsers/users default to light; no forced change.
- Demo mode makes no network calls for theme.

## Verification Evidence

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run e2e
# Expected: settings specs green
```

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/phase-02-dark-mode_PLAN_11-12-26.md`
- Last completed step: UPDATE-PROCESS (report written, umbrella advanced)
- Validate-contract status: V1-V7 WRITTEN / PASS
- Next step: Phase 03 — Display preferences (research the lesson/schedule render paths, then PVL/EXECUTE).
- Report: `phase-02-dark-mode_REPORT_11-12-26.md`
- Code commit: `feat(settings): real light/dark/system theming`

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## Validate Contract

| ID | Check | Verdict | Evidence |
|---|---|---|---|
| V1 | Goal alignment: Light/Dark/System are real, persisted, and painted before first paint | PASS | `theme.ts` + `useTheme` + `THEME_BOOT_SCRIPT`; demo reload spec asserts dark `data-theme` and dark body before hydration; API spec proves server persistence survives reload and re-login |
| V2 | Blast radius accuracy | PASS | Diff matches listed touchpoints; `ThemePreview.tsx` folded into `ThemeOptions.tsx`; Phase 01 test-debt files (`school-schema.ts`, `local-school.ts`, `cache-keys.spec.ts`) were correctly in scope |
| V3 | Test tier assignment | PASS | Automated: `theme.test.ts` (8) + full frontend/backend vitest. Hybrid: throwaway Postgres e2e (demo 35/35, API 52/53 with one documented fixture failure). Agent-probe: 10 light/dark screenshots reviewed for readability |
| V4 | Exit-gate command accuracy | PASS | typecheck/lint/test/build all ran exit 0; frontend build keeps `/`, `/_not-found`, `/privacy` static |
| V5 | Evidence plan realism | PASS | Unit + e2e + no-flash assertion + screenshot matrix recorded in the report; screenshot paths listed |
| V6 | Risk gates | PASS | No `cookies()` in `RootLayout` (static prerender preserved); no forced theme for existing users (defaults light); demo theme makes zero API calls; `backend/.env`/Supabase untouched; no real email |
| V7 | Contract/type consistency | PASS | `theme` union already shared from Phase 01; boot cookie and `SchoolPreferences.theme` resolve through the same `resolveTheme`; `SCHOOL_SCHEMA_VERSION` remains 4 and the import guard now imports it |

Conditions: none outstanding. Documented deviations (theme persists on Save, no staff Appearance
card, a few decorative light-only literals) are accepted and recorded in the phase report.

