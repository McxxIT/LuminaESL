# Phase 05 Report — Email Notifications

**Date:** 14-12-26
**Plan:** `phase-05-email-notifications_PLAN_11-12-26.md`
**Status:** ✅ COMPLETE
**Program:** settings-branding (final phase)

---

## 1. What shipped

Lesson reminders (24 hours and 1 hour before), teacher new-booking alerts, and the Monday weekly
summary now send as real email through the existing mailer. A delivery ledger makes the job
idempotent, a secret-guarded route lets an external scheduler trigger it, and a CLI gives operators
a dry run and a manual send. The two never-rendered preference toggles were removed, so every
remaining Settings control now has a real effect.

**Ledger and migration (additive only)**

- `emailDeliveries` in `backend/src/db/schema.ts`: `id`, `user_id` (cascade FK), `kind`,
  `target_key`, `sent_at`; unique `(user_id, kind, target_key)` plus a `sent_at` index.
- Migration `0015_red_mentallo.sql` (+ snapshot/journal) creates only that table and index.
  Applied to the throwaway Postgres 17 database; no reset and no shared database was touched.
- No `SCHOOL_SCHEMA_VERSION` bump: the ledger is server-only and the removed preference keys are
  stripped by both normalizers.

**Planner and time zone**

- `backend/src/lib/notification-planner.ts` (new): pure planner over a snapshot
  (`now`, users, lessons, absences, ratings, credits, deliveries). It resolves gating
  (`emailNotifications` master, per-kind flag, active status, usable email), dedup, and windows.
  - 24-hour reminder: `[now + 23h, now + 25h]`.
  - 1-hour reminder: `[now + 30m, now + 90m]`, only after a recorded 24-hour delivery for the
    same user and lesson.
  - New booking: teacher only, lesson `createdAt >= now − 24h`, not cancelled, one alert per
    lesson.
  - Weekly summary: Monday only in the job zone, target `weekly:<Monday YYYY-MM-DD>`, at least a
    6-day gap since the last summary. Students get completed/upcoming/credits; teachers get
    completed/absences/average rating. No notes, comments, or guardian data.
- `backend/src/lib/zoned-time.ts` (new): IANA validation, DST-safe wall-clock → instant
  conversion (two-pass offset resolution), local date/weekday/range helpers. Lesson rows store a
  naive wall clock, so the job never relies on the server's timezone.
- `JOBS_TIMEZONE` (default `Asia/Singapore`) is validated at boot.

**Store, runner, CLI, route**

- `backend/src/jobs/notification-store.ts` (new): one-snapshot Drizzle adapter; credits summed per
  student; deliveries limited to the last 7 days; `record()` inserts with `onConflictDoNothing()`
  so concurrent runs cannot duplicate a send.
- `backend/src/jobs/notify.ts` (new): loads, plans, sends, then records. A failed send writes no
  row and is retried on the next run. Supports `dryRun`, `kinds`, and `limit`; returns
  `planned/selected/sent/failed/skipped` plus a preview of user ids, kinds, and target keys.
- `backend/scripts/notify.ts` (new): CLI with `--dry-run`, `--limit`, `--kind`; prints counts and
  target keys only, never an address, body, or link.
- `backend/src/routes/jobs.ts` (new, mounted at `/jobs`): `GET /api/v1/jobs/notify` is a `404`
  when neither `JOBS_SECRET` nor `CRON_SECRET` is set, a `401` for a missing/wrong secret, and
  accepts `Authorization: Bearer <secret>` (Vercel Cron) or `x-jobs-secret`. Comparison is
  constant-time.
- Env: `JOBS_SECRET`, `CRON_SECRET`, `JOBS_TIMEZONE` in `backend/src/config/env.ts`; test `Env`
  literals updated. Root/backend scripts `jobs:notify` (send) and `jobs:notify:dry` (preview).
- `backend/vercel.json` declares the hourly cron `0 * * * *`; the Hobby daily-only limit and the
  Pro/external-scheduler alternative are documented in `README.md`.
  - *Update (Dec 15, 2026):* Vercel rejects the sub-daily schedule on Hobby, so the file now declares
    `0 0 * * *`. `.github/workflows/notify-hourly.yml` restores the hourly tick externally
    (`5 * * * *`, guarded by `vars.LUMINA_API_URL` + `secrets.JOBS_SECRET`), which is safe alongside
    the daily cron because `email_deliveries` keeps every send idempotent.

**Templates**

