---
name: plan:request-history
description: "COMPLEX plan: decided (approved/rejected) requests stay visible with a badge, reviewer, date and note for admin, manager, teacher and student (student via a narrow lessonDecisions projection)"
date: 01-12-26
feature: people-billing
status: ARCHIVED 06-12-26 (EXECUTE and DB-verified 05-12-26; risk pack approved 06-12-26; closed out by UPDATE PROCESS)
closeout: request-history_REPORT_01-12-26.md (same task folder)
---

# Request History - PLAN (01-12-26)

Date: 01-12-26
Status: ARCHIVED 06-12-26 (EXECUTE and DB-verified 05-12-26; risk pack approved by the user 06-12-26; SPEC 19/19 met; closeout: request-history_REPORT_01-12-26.md).
Context router: `process/context/all-context.md`
Complexity: COMPLEX (permission / trust-boundary class; new bootstrap collection; 6 gated steps; 7 test layers).
SPEC: `process/features/people-billing/active/request-history_01-12-26/request-history_SPEC_01-12-26.md` (locked, 19 ACs).
Execute-anchor plan file: this file.

## Phase Completion Rules

A step is `CODE DONE` when its edits exist and its gate command is green; it is `VERIFIED` only with gate evidence recorded in the EXECUTE report. DB-backed gates without the Step 0.2 user confirmation keep the step CONDITIONAL. The plan is complete only after G6, G-GUARD and the risk evidence pack.

## Overview

Decided requests vanish from Approvals today because the screen lists pending only. This plan keeps them: staff get a "Recently resolved" third panel and bell entries; teachers see the reviewer name; students get a strictly narrowed, server-built `lessonDecisions` bootstrap collection (resolved lesson-cancellations on their own lessons, dropdown reason only, no reviewer identity). No schema or migration change; no change to review/withdraw/credit logic.

## Goals / Non-Goals

Goals: AC1-AC19 of the SPEC. Demo and API parity. Student privacy proven at the API response level.
Non-goals: paging/filter/time window (backlog `resolved-requests-paging_NOTE_01-12-26.md`), withdrawn history, changing who may decide, reopening decisions, email/push, a `SCHOOL_SCHEMA_VERSION` bump.

## Decisions Locked (INNOVATE, user-approved 01-12-26)

- D1 Student data via new pure projection, new key `lessonDecisions` (key count 18 -> 19). Non-student roles get `{}`.
- D2 "Your school" is a UI constant in the student component; the type has no reviewer field.
- D3 Staff: `resolvedRequestsForUser` selector + `RequestHistoryPanel` as a THIRD section.
- D4 Bell: `decided-<requestId>` for admin/manager, 7-day window, own decisions worded "by you"; student `decision-<requestId>` replaces `cancelled-<lessonId>`.
- D5 Teacher reviewer name is render-only.
- D6 Student surface: lesson-detail callout + "Cancellation declined" card chip + bell to Lessons.
- D7 Payload: staff delta zero, student delta bounded. D8 Tests as listed in Step 6. D9 Sequencing after the teacher-weekly-schedule commit.
- D10 (G2, USER DECISION 01-12-26) Students never receive `reviewNote` for decisions reviewed before this feature's release. Shared cutoff `STUDENT_VISIBLE_NOTE_SINCE` (ISO timestamp, exported from `frontend/app/lib/school/types.ts` next to `SCHOOL_SCHEMA_VERSION`, duplicated as a constant in `backend/src/lib/lesson-decisions.ts`; the backend contract test already imports `types.ts`, so a parity assertion (equal values) guards the duplication; duplication is chosen because backend `src` has no frontend imports). No production deployment exists, so EXECUTE sets it to the timestamp when Step 1 is implemented and documents the value in the EXECUTE report. Rule: omit `reviewNote` when `reviewedAt` is null or `< cutoff`; outcome, date and dropdown reason are still shown for old decisions. Both the backend projection and the frontend demo derivation apply it.
- User answers: `reason` = dropdown category only, never the teacher `comment`; AC14 notice wording fixed (below); manager cancellation-review note label "Note (shown to the teacher and the student)", slot-closure keeps "Note to teacher"; pre-release teacher reasons ARE shown.

## Exact Contracts

### `LessonDecision` (frontend `types.ts`, mirrored by backend output)

```
export type LessonDecision = {
  id: string;            // the request id
  lessonId: string;      // a lesson the student can see
  status: "approved" | "rejected";
  decidedAt: Timestamp;  // reviewedAt ?? requestedAt
  reason: string;        // dropdown category only
  reviewNote?: string;   // school note, omitted when empty
};
```
`SchoolCollections` gains `lessonDecisions: Record<string, LessonDecision>`.

### Backend allow-list `backend/src/lib/lesson-decisions.ts`

`studentLessonDecisions(requestRows, visibleLessonIds)` where `visibleLessonIds` = ids derived from `row.studentId === actor.sub` (already computed as `visibleLessonIds` in `school.ts`). Rules, all required:
1. keep only `type === "lesson-cancellation"`;
2. keep only `status === "approved"` or `status === "rejected"` (explicit equality; never `!== "pending"`);
3. skip a null/empty `lessonId`; keep only `visibleLessonIds.has(lessonId)`;
4. emit a FRESH object built from the named fields above (`row.id, row.lessonId, row.status, reviewedAt ?? requestedAt as ISO, row.reason, row.reviewNote`); never spread a row; never read `comment`, `attachmentId`, `reviewedBy`, `requestedBy`, `teacherId`.
`school.ts` wires it: `lessonDecisions: actor.role === "student" ? toRecord(studentLessonDecisions(...)) : {}`. `reviewedBy` is NOT added to the student's `referencedUserIds`. `BOOTSTRAP_COLLECTION_KEYS` gains `"lessonDecisions"` (19).

### Frontend selectors (`selectors.ts`)

- `resolvedRequestsForUser(data, user): SchoolRequest[]` - same scoping as `pendingRequestsForUser` (`teachersForUser`), status approved|rejected, sorted `reviewedAt ?? requestedAt` desc, no cutoff; returns `[]` for non teacher-managing roles.
- `cancellationDecisionsForStudent(data, studentId): LessonDecision[]` - union of `collections.lessonDecisions` (API) and a derivation from local `requests` (type lesson-cancellation, approved|rejected, lesson belongs to `studentId`) joined with lessons (demo); dedupe by id (collection wins); newest first; no `isApiDataMode` branch; demo derivation reads `reason` only (never `comment`).

### Pinned UI selectors / classes / copy

| Item | Pin |
|---|---|
| Panel root | `section.panel.request-history-panel` (third section after the two `.admin-closures-panel`; must NOT carry `.admin-closures-panel`/`.admin-closure-row`) |
| Heading text | "Recently resolved" |
| Row | `.request-history-row`; badge `.request-history-badge` with text "Approved" / "Rejected" (+ `data-status`) |
| Empty state | `.request-history-empty`: "Nothing resolved yet. Decisions you make will stay here." |
| Missing lesson | "Lesson no longer exists" |
| Missing reviewer | `nameOf(..., "Staff member")` |
| Long reason | clamp to 160 chars in the row with ellipsis; full text in `title` and in an expandable detail (no layout overflow at 390px) |
| Student callout | in the existing lesson detail near "Cancellation note": `.lesson-callout` text "Your school approved/declined this on <date>", reason, note; `.student-decision-chip` "Cancellation declined" on the card |
| Student bell | id `decision-<requestId>`, nav "Lessons", titles "Cancellation approved" / "Cancellation declined" |
| Staff bell | id `decided-<requestId>`, category approvals, `at = reviewedAt`, nav "Approvals", detail ends "by <name>" or "by you" |
| AC14 notice | "The reason you pick is shown to the student and family once the school decides. Your comment stays with the school." in `TeacherCancelRequestModal.tsx`, element `.teacher-cancel-privacy-note` |
| Manager note label | cancellation review modal: "Note (shown to the teacher and the student)"; closure review keeps "Note to teacher (optional)" |

## Touchpoints

