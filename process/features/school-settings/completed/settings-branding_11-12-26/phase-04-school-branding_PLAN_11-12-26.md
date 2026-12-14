---
name: plan:settings-branding-phase-04-school-branding
description: "Settings Integrity and Branding — Phase 04: admin-editable school name and logo across app, auth screens, title, and emails"
date: 11-12-26
metadata:
  node_type: memory
  type: plan
  feature: school-settings
  phase: phase-04
---

# Phase 04 — School Branding

**Date**: 11-12-26
**Complexity**: MEDIUM
**Status**: ✅ COMPLETE
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/completed/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/completed/settings-branding_11-12-26/phase-04-school-branding_REPORT_11-12-26.md

---

## Overview

The `school_name` setting is stored but never displayed, and the brand is hardcoded in six places
(`LuminaApp.tsx` x4, `LoginScreen.tsx`, `SetPasswordScreen.tsx`) plus two email constants. There is
no logo field or upload. This phase makes the admin's school name and logo the real brand everywhere
the app and emails expose it, with a storage-backed upload that reuses the existing avatar pattern.

## Entry Gate

- Phase 01 complete: settings/preferences plumbing is stable.
- Research confirms the storage abstraction supports a new bucket and the email builders can receive
  the school name from the caller.

## Blast Radius

- `backend/src/db/schema.ts` — add `logoKey`, `logoUpdatedAt` to `settings`
- `backend/src/db/migrations/0014_*.sql` + meta (additive)
- `backend/src/routes/settings.ts` — include logo metadata; keep existing fields
- `backend/src/routes/branding.ts` (new) or `settings.ts` — logo upload/delete/public read
- `backend/src/lib/storage.ts` / env schema — `branding` bucket wiring if needed
- `backend/src/lib/avatars.ts` (new sibling helper `logoUrl`)
- `backend/src/lib/invites.ts`, `backend/src/lib/password-reset.ts` — accept `schoolName` (fallback constant)
- `backend/src/routes/users.ts`, `backend/src/routes/auth.ts` — pass the current name into senders
- `backend/tests/branding.test.ts`, `backend/tests/invite-email.test.ts`, `backend/tests/password-reset.test.ts`
- `frontend/app/components/shared/Brand.tsx` (new)
- `frontend/app/components/LuminaApp.tsx`, `LoginScreen.tsx`, `SetPasswordScreen.tsx`
- `frontend/app/components/admin/AdminSettings.tsx` — name + logo upload/preview/remove
- `frontend/app/lib/school/types.ts`, `frontend/app/lib/school/seed.ts`, `frontend/app/lib/data.ts`
- `frontend/app/lib/api/school.ts` or a new branding API module
- `frontend/app/layout.tsx` (title) and/or a client title effect
- `.env.example` — bucket/logo notes
- `frontend/tests/branding.test.ts`, `frontend/e2e/api/branding.spec.ts`

## Implementation Checklist

### Step A — Schema, storage, API

- [x] A1. Add `logoKey` (text, nullable) and `logoUpdatedAt` (timestamptz, nullable) to the settings table; generate migration 0014 (additive).
- [x] A2. Decide the bucket: prefer a dedicated `branding` bucket if the storage abstraction supports it; otherwise reuse `avatars` with a `branding/` key prefix. Record the decision.
- [x] A3. `POST /settings/logo` — admin-only multipart, PNG/JPEG/WebP only (reject SVG), 1 MB cap, store bytes, update `logoKey`/`logoUpdatedAt`, log `settings.logo_updated` (no bytes).
- [x] A4. `DELETE /settings/logo` — admin-only, remove the stored object and null the columns, log activity.
- [x] A5. `GET /branding/logo` — public, read-only, streams the stored bytes with ETag/`Cache-Control: public, max-age=300`; 404 when none. Login needs it before auth.
- [x] A6. Responses that expose settings (bootstrap, `GET /settings`) include `logoUrl` and `schoolName`.
- [x] A7. Tests: admin-only, MIME/size rejection, delete, public read, 404, cache headers.

### Step B — Brand component in the app

- [x] B1. Create `Brand` that renders the logo when present, otherwise the existing letter mark; renders `schoolName` text.
- [x] B2. Replace the six hardcoded brand sites (sidebar, restoring, connection lost, loading, login, set-password) with `Brand`.
- [x] B3. Set `document.title` from the school name on hydration; keep the static fallback title for the first paint.
- [x] B4. Keep the layout stable at 64px collapsed sidebar width (logo must fit or hide with the text).
- [x] B5. Dark-mode check: logo/mark remains legible on the dark shell.

### Step C — Admin UI

