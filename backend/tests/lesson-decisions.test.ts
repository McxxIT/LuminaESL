import { describe, expect, it } from "vitest";
import {
  STUDENT_VISIBLE_NOTE_SINCE,
  studentLessonDecisions,
  type LessonDecisionSourceRow,
} from "../src/lib/lesson-decisions";

/**
 * The student `lessonDecisions` projection is an allow-list. These tests are DB-free:
 * they feed full request rows (with sentinel values in every sensitive column) and check
 * that only the named fields come out.
 */

const CUTOFF = Date.parse(STUDENT_VISIBLE_NOTE_SINCE);
const HOUR = 60 * 60 * 1000;

const SENTINEL_COMMENT = "SENTINEL-TEACHER-COMMENT";
const SENTINEL_ATTACHMENT = "SENTINEL-ATTACHMENT-ID";
const SENTINEL_REVIEWER = "SENTINEL-REVIEWER-ID";
const SENTINEL_REQUESTER = "SENTINEL-REQUESTER-ID";
const SENTINEL_TEACHER = "SENTINEL-TEACHER-ID";

/** A full DB-shaped request row, including every column the projection must ignore. */
type FullRow = LessonDecisionSourceRow & {
  teacherId: string;
  date: string | null;
  time: string | null;
  comment: string | null;
  attachmentId: string | null;
  requestedBy: string;
  reviewedBy: string | null;
  reviewerName?: string;
  reviewerEmail?: string;
  points?: number;
};

function row(overrides: Partial<FullRow> = {}): FullRow {
  return {
    id: "req-1",
    type: "lesson-cancellation",
    teacherId: SENTINEL_TEACHER,
    date: null,
    time: null,
    lessonId: "lesson-own",
    reason: "Teacher illness",
    comment: SENTINEL_COMMENT,
    attachmentId: SENTINEL_ATTACHMENT,
    status: "approved",
    requestedAt: new Date(CUTOFF + 1 * HOUR),
    requestedBy: SENTINEL_REQUESTER,
    reviewedBy: SENTINEL_REVIEWER,
    reviewedAt: new Date(CUTOFF + 2 * HOUR),
    reviewNote: "We moved your lesson.",
    reviewerName: "SENTINEL-REVIEWER-NAME",
    reviewerEmail: "sentinel-reviewer@example.com",
    points: 987654,
    ...overrides,
  };
}

const visible = new Set(["lesson-own", "lesson-own-2"]);

describe("studentLessonDecisions", () => {
  it("student projection excludes pending, slot-closure, foreign lessons, null lessonId", () => {
    const rows: FullRow[] = [
      row({ id: "pending", status: "pending" }),
      row({ id: "closure", type: "slot-closure", lessonId: null, date: "2026-12-02", time: "10:00" }),
      row({ id: "closure-with-lesson", type: "slot-closure" }),
      row({ id: "foreign", lessonId: "lesson-other-student" }),
      row({ id: "null-lesson", lessonId: null }),
      row({ id: "empty-lesson", lessonId: "" }),
      row({ id: "approved" }),
      row({ id: "rejected", status: "rejected", lessonId: "lesson-own-2" }),
    ];
    const result = studentLessonDecisions(rows, visible);
    expect(result.map((decision) => decision.id).sort()).toEqual(["approved", "rejected"]);
  });

  it("never treats an unknown status as decided", () => {
    const odd = row({ id: "odd", status: "withdrawn" as unknown as "pending" });
    expect(studentLessonDecisions([odd], visible)).toEqual([]);
  });

  it("student projection output has no reviewer, comment, attachment or points field", () => {
    const result = studentLessonDecisions(
      [row(), row({ id: "req-2", status: "rejected", lessonId: "lesson-own-2" })],
      visible,
    );
    for (const decision of result) {
      expect(Object.keys(decision).sort()).toEqual(
        ["decidedAt", "id", "lessonId", "reason", "reviewNote", "status"],
      );
    }
    const json = JSON.stringify(result);
    for (const sentinel of [
      SENTINEL_COMMENT,
      SENTINEL_ATTACHMENT,
      SENTINEL_REVIEWER,
      SENTINEL_REQUESTER,
      SENTINEL_TEACHER,
      "SENTINEL-REVIEWER-NAME",
      "sentinel-reviewer@example.com",
      "987654",
    ]) {
      expect(json).not.toContain(sentinel);
    }
    for (const key of ["comment", "attachmentId", "reviewedBy", "requestedBy", "teacherId", "points"]) {
      expect(json).not.toContain(`"${key}"`);
    }
  });

  it("builds a fresh object (no prototype or row reference leaks)", () => {
    const source = row();
    const [decision] = studentLessonDecisions([source], visible);
    expect(decision).not.toBe(source);
    expect(decision).toEqual({
      id: "req-1",
      lessonId: "lesson-own",
      status: "approved",
      decidedAt: new Date(CUTOFF + 2 * HOUR).toISOString(),
      reason: "Teacher illness",
      reviewNote: "We moved your lesson.",
    });
  });

  it("falls back to requestedAt when reviewedAt is missing", () => {
    const requestedAt = new Date(CUTOFF - 3 * HOUR);
    const [decision] = studentLessonDecisions(
      [row({ reviewedAt: null, requestedAt })],
      visible,
    );
    expect(decision?.decidedAt).toBe(requestedAt.toISOString());
  });

  it("omits an empty review note", () => {
    const [empty] = studentLessonDecisions([row({ reviewNote: "" })], visible);
    const [blank] = studentLessonDecisions([row({ reviewNote: "   " })], visible);
    const [missing] = studentLessonDecisions([row({ reviewNote: null })], visible);
    for (const decision of [empty, blank, missing]) {
      expect(decision).toBeDefined();
      expect(decision && "reviewNote" in decision).toBe(false);
    }
  });

  it("reviewNote omitted before STUDENT_VISIBLE_NOTE_SINCE or when reviewedAt is null, kept at and after", () => {
    const before = row({ id: "before", reviewedAt: new Date(CUTOFF - 1) });
    const at = row({ id: "at", reviewedAt: new Date(CUTOFF) });
    const after = row({ id: "after", reviewedAt: new Date(CUTOFF + HOUR) });
    const nullReviewed = row({ id: "null", reviewedAt: null });
    const result = studentLessonDecisions([before, at, after, nullReviewed], visible);
    const byId = new Map(result.map((decision) => [decision.id, decision]));

    expect(byId.get("before")?.reviewNote).toBeUndefined();
    expect(byId.get("null")?.reviewNote).toBeUndefined();
    expect(byId.get("at")?.reviewNote).toBe("We moved your lesson.");
    expect(byId.get("after")?.reviewNote).toBe("We moved your lesson.");

    // Outcome, date and reason still ship for old decisions.
    const old = byId.get("before");
    expect(old?.status).toBe("approved");
    expect(old?.reason).toBe("Teacher illness");
    expect(old?.decidedAt).toBe(new Date(CUTOFF - 1).toISOString());
  });
});
