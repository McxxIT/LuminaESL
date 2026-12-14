# Phase 04 Report — School Branding

**Date:** 11-12-26
**Plan:** `phase-04-school-branding_PLAN_11-12-26.md`
**Status:** ✅ COMPLETE
**Program:** settings-branding

---

## 1. What shipped

An admin can now rename the school and upload, preview, replace, and remove a logo. The saved
brand renders in the sidebar, the restoring/loading/connection-lost screens, the sign-in and
set-password screens, the page title, and invite/reset email subjects and bodies. Demo mode
stores the same name and logo locally and re-seeds on reset.

**Backend — schema and storage (additive only)**

- `settings` gains `logoKey` (text, nullable) and `logoUpdatedAt` (timestamptz, nullable);
  migration `0014_productive_madame_web.sql` plus the 0014 snapshot/journal.
- The storage decision from INNOVATE stands: the existing `avatars` bucket is reused with
  `branding/logo-<uuid>.<ext>` keys. No new bucket, credential, or env var.
- `backend/src/lib/branding.ts` (new): `DEFAULT_SCHOOL_NAME` and `brandingLogoUrl()`. Returns the
  Supabase public URL when the avatars bucket is public, otherwise
  `/api/v1/branding/logo?v=<logoUpdatedAt>`.
- `backend/src/lib/school-name.ts` (new): `readSchoolName(db)` reads `settings.id = 1` with the
  default-name fallback.

**Backend — routes**

- `POST /api/v1/settings/logo` — admin only, multipart, PNG/JPEG/WebP only (SVG rejected), 1 MB
  cap, stores bytes, updates `logoKey`/`logoUpdatedAt`, logs `settings.logo_updated` without bytes,
  and removes the replaced object only after the row points at the new one.
- `DELETE /api/v1/settings/logo` — admin only, nulls both columns, logs the removal, removes the
  object; idempotent when no logo is set.
- `GET /api/v1/branding` — public `{ schoolName, logoUrl, logoUpdatedAt }`, cacheable for 300 s.
- `GET /api/v1/branding/logo` — public bytes with `ETag`, `Cache-Control: public, max-age=300`,
  `304` on `If-None-Match`, and a clean `404` when no logo is stored.
- `presentSettings()` strips `logoKey` from every settings response; bootstrap and `GET /settings`
  expose `logoUrl` and `schoolName`. Bootstrap settings keys grew 7 → 9 and the contract test was
  updated with them.

**Backend — emails**

- `renderInviteEmail` / `renderPasswordResetEmail` accept `schoolName` (default constant keeps
  existing tests valid). All five callers in `routes/users.ts` and `routes/auth.ts` pass
  `readSchoolName(app.db)`.
- Only the name source changed; wording is otherwise untouched.

**Frontend**

- `components/shared/Brand.tsx` (new) renders the logo when present and the letter mark otherwise,
  with sidebar and auth variants. It replaces the six hardcoded brand lockups in `LuminaApp.tsx`
  (sidebar, restoring, connection lost, loading), `LoginScreen.tsx`, and `SetPasswordScreen.tsx`.
- `usePublicBranding()` (new) reads the demo store locally and fetches `/branding` on mount in
  API mode, falling back to `DEFAULT_SCHOOL_NAME`. Demo branding makes zero API calls.
- `LuminaApp` sets `document.title` to `<school name> | School workspace` after hydration; the
  static layout metadata remains the first-paint fallback.
- `AdminSettings` gains a `LogoField` (preview, choose, replace, remove with confirmation, inline
  errors) and validates the name at 2–200 characters through the typed `SchoolSettings` rules
  form. The saved name updates every surface immediately through the store refresh.
- Demo logo pipeline: `lib/school/logo-image.ts` validates type/size and downsizes through the
  existing avatar encoder; `services/branding.ts` stores a ~200 KB data URL via `updateSchool`
  and records activity. API mode calls `/settings/logo` and refreshes the bootstrap.

**Tests and evidence**

- `backend/tests/branding.test.ts` — 9 tests: URL helper (3), email name/escaping (3), route
  presence plus anonymous/non-admin guards and SVG/empty/oversized rejection (3).
- `frontend/tests/branding.test.ts` — 9 tests: type/size validation, local data URL, remove,
  admin-only, invalid-file no-op, reset re-seed, name trimming/length.
- `frontend/e2e/api/branding.spec.ts` — idempotent normalize/restore; rename, upload, public
  metadata, bytes, cache headers, `304`, delete, and public `404`.
- `frontend/e2e/demo/branding.spec.ts` — local rename/logo, reload persistence, removal, and an
  assertion that no `/api/v1/*` request is made.
- Screenshots in `process/features/school-settings/completed/settings-branding_11-12-26/evidence/`:
  `14-branding-admin-light.png`, `15-branding-admin-dark.png`,
  `16-branding-sidebar-dark.png`, `17-branding-login-dark.png`,
  `18-branding-login-light.png`.
- Backlog: `process/features/school-settings/backlog/school-logo-in-email_NOTE_11-12-26.md`.

## 2. Verification evidence

| Gate | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 (frontend + backend) |
| Lint | `npm run lint` | exit 0; 6 `<img>` warnings (2 in new `Brand`/`AdminSettings`, same pattern as avatars) |
| Frontend tests | `npm run test --workspace @lumina/frontend` | 232/232 tests, 31 files |
| Backend tests | `npm run test --workspace @lumina/backend` | 253/253 tests, 29 files |
| Build | `npm run build` | exit 0; `/`, `/_not-found`, `/privacy` static |
| Smoke | `npm run smoke` (throwaway Postgres 17 on `127.0.0.1:5433`) | 17/18 domains, 1153 checks; only the documented `lessons` past-date fixture failure |
| API e2e | `npm run e2e:api` (same DB) | 53 passed / 1 known failure (`credit-concurrency` past-date fixture) |
| Demo e2e | `npm run e2e:demo` | 37/37 passed |
| Branding API spec | `npx playwright test --config playwright.config.ts e2e/api/branding.spec.ts` | 1/1 passed with cache/304/404 assertions |
| Branding demo spec | `npx playwright test --config playwright.demo.config.ts e2e/demo/branding.spec.ts` | 1/1 passed |