- [x] C1. In Admin Settings → Rules, show the current logo preview and a file picker; upload with progress and inline validation errors.
- [x] C2. Add Remove logo with confirmation; fall back to the letter mark.
- [x] C3. Saving the school name updates the whole UI without a reload (store refresh) and shows the new name in the activity log summary.
- [x] C4. Validate the name (2-200 chars) and keep the save button dirty-state behavior.

### Step D — Emails

- [x] D1. Change invite and reset email builders to take `schoolName` from the caller; callers read the current settings row with a constant fallback.
- [x] D2. Keep subject/body wording unchanged except the name.
- [x] D3. Tests assert a custom name appears in the rendered email and the fallback still works.
- [x] D4. Record logo-in-email as a backlog note (requires an absolute public asset URL).

### Step E — Demo mode

- [x] E1. Demo settings keep a local `schoolName` and an optional logo data URL (cap ~200 KB) persisted with the demo store.
- [x] E2. Demo admin can change name/logo locally; no API calls.
- [x] E3. Reset demo restores the seed name and removes the local logo.

### Step F — Verification

- [x] F1. E2E (API): admin uploads a logo and changes the name; sidebar, login page, and title show it; remove restores the fallback.
- [x] F2. E2E (demo): same flow locally.
- [x] F3. Regression: invite flow still sends with the default name when settings are untouched; dark mode + compact still render.
- [x] F4. Screenshot the branding in light and dark.

## Phase Completion Rules

- Additive migration only; no data loss for existing settings rows.
- Upload path follows the existing avatar security posture (MIME allowlist, size cap, storage containment).
- Each step's gates run inline.

## Acceptance Criteria

- Admin can set the school name and upload/preview/remove a logo.
- Brand appears in sidebar, auth screens, page title, and invite/reset emails.
- `GET /branding/logo` works unauthenticated and 404s cleanly when unset.
- Demo mode supports name + logo locally.
- No hardcoded `Lumina`/`ESL` brand string remains in the six identified sites (seed/fallback constants allowed).

## Exit Gate

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run smoke
# Expected: green (branding does not break auth/mail domains)

npm run e2e
# Expected: branding specs green
```

- Screenshots light/dark recorded.
- Phase report written.

## Blockers That Would Justify BLOCKED Status

- Storage abstraction cannot serve a public unauthenticated object without a new signed/public path
  design (record options and pause for a decision).
- Email senders cannot access settings without a plumbing change that widens scope materially.

## Phase Loop Progress

- [x] 1. RESEARCH — research-agent: storage buckets, avatar upload pattern, email builders, brand sites
- [x] 2. INNOVATE — innovate-agent: bucket choice + public serving decided; Decision Summary written
- [x] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [x] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [x] 5. EXECUTE — checklist done; per-section gates green
- [x] 6. EVL — gates + regression + screenshots green; EVL HANDOFF SUMMARY written
- [x] 7. UPDATE PROCESS — phase report, umbrella state, commit

**Validate-contract required before execute.**

## Touchpoints

- `backend/src/db/schema.ts`, `backend/src/db/migrations/0014_*`
- `backend/src/routes/settings.ts`
- `backend/src/routes/branding.ts` (new)
- `backend/src/lib/storage.ts`, `backend/src/lib/avatars.ts`
- `backend/src/lib/invites.ts`, `backend/src/lib/password-reset.ts`
- `backend/src/routes/users.ts`, `backend/src/routes/auth.ts`
- `backend/tests/branding.test.ts`, `backend/tests/invite-email.test.ts`, `backend/tests/password-reset.test.ts`
- `frontend/app/components/shared/Brand.tsx`
- `frontend/app/components/LuminaApp.tsx`, `LoginScreen.tsx`, `SetPasswordScreen.tsx`
- `frontend/app/components/admin/AdminSettings.tsx`
- `frontend/app/lib/school/types.ts`, `seed.ts`, `frontend/app/lib/data.ts`
- `frontend/app/layout.tsx`
- `.env.example`
- `frontend/tests/branding.test.ts`, `frontend/e2e/api/branding.spec.ts`

## Public Contracts

- `GET /api/v1/branding/logo` is public and read-only.
- `PATCH /api/v1/settings` keeps existing fields; logo uses dedicated routes.
- Invite/reset email wording unchanged apart from the name.
- Demo mode makes no branding network calls.

## Verification Evidence

```bash
npm run typecheck && npm run lint && npm run test && npm run build
# Expected: exit 0

