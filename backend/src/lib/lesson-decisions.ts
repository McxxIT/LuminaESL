/**
 * Student-facing projection of decided lesson-cancellation requests.
 *
 * Students never receive the `requests` collection (it carries the teacher's free-text
 * comment, evidence attachment and reviewer identity). This module builds the narrow
 * `lessonDecisions` bootstrap collection instead: an allow-list of named fields only.
 */

/**
 * Decisions reviewed before this instant never expose `reviewNote` to students: those notes
 * were written under the "Note to teacher" label. Mirrors `STUDENT_VISIBLE_NOTE_SINCE` in
 * `frontend/app/lib/school/types.ts` (parity is asserted in `tests/contract.test.ts`).
 */
export const STUDENT_VISIBLE_NOTE_SINCE = "2026-12-01T09:52:55.882Z";

const NOTE_CUTOFF_MS = Date.parse(STUDENT_VISIBLE_NOTE_SINCE);

/** The minimal request row shape this projection reads. */
export type LessonDecisionSourceRow = {
  id: string;
  type: "slot-closure" | "lesson-cancellation";
  lessonId: string | null;
  status: "pending" | "approved" | "rejected";
  reason: string;
  requestedAt: Date;
  reviewedAt: Date | null;
  reviewNote: string | null;
};

/** Mirrors `LessonDecision` in `frontend/app/lib/school/types.ts`. */
export type LessonDecisionRecord = {
  id: string;
  lessonId: string;
  status: "approved" | "rejected";
  decidedAt: string;
  reason: string;
  reviewNote?: string;
};

/** True when a note reviewed at `reviewedAt` may be shown to a student. */
export function noteVisibleToStudent(reviewedAt: Date | null): boolean {
  if (!reviewedAt) return false;
  const time = reviewedAt.getTime();
  return Number.isFinite(time) && time >= NOTE_CUTOFF_MS;
}

/**
 * Builds the student's decision records: resolved lesson-cancellations on lessons the
 * student can see. Every output object is built from named fields; a row is never spread,
 * and comment, attachment, requester and reviewer fields are never read.
 */
export function studentLessonDecisions(
  rows: readonly LessonDecisionSourceRow[],
  visibleLessonIds: ReadonlySet<string>,
): LessonDecisionRecord[] {
  const decisions: LessonDecisionRecord[] = [];
  for (const row of rows) {
    if (row.type !== "lesson-cancellation") continue;
    const status = row.status;
    if (status !== "approved" && status !== "rejected") continue;
    const lessonId = row.lessonId;
    if (!lessonId || !visibleLessonIds.has(lessonId)) continue;

    const decision: LessonDecisionRecord = {
      id: row.id,
      lessonId,
      status: status === "approved" ? "approved" : "rejected",
      decidedAt: (row.reviewedAt ?? row.requestedAt).toISOString(),
      reason: row.reason,
    };
    const note = row.reviewNote?.trim();
    if (note && noteVisibleToStudent(row.reviewedAt)) {
      decision.reviewNote = row.reviewNote ?? undefined;
    }
    decisions.push(decision);
  }
  return decisions;
}