`backend/.env` and Supabase were never contacted; the API/e2e runs used
`DATABASE_URL=postgresql://postgres@127.0.0.1:5433/lumina_e2e`, local storage, and `log` mail.

## 3. Security and cache notes

- Upload is admin-only before multipart parsing; anonymous writes get 401 and non-admin writes 403.
- SVG is rejected by design because it can carry script when served inline. MIME is validated
  server-side, the name is validated at 2–200 characters, and the 1 MB cap is enforced after the
  multipart 4 MB backstop.
- Storage keys are generated (`branding/logo-<uuid>.<ext>`), never client-supplied; `logoKey` is
  never serialized to clients.
- The public routes expose only the name, the derived logo URL, the update timestamp, and the
  image bytes. They are read-only and versioned by `logoUpdatedAt`, so a replaced logo cannot be
  masked by the 300-second browser cache.
- Activity entries record `settings.logo_updated` and name changes without bytes or keys.

## 4. Deviations from the plan

1. **`frontend/app/lib/data.ts` was not touched.** Demo branding uses the seed defaults in
   `seed.ts` (`DEFAULT_SCHOOL_NAME`, `logoUrl: null`) rather than adding seed literals to the
   legacy data module.
2. **No `.env.example` change.** Reusing the `avatars` bucket means there is no new environment
   variable or bucket to document.
3. **`lib/avatars.ts` was not extended.** A sibling `lib/branding.ts` keeps the avatar helper
   untouched; only `brandingLogoUrl` is new.
4. **Logo-in-email deferred.** The subjects and bodies carry the name, but not the image; email
   clients need an absolute public asset URL and an attachment/absolute-URL path in the mailer.
   Recorded as a backlog note with a re-entry point after Phase 05.
5. **Two new `<img>` lint warnings.** The logo is user-uploaded and must preserve its stored
   bytes, so it uses a plain `<img>` like the existing avatar components rather than `next/image`.
6. **Additional route tests.** The plan's A7 asked for admin-only, MIME/size, delete, public read,
   404, and cache coverage. Backend route guards/validation and the API e2e now cover each item;
   the happy-path upload/delete remains in the API e2e because it needs the database.

## 5. Regression notes

- Phase 02 theming still applies to the new logo plate in dark mode (screenshots reviewed); the
  logo gets a light backing plate so a dark mark stays legible.
- Phase 03 compact/timezone classes and the teacher week grid are untouched.
- Existing invite/reset tests still pass with the default name; the school-name tests add the
  saved-name and hostile-name cases.
- Demo mode makes no API calls for branding (asserted) and `resetSchool()` re-seeds both the name
  and a null logo (asserted).
- `SCHOOL_SCHEMA_VERSION` stays at 4: the new settings keys are optional and merged with defaults
  by `upgrade()`.
- No `db:reset`, no destructive migration, no production or shared database was touched.

## 6. Follow-ups

- **Phase 05 — Email notifications:** delivery ledger, CLI job, secret-guarded cron route, and
  removal of the remaining fake notification toggles. It should keep `readSchoolName` as the
  email name source and must not send real mail in tests.
- **Backlog:** logo-in-email (`school-logo-in-email_NOTE_11-12-26.md`) and the white-label copy
  sweep (`white-label-copy-sweep_NOTE_11-12-26.md`) covering remaining `Lumina` platform copy and
  printable export headers.

## 7. Next valid state

Phase 05 — Email notifications. Read
`phase-05-email-notifications_PLAN_11-12-26.md`, then run RESEARCH → INNOVATE → PLAN-SUPPLEMENT →
PVL before EXECUTE. Phase 04 code is committed as `a83e1c3`; this report and the plan/context
updates are in the separate docs commit.

## 8. UPDATE PROCESS audit gate

No agent, skill, or harness source changed in Phase 04; the audits re-confirm the baseline.

| Validator | Result |
|---|---|
| `validate-plan-inventory.mjs` | pass; 7 active / 22 completed plans; 2 `missingPhaseRules` warnings (pre-existing umbrella shape) |
| `validate-phase-plan-completeness.mjs` (Phase 04) | pass after adding the Test Infrastructure Improvement Notes section |
| `validate-phase-reports.mjs` / `validate-umbrella-state.mjs` | pass |
| `validate-backlog-notes.mjs` | pass after adding the required frontmatter (`status`, `item`, `reason`) to all school-settings backlog notes |
| `validate-context-discovery.mjs` | `.agents/skills does not resolve to .claude/skills` — expected on Windows (AGENTS.md documents the tracked copy) |
| `validate-protocol-discovery.mjs` | pass |
| `validate-protocol-wiring.mjs`, `validate-seeds.mjs`, `validate-skill-invocation-wiring.mjs`, `validate-agent-frontmatter.mjs`, `validate-kit-portability.mjs` | pass |
| `validate-agent-parity.mjs` | no failures; warnings about Claude/Codex agent body drift (pre-existing) |
| `validate-guide-sync.mjs` | flags missing skills in the product README's catalog (pre-existing; README is not the harness guide) |
| `validate-skills.mjs` | same expected `.agents/skills` copy deviation |