npm run smoke && npm run e2e
# Expected: green
```

## Test Infrastructure Improvement Notes

- No runner, config, or shared fixture changes were needed. The new backend route tests reuse
  `buildApp` + `app.inject`; the API and demo specs reuse `signIn`, `nav`, and `pngBuffer`.
- A local `multipart()` helper in `backend/tests/branding.test.ts` builds the one file upload the
  route guards need. It stays local until a second backend test needs multipart bodies; promoting
  it earlier would add an unused shared helper.
- The API branding spec normalizes the shared settings row before its flow and restores the seeded
  name afterwards, so a previous failed run cannot leave the suite non-idempotent. That pattern is
  worth copying for future tests that mutate singleton settings.

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/completed/settings-branding_11-12-26/phase-04-school-branding_PLAN_11-12-26.md`
- Last completed step: UPDATE-PROCESS (report written, umbrella advanced)
- Validate-contract status: V1-V7 WRITTEN / PASS
- Next step: Phase 05 — Email notifications.
- Report: `phase-04-school-branding_REPORT_11-12-26.md`
- Code commit: `a83e1c3` — `feat(settings): brand the workspace with the school name and logo`

## EVL HANDOFF SUMMARY

- Scope shipped: additive settings columns `logo_key`/`logo_updated_at` (migration 0014); admin
  logo upload/replace/remove with MIME + 1 MB guards and activity logging; public
  `GET /branding` metadata and `GET /branding/logo` bytes (ETag, `public, max-age=300`, 404 when
  unset); public branding in the sidebar, the three bootstrap/auth screens, sign-in and
  set-password; live `document.title`; invite/reset emails carry the saved school name with the
  seed fallback; demo mode stores name + logo locally and re-seeds on reset; logo-in-email backlog.
- Gates: typecheck/lint/build exit 0; frontend 232 tests/31 files; backend 253 tests/29 files;
  demo e2e 37/37; API e2e 53 passed with the documented `credit-concurrency` past-date fixture
  failure; smoke 17/18 domains / 1153 checks with the same documented `lessons` fixture failure.
- Evidence: 5 branding screenshots (admin light/dark, sidebar dark, login dark/light); backend
  route tests for admin-only/MIME/size; frontend unit tests for validation, local storage, reset;
  API e2e assertions for public metadata, bytes, cache headers, 304, and the 404 after removal.
- Open risk: `Lumina` remains in platform copy (help/logout modals, API error text) and printable
  export headers; logo does not render in email HTML (both out of scope, backlog note added).
- Next valid state: Phase 05 — Email notifications.

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: Phase 05 — Email notifications (CLI job + secret-guarded cron route).

## INNOVATE — Decision Summary

**Date:** 11-12-26 · **Status:** decided

### D1 — Storage bucket: reuse `avatars` with a `branding/` key prefix

`ObjectStorage` only models `"uploads" | "avatars"`, and the Supabase bucket names come from
`SUPABASE_AVATAR_BUCKET` / `SUPABASE_UPLOADS_BUCKET`. Adding a third logical bucket would touch the
storage union, both drivers, env schema, Supabase bucket provisioning, and the local root mapping.
Reusing the existing avatars bucket with `branding/logo-<uuid>.<ext>` keys keeps the avatar security
posture (containment, MIME allowlist, size cap) and needs no new credentials. **Rejected:** a new
`branding` bucket (wider blast radius, no functional gain).

### D2 — Public reads: `GET /branding` metadata + `GET /branding/logo` bytes

The plan named the logo byte route. Sign-in and set-password need the **name** before a session
exists, and the shell needs both. Decision: a small public `GET /api/v1/branding` returns
`{ schoolName, logoUrl, logoUpdatedAt }`, and `GET /api/v1/branding/logo` streams the bytes with
`ETag` + `Cache-Control: public, max-age=300`. Both are read-only and cache-safe. **Rejected:**
putting the name only on authenticated `/settings` (login would keep the hardcoded brand).

### D3 — Logo URL shape

`brandingLogoUrl(storage, key, updatedAt)` returns the Supabase public URL when the avatars bucket is
public, else `/api/v1/branding/logo?v=<updatedAt>`. The version query defeats the 300-second browser
cache after an admin replaces the logo. The stored `logoKey` is never exposed in API responses.

### D4 — Write routes live on `settings`

`POST /api/v1/settings/logo` and `DELETE /api/v1/settings/logo` (admin only) stay in
`backend/src/routes/settings.ts`; only the public read routes get a new `branding.ts`. This matches
the plan's A3/A4 and keeps the singleton-settings transaction/logging in one file.

### D5 — Email name source

A new `readSchoolName(db)` helper reads `settings.id = 1` with the `DEFAULT_SCHOOL_NAME` fallback.
`deliverInvite` / `deliverPasswordReset` take an optional `schoolName` (default constant) so existing
unit tests keep working, and every route caller passes the freshly read name. Subjects become
`Set your <name> password` / `Reset your <name> password`; body wording is unchanged.

