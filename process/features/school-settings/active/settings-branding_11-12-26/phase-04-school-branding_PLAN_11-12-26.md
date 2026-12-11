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
**Status**: ⏳ PLANNED
**Program:** settings-branding
**Umbrella plan:** process/features/school-settings/active/settings-branding_11-12-26/settings-branding-umbrella_PLAN_11-12-26.md
**Report destination:** process/features/school-settings/active/settings-branding_11-12-26/phase-04-school-branding_REPORT_11-12-26.md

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

- [ ] A1. Add `logoKey` (text, nullable) and `logoUpdatedAt` (timestamptz, nullable) to the settings table; generate migration 0014 (additive).
- [ ] A2. Decide the bucket: prefer a dedicated `branding` bucket if the storage abstraction supports it; otherwise reuse `avatars` with a `branding/` key prefix. Record the decision.
- [ ] A3. `POST /settings/logo` — admin-only multipart, PNG/JPEG/WebP only (reject SVG), 1 MB cap, store bytes, update `logoKey`/`logoUpdatedAt`, log `settings.logo_updated` (no bytes).
- [ ] A4. `DELETE /settings/logo` — admin-only, remove the stored object and null the columns, log activity.
- [ ] A5. `GET /branding/logo` — public, read-only, streams the stored bytes with ETag/`Cache-Control: public, max-age=300`; 404 when none. Login needs it before auth.
- [ ] A6. Responses that expose settings (bootstrap, `GET /settings`) include `logoUrl` and `schoolName`.
- [ ] A7. Tests: admin-only, MIME/size rejection, delete, public read, 404, cache headers.

### Step B — Brand component in the app

- [ ] B1. Create `Brand` that renders the logo when present, otherwise the existing letter mark; renders `schoolName` text.
- [ ] B2. Replace the six hardcoded brand sites (sidebar, restoring, connection lost, loading, login, set-password) with `Brand`.
- [ ] B3. Set `document.title` from the school name on hydration; keep the static fallback title for the first paint.
- [ ] B4. Keep the layout stable at 64px collapsed sidebar width (logo must fit or hide with the text).
- [ ] B5. Dark-mode check: logo/mark remains legible on the dark shell.

### Step C — Admin UI

- [ ] C1. In Admin Settings → Rules, show the current logo preview and a file picker; upload with progress and inline validation errors.
- [ ] C2. Add Remove logo with confirmation; fall back to the letter mark.
- [ ] C3. Saving the school name updates the whole UI without a reload (store refresh) and shows the new name in the activity log summary.
- [ ] C4. Validate the name (2-200 chars) and keep the save button dirty-state behavior.

### Step D — Emails

- [ ] D1. Change invite and reset email builders to take `schoolName` from the caller; callers read the current settings row with a constant fallback.
- [ ] D2. Keep subject/body wording unchanged except the name.
- [ ] D3. Tests assert a custom name appears in the rendered email and the fallback still works.
- [ ] D4. Record logo-in-email as a backlog note (requires an absolute public asset URL).

### Step E — Demo mode

- [ ] E1. Demo settings keep a local `schoolName` and an optional logo data URL (cap ~200 KB) persisted with the demo store.
- [ ] E2. Demo admin can change name/logo locally; no API calls.
- [ ] E3. Reset demo restores the seed name and removes the local logo.

### Step F — Verification

- [ ] F1. E2E (API): admin uploads a logo and changes the name; sidebar, login page, and title show it; remove restores the fallback.
- [ ] F2. E2E (demo): same flow locally.
- [ ] F3. Regression: invite flow still sends with the default name when settings are untouched; dark mode + compact still render.
- [ ] F4. Screenshot the branding in light and dark.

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

- [ ] 1. RESEARCH — research-agent: storage buckets, avatar upload pattern, email builders, brand sites
- [ ] 2. INNOVATE — innovate-agent: bucket choice + public serving decided; Decision Summary written
- [ ] 3. PLAN-SUPPLEMENT — plan-agent: gaps folded in (or "n/a — research clean")
- [ ] 4. PVL — vc-validate-agent: full V1-V7; validate-contract written
- [ ] 5. EXECUTE — checklist done; per-section gates green
- [ ] 6. EVL — gates + regression + screenshots green; EVL HANDOFF SUMMARY written
- [ ] 7. UPDATE PROCESS — phase report, umbrella state, commit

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

## Resume and Execution Handoff

- Selected plan file path: `process/features/school-settings/active/settings-branding_11-12-26/phase-04-school-branding_PLAN_11-12-26.md`
- Last completed step: not started
- Validate-contract status: pending
- Next step: spawn vc-research-agent for RESEARCH (Step 1)

## Execution Notes

- Context: read process/context/all-context.md and process/context/tests/all-tests.md before execution.
- Execution anchor: this phase plan is the primary execute anchor; supporting phase files live flat in the same program task folder.
- Next Step: after the validate-contract is written, ENTER EXECUTE MODE.

## Validate Contract

(placeholder — vc-validate-agent writes this section before EXECUTE)