Backend (create): `backend/src/lib/lesson-decisions.ts`, `backend/tests/lesson-decisions.test.ts`.
Backend (edit): `backend/src/routes/school.ts` (key list + student-only projection), `backend/tests/contract.test.ts` (18 -> 19, two assertions at ~85 and ~285), `backend/scripts/smoke.ts` (`requests` domain, ~695-785).
Frontend (create): `frontend/app/components/manager/RequestHistoryPanel.tsx`, `frontend/tests/request-history.test.ts`, `frontend/tests/lesson-decisions.test.ts`, `frontend/e2e/api/request-history.spec.ts`, `frontend/e2e/demo/request-history.spec.ts`, `frontend/tests/bootstrap-compat.test.ts` (old payload without `lessonDecisions`).
Frontend (edit): `lib/school/types.ts`, `lib/school/store.ts` (empty default + `upgrade()` fills key), `lib/school/seed.ts`, `lib/school/api/bootstrap.ts` (key list + default a missing `lessonDecisions` to `{}`), `lib/school/selectors.ts` (`index.ts` re-exports selectors, no edit), `lib/school/notifications.ts`, `components/manager/useApprovals.ts`, `components/manager/ManagerApprovals.tsx`, `components/student/StudentLessons.tsx`, `components/student/StudentDashboard.tsx` and `components/student/useStudentWorkspace.ts` (StudentLessons is props-driven through these two; verify paths and thread decisions through them), `components/teacher/TeacherLessons.tsx`, `components/teacher/TeacherSlotInspectorOpen.tsx`, `components/teacher/TeacherCancelRequestModal.tsx`, `app/globals.css`, `tests/notifications.test.ts`, `tests/approvals.test.ts`, `e2e/api/cancellation-refund.spec.ts` (allowed for this feature), `e2e/api/teacher-weekly-schedule.spec.ts`, `e2e/demo/teacher-weekly-schedule.spec.ts`, `e2e/demo/regression.spec.ts` (resolved section / empty state).
Read-only (confirm, do not edit): `backend/src/lib/school-import.ts`, `frontend/app/lib/school/import/capture.ts`, `frontend/app/components/LuminaApp.tsx` (confirm admin renders ManagerWorkspace Approvals), `backend/src/routes/requests.ts`, `frontend/app/lib/school/adapter.ts`.
Count: 2 backend create + 3 backend edit; 6 frontend create + ~20 frontend edit = about 29 files (`tests/helpers/fixtures.ts` does not enumerate collections and is not edited). Process files: this plan, backlog note.

## Public Contracts

- Bootstrap response: new top-level collection `lessonDecisions` (always present; `{}` for non-students). Existing keys unchanged; staff `requests` payload unchanged (zero staff delta).
- No new endpoints, no DB schema or migration, `SCHOOL_SCHEMA_VERSION` stays 3 (a bump reseeds demo data; additive keys are filled by `upgrade()`).
- Import: `lessonDecisions` is derived data and MUST be excluded from the one-time import (verify in Step 1; add a test line if the import zod payload or capture would otherwise pass unknown keys through).
- Guarded (must not change): review/withdraw logic in `backend/src/routes/requests.ts`; credit/refund code (`lib/credits.ts`, `isLessonCharged`); `lib/scheduling.ts`; `backend/src/db/schema.ts` and `migrations/`.

## Blast Radius

Risk class: permission/trust-boundary (student data exposure) plus UI. Backend change is one pure function and one bootstrap wire-up; frontend changes are additive selectors and panels. Pending-only consumers stay untouched: `notifications.ts:57`, `AdminManagers.tsx:37`, `ManagerProfile.tsx:21`, `ManagerOverview`, `useApprovals.pendingCount`. Existing `cancellation-refund.spec.ts:101-102` uses `.nth(1)` on `.admin-closures-panel`; the new panel uses a different class so indices do not shift.

## Security Scan (vc-security, STRIDE quick pass)

| Threat | Vector | Mitigation (where proven) |
|---|---|---|
| Information disclosure | student receives teacher `comment`, attachment id, points, reviewer id/name/email, other students' or pending requests | allow-list builder (fresh object, named fields), explicit status equality, derived `visibleLessonIds`; vitest sentinel strings + smoke shape per role |
| Information disclosure (indirect) | `reviewedBy` pulls the manager into the student's referenced `users` | NOT added to `referencedUserIds`. Note: the student bootstrap already carries all admin user rows and the student's own manager (with email) plus `studentProfiles.managerId`, so "no reviewer anywhere in the student payload" cannot hold. Proof is scoped: sentinel scans cover the `lessonDecisions` collection JSON only; smoke asserts the student `users` id-set is identical before vs after a decision (the decision adds no user rows); browser name checks are scoped to Lessons detail, card and bell text (G1) |
| Information disclosure | free-text `comment` leaks through the demo derivation | demo derivation reads `reason` only; unit test with comment sentinel |
| Elevation / IDOR | evidence download by student | `GET /uploads/:id/download` stays 403 (smoke) ; `GET /requests` 403 for student (smoke) |
| Tampering | none new: no write path added | n/a |
| Info disclosure via activity | student bell fed by activity | activity is admin-only (`visibleActivity = isAdmin ? ... : []`); unchanged |
| Information disclosure (historic notes) | pre-release `reviewNote` written under the "Note to teacher" label would become student-visible | USER DECISION D10: `STUDENT_VISIBLE_NOTE_SINCE` cutoff omits `reviewNote` when `reviewedAt` is null or before the cutoff (unit + smoke) |
| Note | approved cancellation already copies `reason` into `lesson.cancelReason` (visible to the student today); this feature does not widen that for approved rows and adds the rejected-row reason deliberately (user decision) |

## Risk Predictions (vc-predict summary, 5 lenses)

| Risk | Likelihood | Mitigation |
|---|---|---|
| Student payload leaks a field via object spread or `select *` reuse | Med | pure allow-list, sentinel tests, smoke raw-text scan (`JSON.stringify` has no reviewer id/name) |
| Bootstrap grows past the browser cache limit (forever retention) | Med | staff delta zero; student delta small; graceful memory fallback at `adapter.ts:32`; AC19 hybrid check; backlog paging note |
| Bell dedupe fails: feed `request.approved` duplicates `decided-` | Med | `["decided-", "request"]` in `DERIVED_TARGETS`; unit test merge |
| Demo/API divergence on the student surface | Med | single union selector, no mode branch, parity vitest + both e2e specs |
| `.nth(1)` panel index shift breaks cancellation-refund e2e | Low | distinct classes, third section; spec extension keeps lookup |
| API-spec seeding pollutes a real DB | High if mis-run | DATABASE SAFETY gate (Step 0); run-unique data + cleanup |
| Row-level text overflow at 390px | Med | clamp + wrap CSS, 390px e2e |

## Edge Cases Covered (vc-scenario)

1. reject -> re-file -> approve on the same lesson: student detail lists both, card shows latest; staff list shows both rows.
2. lesson deleted: staff row survives with "Lesson no longer exists"; student row absent (lesson not visible).
3. approve on an already-cancelled lesson: no second refund (existing guard); history row still shows Approved.
4. teacher reassigned to another manager: old manager no longer sees resolved row, new one does (scope by current `managerId`).
5. teacher archived: name fallback via `nameOf`.
6. imported requests with no `reviewedAt`: sorted/dated by `requestedAt`; "date unknown" never rendered blank.
7. long `reason` (<=1000 chars): clamped in row/bell; student detail shows full text wrapped.
8. empty-string `lessonId` (API serialises null as `""`): skipped by the projection.

## Data Flow

API: DB `requests` rows -> `/school/bootstrap` -> staff: existing `requests` collection; student: `studentLessonDecisions` -> `lessonDecisions` -> store -> `cancellationDecisionsForStudent` -> StudentLessons / bell. Demo: local `requests` + `lessons` -> same selector (derived) -> same UI. Staff: `resolvedRequestsForUser` -> `useApprovals().resolved` -> `RequestHistoryPanel`; bell `forManager` adds `decided-*`.

## Implementation Checklist

### Step 0 - Preconditions (gate G0)