- `backend/src/lib/notification-emails.ts` (new): reminder, new-booking, and weekly-summary
  text + HTML. Reuses `sanitizeDisplayName`/`escapeHtml`, the admin's saved school name via
  `readSchoolName(db)`, and includes a join link only for an absolute `http(s)` `meetingUrl`.
  No logo (backlog item).

**Preferences cleanup**

- Removed `productUpdates` and `studentMessages` from the backend zod schema/defaults, the
  frontend `DEFAULT_SCHOOL_PREFERENCES`, the student/teacher settings types, demo defaults, and the
  mappers. Both Settings screens now describe the real cadence: 24 h + 1 h reminders, teacher
  booking alerts, and a Monday recap with the actual content.

**Docs**

- `README.md` (job scripts, API row, Notification emails section), root and backend `.env.example`
  (secrets + timezone), and `process/context/all-context.md` (Phase 05 behavior, env keys, dev
  commands).

## 2. Verification evidence

| Gate | Command | Result |
|---|---|---|
| Backend typecheck | `npm run typecheck --workspace @lumina/backend` | exit 0 |
| Backend lint | `npm run lint --workspace @lumina/backend` | exit 0, no warnings |
| Backend tests | `npm run test --workspace @lumina/backend` | 284/284 tests, 34 files (+31 new) |
| Frontend typecheck | `npm run typecheck --workspace @lumina/frontend` | exit 0 (`next typegen` + `tsc`) |
| Frontend lint | `npm run lint --workspace @lumina/frontend` | exit 0; 6 pre-existing `<img>` warnings |
| Frontend tests | `npm run test --workspace @lumina/frontend` | 232/232 tests, 31 files |
| Build | `npm run build --workspace @lumina/frontend` | exit 0; `/`, `/_not-found`, `/privacy` static |
| Smoke | `npm run smoke` (throwaway Postgres 17 on `127.0.0.1:5433`, log mailer) | 17/18 domains, 1153 checks; only the documented `lessons` past-date fixture failure |
| API e2e | `npm run e2e:api` (same DB, log mailer) | 53 passed / 1 known failure (`credit-concurrency` past-date fixture) |
| Demo e2e | `npm run e2e:demo` | 37/37 passed |
| CLI dry run | `npm run jobs:notify:dry` | `planned 2 / selected 2 / sent 0 / failed 0`; `email_deliveries` count stayed 0 |
| Migration probe | `npx drizzle-kit migrate` against the throwaway DB | `0015` applied successfully |

The API/e2e runs used `DATABASE_URL=postgresql://postgres@127.0.0.1:5433/lumina_e2e`, local
storage, `NODE_ENV=development`, and `MAIL_MAILER=log`; `backend/.env` and Supabase were never
contacted.

One flake was observed once: `backend/tests/invite-budget.test.ts` timed out at 5 s while the full
suite ran concurrently with a separate typecheck/lint process. It passed alone (3/3) and in a clean
sequential full run (284/284). The test's own rate-limit window, not Phase 05 code, is timing
sensitive; no product change was made.

## 3. Security and scheduling notes

- The jobs route is unconfigured-by-default: without a secret it returns `404`, so a public
  deployment cannot be probed for the endpoint or triggered anonymously. Wrong or missing secrets
  return `401`.
- Secret comparison uses `timingSafeEqual` after a length check. Only the two named secret env vars
  are accepted; neither is exposed through `NEXT_PUBLIC_*` or logged.
- The `GET` has side effects by design because Vercel Cron only issues `GET`. It is rate-limited
  and secret-guarded, and the response contains counts plus user ids/kinds/target keys, never email
  addresses or message bodies.
- The ledger is the idempotency boundary: a row is written only after a successful send. A
  duplicate run cannot re-send (unique key + `onConflictDoNothing`), and a failed send is retried
  because nothing was recorded.
- Templates escape every interpolated value, sanitize display names and lesson titles, and drop
  non-`http(s)` join links. Weekly summaries omit lesson notes, rating comments, and guardian
  details.
- Tests, smoke, and e2e use only `log`/`array` mailers; `NODE_ENV=test` refuses the SMTP mailer, so
  CI cannot send real email. Real SMTP is intentionally unexercised.
- The scheduled cadence needs an hourly caller: Vercel Hobby allows daily crons only, so
  `backend/vercel.json` declares `0 0 * * *` and `.github/workflows/notify-hourly.yml` adds the
  hourly tick (guarded, idempotent). Vercel Pro or any other external scheduler works the same way.