### D6 — Demo branding is local only

`SchoolSettings` gains `logoUrl` (data URL in demo, API path in API mode) and `logoUpdatedAt`.
Demo uploads are validated in the browser (PNG/JPEG/WebP, ≤ 1 MB input, ~200 KB stored data URL,
320 px longest edge via the avatar encoder) and written through the normal `updateSchool` service.
API mode calls the logo routes and refreshes the bootstrap. Demo never calls `/branding`.

### D7 — Brand surfaces

A presentational `shared/Brand.tsx` replaces the six hardcoded sites. The sidebar/auth variants share
one markup contract; the collapsed ≤900px sidebar hides the name span but keeps the 29 px mark/logo.
`document.title` is set from the live school name after hydration; the static layout metadata stays as
the first-paint fallback.

## PLAN-SUPPLEMENT

- `SchoolSettings` gained **two** keys (`logoUrl`, `logoUpdatedAt`), so `BOOTSTRAP_SETTINGS_KEYS`
  grows 7 → 9 and `contract.test.ts` length assertion updates with it. The frontend
  `parseSchoolData` guard treats the logo keys as optional so an older cached payload still loads.
- New backend helper `lib/branding.ts` (`brandingLogoUrl`, `DEFAULT_SCHOOL_NAME`) and
  `lib/school-name.ts` (`readSchoolName`).
- New frontend `shared/Brand.tsx` + `lib/hooks/usePublicBranding.ts` (demo reads the store, API
  fetches `/branding` once, falls back to `DEFAULT_SCHOOL_NAME`).
- New demo services `updateSchoolLogo` / `removeSchoolLogo` in `services/quality.ts`; new API
  functions in `lib/school/api/school.ts`.
- New backend `tests/branding.test.ts`; new `frontend/e2e/api/branding.spec.ts` and
  `frontend/e2e/demo/branding.spec.ts`.
- Logo-in-email is explicitly out of scope (backlog note): email clients need an absolute public
  asset URL, which the relative API route cannot guarantee.
- No `SCHOOL_SCHEMA_VERSION` bump: `settings` is merged with defaults in `upgrade()`, so adding
  optional keys is backward compatible.

## Validate Contract

| ID | Check | Verdict | Evidence |
|---|---|---|---|
| V1 | Goal alignment: an admin can change the school name and upload/preview/remove a logo, and the saved brand appears in the sidebar, auth screens, page title, and invite/reset emails | PASS | Name + logo rules in `AdminSettings`; `Brand` replaces 6 hardcoded sites; `readSchoolName` feeds both email senders; title effect on hydration |
| V2 | Blast radius accuracy | PASS | Additive migration 0014 (`logo_key`, `logo_updated_at`); `settings.ts` logo routes; new `branding.ts`; `lib/branding.ts` + `lib/school-name.ts`; `invites.ts`/`password-reset.ts`/`auth.ts`/`users.ts`; frontend types/seed/store/services/api/Brand/hooks; `LuminaApp`, `LoginScreen`, `SetPasswordScreen`, `AdminSettings`; tests + e2e |
| V3 | Test tier assignment | PASS | Automated: backend `branding.test.ts` (logo URL, email name, public/admin route presence, 401/403 guards, SVG/empty/oversized rejection); frontend `branding.test.ts` (MIME/size validation, local data URL, remove, admin-only, reset re-seed, name trimming); API e2e (rename, upload, public metadata, bytes, cache headers, 304, delete, public 404); demo e2e (local rename/logo, persistence, zero API calls). Hybrid: light/dark screenshots. Known gap: logo-in-email (backlog, needs absolute URL) |
| V4 | Feasibility / storage | PASS | Reuses `ObjectStorage.put/open/remove/publicUrl` and the avatars bucket; local driver serves via the API route, Supabase public bucket serves a direct URL; no new env or bucket provisioning |
| V5 | Security review | PASS | Upload is admin-only, PNG/JPEG/WebP only (SVG rejected), 1 MB cap, storage-key containment via `resolveUploadPath`, bytes never logged, `logoKey` never serialized to clients; public routes are read-only and cache-scoped |
| V6 | Regression / demo parity | PASS | Demo branding is local (`updateSchool`, zero `/branding` calls); reset re-seeds and drops the logo; existing auth/invite/reset flows keep the default name when settings are untouched; dark theme and compact CSS untouched |
| V7 | Migration / data safety | PASS | Migration 0014 only adds two nullable columns; existing rows keep `schoolName`; fallback constants cover a missing settings row; no `db:reset` and no destructive change |