0.1 Confirm the teacher-weekly-schedule work is committed on `developing`; run `git status --short` (must show no teacher-weekly files modified/untracked) and record `BASE=$(git rev-parse HEAD)` in the EXECUTE report. BASE must be the teacher commit. If not committed: STOP, return `NEEDS_CONTEXT`.
0.2 DATABASE SAFETY: the user's `backend/.env` may point at a real Supabase DB. Agents never read or print env files and never run `db:reset`. Before ANY DB-backed gate (`npm run smoke`, API Playwright, `npm run e2e`, `db:migrate`, `db:seed`) obtain explicit user confirmation that the DB is local or throwaway. Without it, run only DB-free gates (backend vitest with fake URLs, frontend vitest, typecheck, lint, build) and mark DB-backed gates CONDITIONAL/pending.
0.3 Confirm admin renders `ManagerWorkspace` Approvals (`LuminaApp.tsx`); confirm the import path excludes unknown collections (`school-import.ts` zod payload, `capture.ts`).
0.4 Baseline: `npm run typecheck`, `npm run test --workspace @lumina/backend`, `npm run test --workspace @lumina/frontend` green before edits.

### Step 1 - Backend projection, contract, backend tests (gate G1)

1.1 Create `backend/src/lib/lesson-decisions.ts` per the allow-list contract, including the `STUDENT_VISIBLE_NOTE_SINCE` constant (D10): set it to the ISO timestamp at which this step is implemented, document the value in the EXECUTE report, and omit `reviewNote` when `reviewedAt` is null or `< cutoff`. Add the same constant to frontend `types.ts` (Step 2.1) and a parity assertion in `contract.test.ts`.
1.2 Edit `backend/src/routes/school.ts`: add `"lessonDecisions"` to `BOOTSTRAP_COLLECTION_KEYS`; emit `lessonDecisions` (student only, else `{}`); do not touch `referencedUserIds`.
1.3 Edit `backend/tests/contract.test.ts`: lengths 18 -> 19 (both places); ensure `SchoolCollections` type alignment compiles.
1.4 Create `backend/tests/lesson-decisions.test.ts`: exact key set per row; excludes pending, slot-closure, another student's lesson, null/empty lessonId; includes approved and rejected; `JSON.stringify(result)` contains none of the sentinel strings (comment, attachment id, reviewer id/name/email, points); `decidedAt` falls back to `requestedAt`; `reviewNote` omitted when empty; cutoff cases for `reviewNote`: reviewed before the cutoff (omitted), after (kept), exactly at the cutoff (kept), `reviewedAt` null (omitted); outcome, date and reason still emitted for old decisions; add the constant parity assertion in `contract.test.ts`.
1.5 Gate G1: `npm run typecheck`; `npm run test --workspace @lumina/backend` (DB-free).

### Step 2 - Shared data layer and vitest (gate G2)

2.1 `types.ts`: add `LessonDecision`, `STUDENT_VISIBLE_NOTE_SINCE`, extend `SchoolCollections`. `store.ts`: `createEmptySchool` default `{}` (`upgrade()` already fills any missing key; no version bump). `seed.ts`: `lessonDecisions: {}`. `api/bootstrap.ts` (key check loop near line 112 throws `SchoolBootstrapError` on a missing listed key): add the key to `COLLECTION_KEYS` and default a MISSING `lessonDecisions` (only this new key) to `{}` before the check; add `frontend/tests/bootstrap-compat.test.ts` proving an old payload without the key hydrates, while a missing other key still throws. `tests/helpers/fixtures.ts` and `lib/school/index.ts` need no edit. Confirm the import capture/lanes skip the key.
2.2 `selectors.ts`: `resolvedRequestsForUser`, `cancellationDecisionsForStudent`; the demo derivation applies the D10 cutoff to `reviewNote`; `index.ts` already re-exports selectors.
2.3 `notifications.ts`: `forManager` adds `decided-<id>` (last 7 days by `reviewedAt`, category approvals, nav Approvals, own decision worded "by you"); add `["decided-", "request"]` to `DERIVED_TARGETS`; teacher `reviewed-` detail adds "by <reviewer>"; `forStudent` replaces `cancelled-<lessonId>` with `decision-<requestId>` built from `cancellationDecisionsForStudent` (approved and declined, last 7 days). Note: the demo seed's approved cancellation (`teacher-lesson-18`, `frontend/app/lib/data.ts` ~822) yields `decided-` and `decision-` bell entries; tests account for it.
2.4 `useApprovals.ts`: add `resolved` (view rows: id, type, status, teacherName, whenLabel, reviewerName via `nameOf(..., "Staff member")`, decidedAt, note, lesson title/missing flag); do not change `pendingCount`, `closures`, `cancellations`.
2.5 Tests: `frontend/tests/request-history.test.ts` (ordering, year-old decision, scope admin/manager/other team, missing lesson/note/reviewer, pending counts unchanged, teacher reassigned); `frontend/tests/lesson-decisions.test.ts` (union dedupe, no identity fields, comment never surfaced, reject->re-file->approve, parity of API-shaped collection vs demo derivation producing equal `LessonDecision` rows); extend `notifications.test.ts` (decided entries, dedupe merge with feed, 7-day window, "by you", student decision entry, no pending entry for students); AC14 notice text asserted in a component-free constant test; D10 cutoff cases in `lesson-decisions.test.ts` (demo derivation omits `reviewNote` before the cutoff or with null `reviewedAt`, keeps it after/at; outcome, date, reason still shown); AC19 size bound (G7): serialise 1000 `LessonDecision` rows and assert the byte length stays under a stated budget (e.g. 400 KB; record the measured size), and record that the staff payload delta is zero by construction.
2.6 Gate G2: `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/frontend`, backend tests still green.

### Step 3 - Manager/admin panel, bell, copy (gate G3)

3.1 Create `RequestHistoryPanel.tsx` (pinned classes/copy above; text badge; empty state; clamp; keyboard reachable rows if interactive, otherwise plain list with semantic `ul`).
3.2 `ManagerApprovals.tsx`: render the panel as the third section; relabel the cancellation-review note field to "Note (shown to the teacher and the student)"; closure review label unchanged.
3.3 `globals.css`: `.request-history-*` and `.student-decision-chip` styles; wrapping and `min-width:0`; no overflow at 390px.
3.4 Gate G3: `npm run typecheck`, `npm run lint`, frontend vitest; `npm run build` (workspace build compiles the new components).

### Step 4 - Student callout, chip, bell (gate G4)

4.1 `StudentLessons.tsx` (props-driven via `StudentDashboard.tsx` / `useStudentWorkspace.ts`; thread decisions through those and record any extra touched file in the EXECUTE report): add a NEW callout branch for a declined, still-upcoming (not cancelled) lesson, because the existing "Cancellation note" callout (~line 366) renders only for cancelled lessons; derive decisions with `cancellationDecisionsForStudent`; in the lesson detail extend the "Cancellation note" area with "Your school approved/declined this on <date>", reason, note (history list when several); card shows latest; declined gets `.student-decision-chip`; "your school" is a constant, no reviewer data used.
4.2 Bell entry covered in Step 2.3; confirm the nav target opens Lessons.
4.3 Gate G4: typecheck, lint, frontend vitest, build.

### Step 5 - Teacher reviewer name and AC14 notice (gate G5)

5.1 `TeacherLessons.tsx` (~399): "Decided by <name>" next to the outcome. `TeacherSlotInspectorOpen.tsx`: approved/declined closure callouts "Closed - approved by <name>" / "Declined by <name>" (names come from the already-resolved view data in `views.ts`; no new data fetch).
5.2 `TeacherCancelRequestModal.tsx`: add the `.teacher-cancel-privacy-note` text (exact wording above); the modal is shared so Lessons page and weekly inspector both show it. Existing selectors and flows unchanged.
5.3 Gate G5: typecheck, lint, frontend vitest, build; teacher-weekly-schedule unit tests still green.

### Step 6 - Smoke, Playwright, full gates, risk evidence pack (gate G6; DB-backed parts need the Step 0.2 confirmation)