## 4. Deviations from the plan

1. **Added `jobs:notify:dry`.** npm 11.3 parses a flag after a single `--` as its own option, so the
   planned `npm run jobs:notify -- --dry-run` forwarded nothing and performed a real (log-mailer)
   send during verification. The named dry-run script removes the ambiguity and was verified to
   write zero rows; `--limit`/`--kind` remain available through the direct script. Plan E5 and the
   README were updated. The accidental two log sends were deleted from the throwaway DB, and no
   real mail was sent.
2. **1-hour reminder is gated on the 24-hour delivery** (decision D4). A lesson first seen inside
   the 1-hour window gets no reminder rather than a duplicate-feeling late one.
3. **Weekly summary is Monday-only with a 6-day gap guard**, rather than "any run after a week",
   so a manual re-run cannot produce a second summary the same week.
4. **No logo in email.** Template work kept to text/HTML and the saved school name; logo-in-email
   stays a backlog note with an absolute-URL/attachment requirement.
5. **Route tests stop at the 404/401 boundary** and use `buildApp` + `inject`, so backend unit tests
   never open a database. The send path is covered by the in-memory runner tests and the CLI probe.
6. **Delivery rows are loaded for the last 7 days only.** That covers the 6-day weekly gap and the
   lesson-targeted dedup; no automatic pruning of older rows was added (follow-up note below).

## 5. Regression notes

- Invite and password-reset email tests stay green; the phase only reads the Phase 04 school name
  and adds new templates.
- Removed preference keys normalize away on both sides; `backend/tests/contract.test.ts` still
  matches the backend and frontend default key sets.
- Demo mode never invokes the job and keeps zero API calls for settings; demo e2e is 37/37.
- Phase 02 theming and Phase 03 compact/timezone rendering are untouched.
- Additive migration only; no `db:reset`, no destructive SQL, no production or shared database.

## 6. Follow-ups

- **Backlog:** logo-in-email (existing `school-logo-in-email_NOTE_11-12-26.md`) needs an absolute
  public asset URL or CID attachment path.
- **Scheduling:** use Vercel Pro for the hourly cron or an external scheduler (GitHub Actions,
  cron-job.org) on Hobby; the route is the same.
- **Optional hygiene:** prune `email_deliveries` older than ~30 days on a schedule; the planner
  only reads the last 7 days today.
- **SMTP:** production delivery remains unverified by CI by design; a staging smoke send is the
  manual check before launch.

## 7. Next valid state

The program is complete. Phase 05 code is committed as `d55915e`; this report, the plan/umbrella
updates, and the context notes are in the separate docs commit, which also archives the task folder
`settings-branding_11-12-26/` from `active/` to `completed/`. No further phase remains.

## 8. UPDATE PROCESS audit gate

Phase 05 changed no agent, skill, or harness source; context docs and plans were updated, so the
context and plan audits were re-run.

| Validator | Result |
|---|---|
| `validate-plan-inventory.mjs` | pass; post-archive 1 active / 28 completed plans; 1 `missingPhaseRules` warning (pre-existing, `google-meet-central-account`) |
| `validate-phase-plan-completeness.mjs` (Phase 05) | pass |
| `validate-phase-reports.mjs` / `validate-umbrella-state.mjs` | pass |
| `validate-backlog-notes.mjs` | pass |
| `validate-context-discovery.mjs` | `.agents/skills does not resolve to .claude/skills` — expected on Windows (AGENTS.md documents the tracked copy) |
| `validate-protocol-discovery.mjs` | pass |
| `validate-confusable-skills.mjs`, `validate-skill-cross-refs.mjs`, `validate-skill-keywords.mjs`, `validate-skill-routing.mjs` | pass |
| `validate-skill-dependencies.mjs` | pass; 4 pre-existing dependency-cycle warnings |
| `validate-protocol-wiring.mjs`, `validate-seeds.mjs`, `validate-skill-invocation-wiring.mjs`, `validate-agent-frontmatter.mjs`, `validate-kit-portability.mjs` | pass |
| `validate-agent-parity.mjs` | no failures; pre-existing Claude/Codex body-drift warnings |
| `validate-guide-sync.mjs` | flags missing skills in the product README's catalog (pre-existing; README is not the harness guide) |
| `validate-skills.mjs` | same expected `.agents/skills` copy deviation |

Follow-up after the docs commit: none for this program; the folder now lives under `completed/` and
the remaining active plan belongs to a different feature.

