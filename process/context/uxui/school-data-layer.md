---
name: context:uxui-school-data-layer
description: "lib/school store, ServiceResult services, and the dual local/API branches that must be mirrored"
keywords: school store, useSyncExternalStore, ServiceResult, service, isApiDataMode, local branch, api branch, bootstrap, permissions, adapter, repositories
related: [context:all-uxui, context:auth-demo-vs-api-mode, context:database-booking-and-credit-integrity]
date: 17-11-26
---

# School Data Layer

BLUF: `frontend/app/lib/school/` is the data layer. Every service returns `ServiceResult<T>` and branches on `isApiDataMode()`: API branch -> `lib/school/api/*`; local branch -> `updateSchool(draft => ...)`. A change to one branch usually needs the same change in the other.

## Pieces

- `store.ts`: external store (`useSyncExternalStore`), `StorageAdapter` (default localStorage key `lumina-school:v1`), `SchoolData {version, seededAt, settings, collections{...}}`, `dataSource` `"local" | "api"`, `updateSchool`.
- `adapter.ts`, `repositories.ts` (`get`, `patch`, `recordActivity`), `selectors.ts`, `views.ts`, `seed.ts`, `migrate.ts`, `files.ts` (also the shared upload validator `validateUploadFile`/`ACCEPTED`/`MAX_UPLOAD_BYTES`, used by `services/uploads.ts` and `services/library.ts`), `notifications.ts`.
- `types.ts`: shared with the backend contract test (`backend/tests/contract.test.ts` imports it) — changing collection keys or settings keys fails that test unless the backend bootstrap matches; `SCHOOL_SCHEMA_VERSION` guards drift.
- `permissions.ts`: `assertCan` / `can` (see `auth/roles-and-scope.md`).
- `api/`: `bootstrap.ts`, `bookings.ts`, `credits.ts`, `approvals.ts`, `homework.ts`, `teaching.ts`, `curriculum.ts`, `library.ts`, `uploads.ts`, `notifications.ts`, `school.ts` over `lib/api/client.ts` (`ApiError`, `requestBlob` for authenticated binary downloads).
- `attachment-download.ts`: shared downloader (`downloadAttachmentFile`, `useAttachmentObjectUrl`). API mode fetches the blob with the access token; demo mode reads IndexedDB/localStorage. All plan-file, lesson-material, and cancellation-evidence call sites use it.

## Services (`services/*`)

approvals, bookings, credits, curriculum, homework, library, people, profile, quality, teaching, uploads, plus `common.ts` (`changeCredits`, `assertSlotOpen`, `createLesson`, `hoursUntil`, `LESSON_CREDIT_HOURS` = 1 credit per lesson) and `result.ts`. `SCHOOL_SCHEMA_VERSION` is 3 (bumped in B3; a stale browser store re-seeds). The bootstrap has 19 collection keys (see the bootstrap paragraph below). `services/library.ts` (create, edit, archive, attach, detach) has both branches: the API branch calls `api/library.ts`; the local branch uses `assertCan` (`library.manage`, `library.edit`, `lesson.attachLibraryItem`) and records activity. The demo seed starts with an empty library, no schema bump, and the one-time import excludes library data. API mode: `rateLesson` and cancellation-request attachments go through `api/teaching.ts`; plan-file uploads go through `api/uploads.ts`; the bell reads `api/notifications.ts` and merges the activity feed with `notificationsForUser`. `services/credits.ts` `purchaseCredits()` fails fast in API mode (credits are staff-managed), and `StudentBilling.tsx` hides the buy/modal/demo-card UI then; demo mode keeps local packages.

Local-branch rules are unit-tested with Vitest in `frontend/tests/` (memory adapter via `createMemoryAdapter(createSeedSchool(now))`; see `tests/all-tests.md`). UI copy says "credits" for lesson credits (1 credit = 1 lesson); `credit-copy.test.ts` fails if a guarded file reintroduces "hours" for credits.

The bootstrap has **19** collection keys: `libraryItems`/`lessonLibraryItems` (Phase 04; the link record id is the synthetic `{lessonId}:{libraryItemId}`) and `lessonDecisions` (request history, student-only; `{}` for staff). `lessonDecisions` is a server-built projection of resolved `lesson-cancellation` requests on the student's own visible lessons — a fresh object with `id, lessonId, status, decidedAt, reason, reviewNote` only; it never carries `comment`, `attachmentId`, `reviewedBy`, `requestedBy`, `teacherId` or points, and `reviewNote` is omitted before `STUDENT_VISIBLE_NOTE_SINCE` (constant in `types.ts`, parity-asserted by the backend contract test). Selectors: `resolvedRequestsForUser` (staff resolved history, same scoping as `pendingRequestsForUser`, no cutoff) and `cancellationDecisionsForStudent` (single union of the API collection and the local demo derivation; never reads `comment`).

`result.ts`: `ok()/fail()`, `ServiceError`, `run()` (sync) and `runAsync()` (async) convert `ServiceError`, `PermissionError`, `ApiError` into `{ok:false,error}` so screens show a toast instead of catching.

People edits (`services/people.ts`) return `PersonEditResult` (`{ invite?, warning? }` from `api/school.ts`): an admin editing an invited person gets the mailed `invite`, and a two-call edit whose profile PATCH fails after the account PATCH returns a `warning` naming what was saved instead of throwing, so the invite modal still opens. The manager email rule is enforced in BOTH branches — the local branch reads the draft, the API branch reads `getSchoolSnapshot()` (`assertManagerKeepsStoredEmail`) and refuses before any request, because `api/school.ts` never sends `email` for a non-admin session.

## Pattern (see `services/bookings.ts` `bookLesson`)

```
if (isApiDataMode()) return runAsync(async () => await apiCall(...));
return run(() => updateSchool(draft => { assertCan(...); ...mutate draft... }));
```

## Rules

- New service: implement both branches, call `assertCan` in the local branch, return `ServiceResult`.
- Demo data stays out of API mode: `upgrade()` seeds a missing collection only when
  `dataSource === "local"`, and `resetSchool()` logs a warning and returns the current snapshot in API
  mode. Do not re-seed an API cache; refresh from `/school/bootstrap` instead.
- Credit and refund math in the local branch must mirror the backend (`database/booking-and-credit-integrity.md`).
- API branch must never touch seed/local data (`auth/demo-vs-api-mode.md`).
- Legacy helpers still present: `lib/data.ts`, `student.ts`, `scheduling.ts`, `teacherPerformance.ts`. Migration status: `frontend/CUTOVER_PROGRESS.md`.