6.1 `backend/scripts/smoke.ts` `requests` domain additions: before decision the lesson's student, another student and a cross-team manager see no entry (student `lessonDecisions` empty); after the decision the lesson's student has exactly one row with the allow-listed keys only; other student has none; cross-team manager gets no row in `requests`; admin and owning manager see it; `GET /requests` as student is 403; evidence download as student is 403 (extend the existing assertions near `smoke.ts:740-760`); sentinel scans (reviewer id/name/email, `comment`, `attachmentId`, points) run on the `lessonDecisions` collection JSON only; assert the student bootstrap `users` id-set is identical before vs after the decision (G1); `reviewNote` omitted for a decision reviewed before the cutoff and kept after (G2); lesson-deletion check: there is no lesson-delete API route, so `db.delete(lessons)` a probe-owned lesson through smoke's existing `db` handle (request `lesson_id` becomes null, serialised `""`): the staff row survives, the student row is absent (G8). Reuse the existing `bootstrapOf(label)` helper; no new bootstrap helper.
6.2 Extend `frontend/e2e/api/cancellation-refund.spec.ts`: after approve, assert the resolved row (badge text, reviewer, note) and that the `.nth(1)` pending lookup still passes; second decision proves ordering and unchanged pending badge (AC1, AC2, AC5, AC8 via bell).
6.3 Create `frontend/e2e/api/request-history.spec.ts` and `frontend/e2e/demo/request-history.spec.ts`: student flow (teacher files with reason, student sees nothing and no bell; manager decides with note; student sees outcome, note, reason, "your school", bell; no manager name in the Lessons detail, card and bell text only; the student bootstrap already contains the manager's user row, so do not assert on the whole page (G1)), staff history, bell dedupe, empty state (AC7): the demo seed already has an approved cancellation (`teacher-lesson-18`), so assert the empty state as `manager2@lumina.school` (no requests) or on a custom seeded store, never as admin; the seeded row adds `decided-`/`decision-` bell entries and `e2e/demo/regression.spec.ts` must tolerate it (do not edit it unless it actually breaks; if it does, document the edit), 390px viewport no horizontal overflow (AC18). API seeding is run-unique and cleans up (withdraw -> cancel lessons -> delete openings -> restore credits) exactly like the teacher plan Step 4 task 15.
6.4 Add reviewer-name and AC14 notice assertions to both `teacher-weekly-schedule` specs (Lessons page and inspector entry points).
6.5 `cache-keys.spec.ts` stays green on the fresh seeded DB as a regression check only (it is a storage-key/import-capture spec and does not exercise many resolved requests); the AC19 evidence is the Step 2.5 vitest size bound plus zero staff payload delta. No edit unless it enumerates collection keys.
6.6 Full gates: `npm run typecheck`, `npm run lint`, `npm run test --workspace @lumina/backend`, `npm run test --workspace @lumina/frontend`, `npm run build`, `npm run build:bundle --workspace @lumina/backend`, `git diff --check`, then (after DB confirmation) `npm run smoke` and `npm run e2e` (ports 3000/3100/4000 free).
6.7 G-GUARD: `git diff --name-only BASE -- backend/src/routes/requests.ts backend/src/lib/credits.ts frontend/app/lib/scheduling.ts backend/src/db` must print nothing. Also assert no edit to `SCHOOL_SCHEMA_VERSION` and no new migration file.
6.8 Risk evidence pack (`vc-risk-evidence-pack`, manual-first, permission/trust-boundary class): produce the 5 JSON artifacts `risk-gate.json`, `context-snippets.json`, `verification.json`, `review-decision.json`, `adversarial-validation.json` under `{task_folder}/harness/` (`process/features/people-billing/active/request-history_01-12-26/harness/`; riskClass "permission, secret, or trust-boundary logic", `mustStopBeforeFinalize: true`), then run `node .claude/skills/vc-risk-evidence-pack/scripts/validate-risk-artifacts.mjs` on them and record the result. Contents cover: student response samples per role (redacted), the allow-list test output, smoke shape output, evidence-download 403 proof, rollback note. Do not close the work until the pack exists and the user has reviewed it.

## Acceptance Criteria -> Step -> Verification

| AC | Step | Verification (strategy) |
|---|---|---|
| AC1 | 2.2,2.4,3.1,3.2 | cancellation-refund e2e resolved-row assert + demo regression (Fully-Automated) |
| AC2 | 2.2 | request-history.test.ts ordering + e2e two decisions (Fully-Automated) |
| AC3 | 2.2 | request-history.test.ts year-old decision (Fully-Automated) |
| AC4 | 1.2,2.2,6.1 | smoke cross-team manager + selector scope test (Fully-Automated) |
| AC5 | 2.3,2.4 | pending-count unit tests + e2e badge after approval (Fully-Automated) |
| AC6 | 2.4,3.1 | selector/render unit tests (missing lesson/note/reviewer) + smoke deletion check (Fully-Automated) |
| AC7 | 3.1 | demo e2e fresh store (Fully-Automated) |
| AC8 | 2.3 | notifications unit tests + notifications e2e (Fully-Automated) |
| AC9 | 5.1 | teacher-weekly-schedule e2e API+demo + unit (Fully-Automated) |
| AC10 | 1.1,1.2,2.2,4.1 | new student e2e API+demo (Fully-Automated) |
| AC11 | 1.1,1.4,6.1 | backend vitest allow-list + smoke per-role shapes + 403 evidence (Fully-Automated) |
| AC12 | 1.1,6.1,6.3 | AC12 means: the decision record carries no reviewer identity and the decision adds no user rows. Proven by: backend vitest sentinel scan of `lessonDecisions` + smoke `lessonDecisions`-scoped scan and student `users` id-set before/after equality + e2e text assertion scoped to Lessons detail/card/bell (Fully-Automated; SPEC wording reconciled at UPDATE PROCESS) |
| AC13 | 1.1,6.1,6.3 | smoke pending shape + e2e before/after (Fully-Automated) |
| AC14 | 5.2,6.4 | teacher e2e both entry points + unit constant test (Fully-Automated) |
| AC15 | 2.2,2.5,6.3 | parity vitest + both e2e + no-demo-seed spec (Fully-Automated) |
| AC16 | G-GUARD | existing smoke requests/refunds + cancellation-refund e2e green; guard diff empty (Fully-Automated) |
| AC17 | 6.6 | all gate commands (Fully-Automated) |
| AC18 | 3.3,6.3 | 390px e2e + role/label asserts; layout judgement is an agent-probe residual (Hybrid) |
| AC19 | 2.5,6.5 | vitest size bound (1000 decisions under the stated byte budget) + zero staff delta + `cache-keys.spec.ts` regression on fresh seeded DB (Hybrid; needs Postgres for the regression part) |

## Verification Evidence

| Gate / Scenario | Strategy | Proves SPEC criterion |
|---|---|---|
| G1 backend vitest `lesson-decisions.test.ts` + `contract.test.ts` (19 keys) | Fully-Automated | AC11, AC12, AC13 |
| G2 frontend vitest `request-history`, `lesson-decisions`, `notifications`, `approvals` | Fully-Automated | AC2, AC3, AC4, AC5, AC6, AC8, AC9, AC15 |
| G3 `typecheck` + `lint` + `build` after panel | Fully-Automated | AC17 |
| G5 teacher notice/name unit + build | Fully-Automated | AC9, AC14 |
| Smoke `requests` domain additions (`npm run smoke`, needs confirmed DB) | Hybrid | AC4, AC6, AC11, AC12, AC13, AC16 |
| API Playwright: cancellation-refund, request-history, teacher-weekly-schedule, notifications | Hybrid | AC1, AC2, AC5, AC8, AC9, AC10, AC12, AC13, AC14 |
| Demo Playwright: request-history, regression, teacher-weekly-schedule | Hybrid | AC7, AC10, AC14, AC15, AC18 |
| vitest size bound (1000 `LessonDecision` rows under budget) + `cache-keys.spec.ts` regression on freshly seeded DB | Hybrid | AC19 |
| D10 cutoff cases (backend + frontend vitest) and smoke `reviewNote` assertion | Fully-Automated | AC11, AC12 (privacy of historic notes; user decision 01-12-26) |
| 390px visual check of panel/chip/callout | Agent-Probe | AC18 (layout judgement residual) |
| G-GUARD diff vs BASE | Fully-Automated | AC16 |
| Risk evidence pack review | Agent-Probe | AC11, AC12 (manual review of response samples) |

Hybrid gates require a confirmed local/throwaway Postgres and a backend env file. If the user has not confirmed, those rows stay CONDITIONAL (never PASS) and must not be declared PASS-able on the automated rows alone for AC1, AC10, AC13. No Known-Gap rows are assigned to developed behavior. Paging of resolved rows is a recorded residual, not a gate: backlog stub `process/features/people-billing/backlog/resolved-requests-paging_NOTE_01-12-26.md`.

Failing stubs (TDD, for the validate-contract Test Gates; not written to disk now):
- `test("student projection excludes pending, slot-closure, foreign lessons, null lessonId", ...)`
- `test("student projection output has no reviewer, comment, attachment or points field", ...)`
- `test("resolved selector orders by reviewedAt desc with no cutoff", ...)`
- `test("decided bell entry dedupes against the activity feed row", ...)`
- `test("demo derivation equals API lessonDecisions shape", ...)`

## Test Infra Improvement Notes

- `all-tests.md` routing chain to be loaded by EXECUTE/validate for exact runner commands; smoke already has `bootstrapOf(label)`; reuse it, no new helper.
- Consider a shared Playwright helper for run-unique request seeding with cleanup (the teacher plan introduced `e2e/support/teacher-week.ts`; reuse, do not fork).
- (none identified yet beyond the above)

## Rollback

Everything is additive and revertible per step with `git revert` of the feature commit(s). Safe disable without code revert: none needed; the new key is ignored by older clients, and an older cache without the key is repaired by `upgrade()`. Reverting only the backend while keeping the new frontend is safe ONLY because Step 2.1 defaults a missing `lessonDecisions` to `{}` (without it `api/bootstrap.ts` throws `SchoolBootstrapError`). No data/migration to undo. If the student projection proves risky post-merge, revert only `school.ts` + `lesson-decisions.ts` (frontend then shows the derived-from-requests path only in demo and nothing for students in API mode, which equals today's behavior).

## Backwards Compatibility

Existing browser caches lack `lessonDecisions`; `upgrade()` fills `{}`. A new frontend against an older backend (key absent from the response) is covered by the Step 2.1 default in `api/bootstrap.ts`. Staff payload identical. No schema, API route or version change. Old clients ignore the extra key.

## Dependencies and Ordering (vc-sequential-thinking)

Step 1 (backend key) before Step 2 (frontend type + bootstrap key list must match or the contract test fails); Step 2 before 3/4/5 (selectors); Step 3, 4, 5 are independent of each other (disjoint files except `globals.css`: Step 3 first, Steps 4 and 5 append); Step 6 last. No step depends on a later step's output.

## Validator Expectations

`node .claude/skills/vc-generate-plan/scripts/validate-plan-artifact.mjs process/features/people-billing/active/request-history_01-12-26/request-history_PLAN_01-12-26.md`. Context validators not required (no context-doc edit in EXECUTE); UPDATE PROCESS will update `process/context` (bootstrap key count 18 -> 19 in all-context, `uxui/school-data-layer.md`, `auth/roles-and-scope.md`) and run `vc-audit-context`.

## Validate Contract

Status: PASS
Date: 01-12-26
date: 2026-12-01
generated-by: outer-pvl
supersedes: 2026-12-01 (outer-pvl) - cycle-0 CONDITIONAL contract (G1-G9); outer PVL re-run after PVL supplement cycle 1 has current evidence

Parallel strategy: sequential
Rationale: signals 4/7 (S2 permission/trust-boundary surface, S6 high-risk class, S7 about 31 files; S1 two packages is below the 3-package bar; S3/S4/S5 absent) but the 6 steps form a strict dependency chain (backend key -> shared types/selectors -> three UI steps -> smoke/e2e) and the UI steps share `globals.css`, so fan-out has no benefit. EXECUTE = ONE vc-execute-agent (opus), sequential Step 0 -> 6. EVL confirmation = vc-tester (sonnet), independent spawn. Reviewers/validators sonnet. Agent count: 1 execute + 1 tester (+ fix cycles, 10-cycle cap).

BASE re-verified: `git rev-parse HEAD` = `e4f2a56` (`feat(teacher): weekly split-pane booking slots schedule`); working tree clean except this task folder and the backlog note. Step 0.1 precondition satisfied. `git diff --name-only e4f2a56 -- <guarded paths>` is empty.

Cycle-0 gap re-verification (plan body AND real code), all closed:
- G1: scans scoped to `lessonDecisions`, student `users` id-set before/after equality, e2e name check scoped, AC12 reworded. Matches `school.ts:317-322` (student `referencedUserIds` already carries admin + own manager).
- G2 (user decision D10): `STUDENT_VISIBLE_NOTE_SINCE` in `frontend/app/lib/school/types.ts` (next to `SCHOOL_SCHEMA_VERSION` at line 8) + backend constant; `backend/tests/contract.test.ts` already does a VALUE import from `../../frontend/app/lib/school/types` (`SCHOOL_SCHEMA_VERSION as UI_SCHEMA_VERSION`), and `backend/tsconfig.json` includes `tests/**`, so a value import and parity assertion compile and run under `verbatimModuleSyntax`/vitest (node env, no aliases). Projection/derivation rules and test matrix (before/at/after/null) present in D10, Step 1.1, 1.4, 2.2, 2.5, smoke 6.1.
- G3: `frontend/app/lib/school/api/bootstrap.ts` `COLLECTION_KEYS` loop (line 112) throws on a missing key; Step 2.1 defaults only `lessonDecisions`, compat test added, Rollback and Backwards Compatibility corrected.
- G4: `components/student/StudentDashboard.tsx` (renders StudentLessons, line 34) and `useStudentWorkspace.ts` exist; Step 4.1 adds a declined-upcoming callout branch (existing "Cancellation note" callout at `StudentLessons.tsx:366` is cancelled-only).
- G5: demo seed request `request-cancel-teacher-lesson-18` (`seed.ts:196-198`, approved, reviewed ~5 days ago, no `reviewNote`) acknowledged; AC7 via `manager2@lumina.school`/custom store.
- G6: `build:bundle` exists only in `backend/package.json:10`; plan uses `npm run build:bundle --workspace @lumina/backend` everywhere.
- G7: vitest 1000-decision size bound present in 2.5 and the AC19 row.
- G8: `requests.lesson_id` is `onDelete: set null` (`schema.ts:448`), and ratings/absences/library links cascade, credits set null, so a probe-lesson `db.delete(lessons)` is FK-safe; smoke has a module-level `db` (`smoke.ts:86`) and `bootstrapOf(label)` (`smoke.ts:1999`).
- G9: `.claude/skills/vc-risk-evidence-pack/scripts/validate-risk-artifacts.mjs` exists; see E14 for its real argument and field schema.
No regressions: AC table (AC1-AC19) <-> Verification Evidence <-> steps <-> touchpoints are consistent; security table consistent with D10. Cosmetic only: the Touchpoints "about 29 files" count is stale (actual 2+3 backend, 6 create + 21 edit frontend = 32); no execution impact.

Test gates (C3 5-column table):

| criterion id | behavior | strategy | proving test | gap-resolution |
|---|---|---|---|---|
| AC11, AC12, AC13 | student projection allow-list: only resolved lesson-cancellations on own lessons, fresh object, no comment/attachment/reviewer/points | Fully-Automated | `npm run test --workspace @lumina/backend` (`tests/lesson-decisions.test.ts`, DB-free) | B |
| AC11, AC12 | D10 cutoff: `reviewNote` omitted when `reviewedAt` null or before `STUDENT_VISIBLE_NOTE_SINCE`, kept at/after; outcome/date/reason always kept; backend vs frontend constant parity | Fully-Automated | same backend suite (`lesson-decisions.test.ts`, `contract.test.ts` parity assertion) and frontend `tests/lesson-decisions.test.ts` | B |
| AC11 | bootstrap key list = 19 and matches `SchoolCollections` | Fully-Automated | same suite (`tests/contract.test.ts` 18 -> 19 at lines 85 and 285 + type tuple) | B |
| AC2, AC3, AC4, AC5, AC6, AC8, AC15 | selectors, scoping, pending counts, bell merge/dedupe/7-day window, demo-vs-API parity | Fully-Automated | `npm run test --workspace @lumina/frontend` (`request-history`, `lesson-decisions`, `notifications`, `approvals`) | B |
| AC11 (compat) | old bootstrap payload without `lessonDecisions` hydrates; a missing other key still throws | Fully-Automated | `frontend/tests/bootstrap-compat.test.ts` | B |
| AC14 | AC14 privacy notice constant/wording | Fully-Automated | frontend vitest constant test; `tests/credit-copy.test.ts` stays green | B |
| AC19 | 1000 serialised `LessonDecision` rows under a stated byte budget (record measured size); staff payload delta zero by construction | Fully-Automated | `frontend/tests/lesson-decisions.test.ts` size-bound case | B |
| AC17 | typecheck, lint, builds, whitespace | Fully-Automated | `npm run typecheck`; `npm run lint`; `npm run build`; `npm run build:bundle --workspace @lumina/backend`; `git diff --check` | A |
| AC16 | guarded files untouched | Fully-Automated | `git diff --name-only e4f2a56 -- backend/src/routes/requests.ts backend/src/lib/credits.ts frontend/app/lib/scheduling.ts backend/src/db` prints nothing; `SCHOOL_SCHEMA_VERSION` still 3 in `backend/src/routes/school.ts` and `frontend/app/lib/school/types.ts`; no new file under `backend/src/db/migrations` | A |
| AC4, AC6, AC11, AC12, AC13, AC16 | per-role bootstrap shapes, pending invisible to student, cross-team manager, GET /requests 403, evidence download 403, lesson-deleted row, student `users` id-set unchanged, pre-cutoff note omitted | Hybrid | `npm run smoke` (precondition: user-confirmed local/throwaway DB + backend env file) | B |
| AC1, AC2, AC5, AC8, AC9, AC10, AC12, AC13, AC14 | API-mode UI flows: resolved panel, reviewer name, student callout/chip/bell, notice on both entry points | Hybrid | `npm run e2e` API leg (precondition: confirmed DB, ports 3000/3100/4000 free) | B |
| AC7, AC10, AC14, AC15, AC18 | demo-mode parity, empty state (manager2/custom store), 390px no overflow | Hybrid | `npm run e2e` demo leg (precondition: ports free; no DB) | B |
| AC19 | regression: storage-key/import-capture spec stays green on fresh seeded DB | Hybrid | `cache-keys.spec.ts` (regression only; precondition confirmed DB) | B |
| AC18 | layout/readability judgement at 390px | Agent-Probe | screenshot review of panel, chip, callout at 390px | D |
| AC11, AC12 | manual review of per-role response samples | Agent-Probe | risk evidence pack review (Step 6.8) by the user | D |

Failing stubs (Fully-Automated rows only; to be turned green in Steps 1-2, never written to disk by VALIDATE):
- `test("student projection excludes pending, slot-closure, foreign lessons, null lessonId", () => { throw new Error("NOT IMPLEMENTED - TDD stub: student projection excludes pending, slot-closure, foreign lessons, null lessonId") })`
- `test("student projection output has no reviewer, comment, attachment or points field", () => { throw new Error("NOT IMPLEMENTED - TDD stub: student projection output has no reviewer, comment, attachment or points field") })`
- `test("reviewNote omitted before STUDENT_VISIBLE_NOTE_SINCE or when reviewedAt is null, kept at and after", () => { throw new Error("NOT IMPLEMENTED - TDD stub: reviewNote omitted before STUDENT_VISIBLE_NOTE_SINCE or when reviewedAt is null, kept at and after") })`
- `test("backend and frontend STUDENT_VISIBLE_NOTE_SINCE are equal", () => { throw new Error("NOT IMPLEMENTED - TDD stub: backend and frontend STUDENT_VISIBLE_NOTE_SINCE are equal") })`
- `test("resolved selector orders by reviewedAt desc with no cutoff", () => { throw new Error("NOT IMPLEMENTED - TDD stub: resolved selector orders by reviewedAt desc with no cutoff") })`
- `test("decided bell entry dedupes against the activity feed row", () => { throw new Error("NOT IMPLEMENTED - TDD stub: decided bell entry dedupes against the activity feed row") })`
- `test("demo derivation equals API lessonDecisions shape", () => { throw new Error("NOT IMPLEMENTED - TDD stub: demo derivation equals API lessonDecisions shape") })`
- `test("old bootstrap payload without lessonDecisions hydrates; other missing key still throws", () => { throw new Error("NOT IMPLEMENTED - TDD stub: old bootstrap payload without lessonDecisions hydrates; other missing key still throws") })`
- `test("1000 serialised LessonDecision rows stay under the byte budget", () => { throw new Error("NOT IMPLEMENTED - TDD stub: 1000 serialised LessonDecision rows stay under the byte budget") })`

Legacy line form:
- backend projection + cutoff + key list: [Fully-automated: npm run test --workspace @lumina/backend]
- frontend selectors/bell/compat/size bound: [Fully-automated: npm run test --workspace @lumina/frontend]
- whole repo: [Fully-automated: npm run typecheck; npm run lint; npm run build; npm run build:bundle --workspace @lumina/backend; git diff --check]
- guarded files: [Fully-automated: G-GUARD git diff vs e4f2a56 prints nothing]
- API payload per role: [hybrid: npm run smoke + confirmed local/throwaway DB]
- browser flows: [hybrid: npm run e2e + confirmed DB for the API leg]
- 390px layout: [agent-probe: screenshot review]
- paging of resolved rows: [known-gap: documented, backlog `process/features/people-billing/backlog/resolved-requests-paging_NOTE_01-12-26.md`]

Net-gate vacuous-green check: every developed behavior has a Fully-Automated or Hybrid gate; the only Known-Gap is the non-developed paging residual (backlog stub exists). No vacuous green.

Dimension findings:
- Infra fit: PASS - single wire-up point in the `school.ts` return (`requestRows`, `visibleLessonIds` already in scope); `build:bundle --workspace @lumina/backend`, `bootstrapOf`, smoke `db` handle and risk validator all exist; value import of `types.ts` from backend tests already works.
- Test coverage: PASS - every developed behavior has a Fully-Automated or Hybrid gate; AC7, AC19 and lesson-deletion evidence now realistic; Hybrid rows depend on the user's DB confirmation (an execution precondition, tracked in E1, not a plan gap).
- Breaking changes: PASS - additive key; missing-key default in `api/bootstrap.ts` covers new-frontend/old-backend and the partial rollback; staff payload unchanged; no schema/migration/version change.
- Security surface: PASS - allow-list design sound (explicit status equality, derived lesson ids, fresh object, no `referencedUserIds` change, D10 note cutoff); scans honestly scoped; `GET /requests` and evidence download already deny students.
- Step 0 feasibility: PASS - BASE confirmed, admin renders ManagerWorkspace, import path ignores the derived key.
- Step 1 feasibility: PASS - pure function + wire-up; contract test lines 85/285 confirmed; highest-risk edit: the cutoff comparison (see E11).
- Step 2 feasibility: PASS - `upgrade()` fills the key, `createEmptySchool` default, bootstrap default + compat test; highest-risk edit: demo-seed resolved row changes bell expectations (E6).
- Step 3 feasibility: PASS - third panel with distinct class keeps `.nth(1)` at `cancellation-refund.spec.ts:101` valid; note labels at `ManagerApprovals.tsx:141` (keep) and `:152` (relabel).
- Step 4 feasibility: PASS - paths verified (`StudentDashboard.tsx:34`, `useStudentWorkspace.ts`, `StudentLessons.tsx:366`); new callout branch specified.
- Step 5 feasibility: PASS - reviewer names already resolved in `views.ts`; modal selectors survive an extra `<p>`.
- Step 6 feasibility: PASS - smoke additions, e2e specs, `build:bundle` and risk pack commands are mechanically sound given E13 and E14.

Open gaps:
- none blocking. Residual (documented, accepted): `requests.reason` is free text (<=1000) at the API; "category only" is a UI dropdown convention, so a teacher posting directly to the API can put arbitrary text in `reason`; the AC14 notice states the reason is shown to the student/family.
- paging of resolved rows: known-gap: documented as NEW PLAN REQUIRED - see backlog/resolved-requests-paging_NOTE_01-12-26.md

Plan updates applied: PVL supplement cycle 1 (G1-G9, see Supplement Log) was already in the plan body; this VALIDATE pass only refreshed the stale Status and handoff lines and rewrote this contract and the Autonomous Goal Block.

Execute-agent instructions (they override the plan text where they differ):
- E1 (Step 0.2): never read or print env files; never run `db:reset`; never set `SMOKE_ALLOW_REMOTE=1` (smoke refuses non-local DB hosts; keep it that way); no DB-backed gate (`npm run smoke`, API leg of `npm run e2e`, `db:*`) without explicit user confirmation that the DB is local or throwaway. Without it, run only DB-free gates (backend/frontend vitest, typecheck, lint, build, `build:bundle`, demo e2e leg needs no DB) and leave Hybrid rows CONDITIONAL/pending, never PASS.
- E2 (Step 1.2): derive the student set only from the existing `visibleLessonIds`; add NO `reviewedBy` to `referencedUserIds`; never spread a request row; return `{}` for every non-student role.
- E3 (Steps 1.4, 6.1, 6.3): scope every reviewer/comment/attachment/points sentinel scan to the `lessonDecisions` collection output (and, in the browser, to Lessons detail/card/bell text). For the student `users` set use before/after id-set equality, never "contains no reviewer".
- E4 (Step 2.1): `createEmptySchool` gets `lessonDecisions: {}`; `upgrade()` already fills the key; no edit to `fixtures.ts` or `index.ts`. In `api/bootstrap.ts` default ONLY a missing `lessonDecisions` to `{}` before the key loop; add `bootstrap-compat.test.ts` (old payload hydrates; another missing key still throws `SchoolBootstrapError`).
- E5 (Step 4.1): wire decisions through `useSchool`/`useStudentWorkspace`/`StudentDashboard.tsx`; record any extra touched file in the EXECUTE report; render the declined callout for non-cancelled lessons; keep "your school" a constant; do not use `lessons.cancelReason` as the decision-reason source.
- E6 (Step 6.3): AC7 empty state via `manager2@lumina.school` or a custom store, never admin; the seeded approved request adds `decided-`/`decision-` bell entries; do not edit `e2e/demo/regression.spec.ts` unless it actually breaks (then document the edit).
- E7 (Step 6.6): use `npm run build:bundle --workspace @lumina/backend`.
- E8 (Step 6.1): lesson-deletion check via smoke's `db` handle on a probe-owned lesson only (`requests.lesson_id` -> null, serialised `""`; staff row stays, student row absent); reuse `bootstrapOf(label)`; extend the existing request flow around `smoke.ts:740-760` rather than duplicating it; clean up what the run created.
- E9 (Step 2.5): the 1000-row `LessonDecision` size-bound vitest states a byte budget (e.g. 400 KB), records the measured size, and the EXECUTE report states the staff payload delta is zero.
- E10 (Step 6.8): produce the evidence pack per E14; do not close the work until the user has reviewed it (manual-first, `mustStopBeforeFinalize: true`).
- E11 (D10 cutoff): implement `STUDENT_VISIBLE_NOTE_SINCE` as an ISO timestamp equal in `frontend/app/lib/school/types.ts` and `backend/src/lib/lesson-decisions.ts` (set to the real time Step 1 is implemented; record it in the EXECUTE report); compare instants with `Date.parse`/`Date#getTime` on both sides, never lexicographic string compare (backend `reviewedAt` is a `Date`, demo `reviewedAt` is a string); `reviewedAt` null -> omit; at-cutoff -> keep. Vitest fixtures for "before/after" must be built relative to the constant (`Date.parse(cutoff) +/- offset`), not fixed calendar dates; the demo seed's resolved row (~5 days ago) is pre-cutoff by construction. The cutoff applies to the student surfaces only; staff panel, teacher and bell still show `reviewNote` as specified. Outcome, date and dropdown reason are always shown.
- E12 (general): `typecheck` includes `frontend/e2e`; keep new e2e helpers typed. Do not edit `SCHOOL_SCHEMA_VERSION`, guarded files, or add a migration. Use run-unique markers in every e2e/smoke write and clean up.
- E13 (Step 6.1, D10 smoke assertion): to exercise "decision reviewed before the cutoff", set `requests.reviewed_at` of a probe-owned decided request to a time before the cutoff through smoke's `db` handle (run-unique row, never an existing seeded row), assert the student `lessonDecisions` row has no `reviewNote` but keeps status/date/reason, and that a decision made now keeps its note; clean up.
- E14 (Step 6.8, overrides plan text): the validator takes the artifact DIRECTORY as its argument: `node .claude/skills/vc-risk-evidence-pack/scripts/validate-risk-artifacts.mjs process/features/people-billing/active/request-history_01-12-26/harness`. Its real required fields differ from the SKILL.md example, so write JSON that satisfies the script: `risk-gate.json` {task, planPath, riskLevel: "high", riskClasses: ["permission, secret, or trust-boundary logic"], mustStopBeforeFinalize: true, humanApprovalRequired: true, why}; `context-snippets.json` {task, snippets[]}; `verification.json` {task, commands[], manualChecks[], result}; `review-decision.json` {task, decision: "approved"|"approved-with-concerns"|"rejected", blockingFindings, nonBlockingFindings, notes}; `adversarial-validation.json` present (high-risk packs without it only warn, but it is required here) with scenarios incl. the D10 historic-note exposure, direct-API free-text `reason`, and the 15-minute token window. Record the validator output in the EXECUTE report. Student response samples are redacted.

What This Coverage Does NOT Prove:
- Backend vitest allow-list/cutoff: proves only the pure function, the key list and constant parity; not the real SQL rows, the real bootstrap wiring, that no other route leaks request data, or that the chosen cutoff value matches the actual release moment.
- Frontend vitest: does not prove browser rendering, CSS overflow, keyboard reachability, or real API payload shape; the 1000-row size bound is synthetic.
- typecheck/lint/build/build:bundle: do not prove behavior.
- G-GUARD: proves no edits to the named guarded paths; does not prove credit/refund behavior is unchanged under the new UI (that rests on the existing smoke `requests`/refund checks, Hybrid).
- Smoke: runs on whatever DB the user confirms; does not prove production data volumes, concurrent decisions, or the student UI; the pre-cutoff case is simulated by rewriting a probe row's `reviewed_at`.
- API e2e: needs seeded demo accounts and the confirmed DB; does not prove bells under heavy data (30-item cap) or long-lived caches.
- Demo e2e: does not prove API parity beyond the shared selector.
- AC19: proves a synthetic bound and zero staff delta, not a real school with years of history (paging is a recorded residual).
- Agent-Probe rows: judgement only; not repeatable.
- Not proved anywhere: arbitrary text in `reason` posted directly through the API, a paused/archived manager's 15-minute token window, email/push notification (non-goal), a student reading pre-release notes through any path other than `lessonDecisions` (none exists: `requests` is empty for students and `GET /requests` is 403).

Gate: PASS (no FAILs, no unresolved CONCERNs; G1-G9 verified closed; execute instructions E1-E14 on record; Hybrid rows stay pending until the user confirms a local/throwaway DB)
Accepted by: n/a for PASS; recorded user decision D10 (hide pre-release review notes from students, 01-12-26) and PVL supplement cycle 1 (G1-G9 applied, `results.tsv` iteration 1).

## Autonomous Goal Block

SESSION GOAL: Request history - decided requests stay visible (staff "Recently resolved" panel + bell, teacher reviewer name, student `lessonDecisions` projection) without leaking reviewer/comment/evidence to students.
Charter + umbrella plan: N/A - single plan: process/features/people-billing/active/request-history_01-12-26/request-history_PLAN_01-12-26.md (SPEC in same folder, 19 ACs)
Autonomy: standing per feedback_autonomous_phase_execution.md - no approval pauses on reversible work; subagent delegation stays mandatory (execute-agent opus, tester sonnet); the orchestrator never edits source or runs gates itself.
Hard stop conditions / safety constraints:
- Never read or print env files; never run db:reset; never set SMOKE_ALLOW_REMOTE=1; no DB-backed gate (smoke, API e2e, db:*) until the user confirms the DB is local or throwaway.
- No edits to backend/src/routes/requests.ts, backend/src/lib/credits.ts, frontend/app/lib/scheduling.ts, backend/src/db, migrations; SCHOOL_SCHEMA_VERSION stays 3.
- Student payload allow-list only: no comment, attachmentId, reviewer identity, points, pending, slot-closure, foreign lessons; reviewNote omitted for decisions before STUDENT_VISIBLE_NOTE_SINCE (user decision D10).
- Do not close until the risk evidence pack exists (5 JSON artifacts in harness/, validator run on the directory) and the user has reviewed it.
Next phase: EXECUTE: process/features/people-billing/active/request-history_01-12-26/request-history_PLAN_01-12-26.md (Gate PASS)
Validate contract: inline in the plan (## Validate Contract), execute instructions E1-E14
Execute start: npm run typecheck | npm run test --workspace @lumina/backend | npm run test --workspace @lumina/frontend | build: npm run build; npm run build:bundle --workspace @lumina/backend | e2e: npm run e2e (confirmed DB) | probe: 390px screenshot review | high-risk pack: yes

## Supplement Log

- Cycle 1, 01-12-26 (PVL-supplement, vc-plan-agent). Addressed G1-G9 plus the minor touchpoint cleanup. G1: sentinel scans scoped to `lessonDecisions`, user id-set before/after equality, browser checks scoped, AC12 reworded. G2: USER DECISION 01-12-26 (hide pre-release notes) recorded as D10 with `STUDENT_VISIBLE_NOTE_SINCE` (duplicated constant + parity test) and tests. G3: `api/bootstrap.ts` defaults missing `lessonDecisions`, Rollback corrected. G4: StudentDashboard/useStudentWorkspace touchpoints and declined-callout branch. G5: AC7 via manager2 / custom store, seeded row noted. G6: `build:bundle --workspace @lumina/backend`. G7: AC19 vitest size bound. G8: smoke `db` handle delete, reuse `bootstrapOf`. G9: five JSON artifacts under `harness/` plus validator. Minor: `index.ts` and `fixtures.ts` removed from edit touchpoints. Validate Contract and Autonomous Goal Block untouched.

## Resume and Execution Handoff

1. Selected plan file: `process/features/people-billing/active/request-history_01-12-26/request-history_PLAN_01-12-26.md`.
2. Last completed step: Step 6 written; Steps 0-5 CODE DONE and verified on DB-free gates; Step 6 DB-backed gates DEFERRED (see ## Execution Log).
3. Validate-contract status: written 01-12-26, Gate: PASS (outer-pvl, after PVL cycle 1); follow execute instructions E1-E14.
4. Supporting context loaded: SPEC; `all-context.md`; auth, uxui, database, tests routers; `orchestration.md` High-Risk Execution Handoff; code read at `backend/src/routes/school.ts`, `notifications.ts`, `selectors.ts`, `useApprovals.ts`, `ManagerApprovals.tsx`, `StudentLessons.tsx`, `adapter.ts`.
5. Next step for a fresh agent: Step 0 (record BASE, obtain the DB confirmation, baseline gates), then Step 1. EXECUTE must pass this exact plan path. Never read env files, never run `db:reset`.

## Execution Log

EXECUTE 01-12-26 (vc-execute-agent). BASE = `e4f2a56`. Not committed.

- `STUDENT_VISIBLE_NOTE_SINCE` = `2026-12-01T09:52:55.882Z` (captured once when Step 1 was implemented; identical in `frontend/app/lib/school/types.ts` and `backend/src/lib/lesson-decisions.ts`; parity asserted in `backend/tests/contract.test.ts`; compared with `Date.parse`/`getTime`).
- Step 0: BASE verified; baseline typecheck + backend vitest (131) + frontend vitest (116) green; admin renders `ManagerWorkspace`; import zod `z.object` strips unknown keys, capture ignores the always-empty demo key. DB NOT confirmed -> DB-backed gates DEFERRED.
- Step 1 (G1 PASS): projection, school.ts wire-up (student only, `referencedUserIds` untouched), contract 18 -> 19 + parity, `lesson-decisions.test.ts`.
- Step 2 (G2 PASS): types/store/seed/bootstrap default + compat test; selectors; notifications (`decided-`, `decision-`, teacher "by <name>", `DERIVED_TARGETS`); `useApprovals.resolved`; tests `request-history`, `lesson-decisions`, `bootstrap-compat`, extended `notifications`. AC19: 1000 rows = 299,001 bytes (budget 409,600). Staff payload delta is zero by construction (`lessonDecisions` is `{}` for staff; `requests` unchanged).
- Step 3 (G3 PASS): `RequestHistoryPanel.tsx`, third section in `ManagerApprovals.tsx`, cancellation note relabelled, CSS.
- Step 4 (G4 PASS): `StudentLessons.tsx` callout + chip, threaded through `useStudentWorkspace.ts` (`lessonDecisions`) and `StudentDashboard.tsx` (`decisions` prop).
- Step 5 (G5 PASS): `TeacherLessons.tsx` "Decided by", `TeacherSlotInspectorOpen.tsx` "Closed - approved by <name>" / "Declined by <name>", AC14 notice in `TeacherCancelRequestModal.tsx`.
- Step 6: smoke additions (`requestHistoryChecks`) and API specs written; demo Playwright 27/27 PASS; full DB-free gates PASS; G-GUARD empty; risk pack in `harness/` (validator: 0 warnings, 0 failures). `npm run smoke`, API leg of `npm run e2e`, `cache-keys.spec.ts`: DEFERRED (no DB confirmation).
- Agent-probe 390px: `manager-resolved-390.png`, `student-decision-390.png` (task folder) - no overflow, readable.

Deviations (within blast radius):
- `approvals.test.ts` not edited: pending-count coverage lives in the new `request-history.test.ts`.
- AC14 "constant test" reads the modal source text (component-free) instead of a new exported constant module.
- `cancellation-refund.spec.ts` asserts newest-first via the first row after its single decision; the "second decision" ordering proof is the unit test (`request-history.test.ts`) plus the demo spec, not a second API decision.
- Demo `teacher-weekly-schedule.spec.ts` assertion "Closed - approved by manager" changed to a reviewer-name regex (the copy now names the reviewer per Step 5.1).
- Teacher-weekly API spec gained only the AC14 notice assertion (it seeds no decided closure to show a reviewer name).
- `toResolvedRow` exported from `useApprovals.ts` for unit tests.

### DB verification (05-12-26)

- Provisioned an isolated throwaway Postgres 17 cluster on `127.0.0.1:5433` (temp data dir), ran `db:migrate` + `db:seed`. `backend/.env` was never modified; `DATABASE_URL` was overridden per command, so the configured Supabase DB was never contacted.
- `npm run smoke`: PASS 18/18 domains, 1154 checks (covers the Step 6.1 `requests`/`lessonDecisions` additions, sentinel scans, cutoff and lesson-deletion checks).
- `npm run e2e:api`: PASS 50/50 twice in a row on the same (dirty) DB, 2.2m and 2.1m. The DB-backed gates are VERIFIED, not deferred.
- Root cause of the earlier API-suite failures: the backend returned no `Access-Control-Allow-Origin` for `http://localhost:3000` because `CORS_ORIGIN` was inherited from `backend/.env`. Fixed by pinning `CORS_ORIGIN`/`APP_URL` in `frontend/playwright.config.ts` (test-only env; no app behavior change).
- Residual: the risk pack still needs explicit user review before finalize (`harness/risk-gate.json` has `humanApprovalRequired: true`).
