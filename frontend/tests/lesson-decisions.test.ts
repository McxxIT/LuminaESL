import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  cancellationDecisionsForStudent,
  getSchoolSnapshot,
  STUDENT_VISIBLE_NOTE_SINCE,
  updateSchool,
  type LessonDecision,
} from "@/app/lib/school";
import { patch, upsert } from "@/app/lib/school/repositories";
import { reviewRequest } from "@/app/lib/school/services/approvals";
import { requestLessonCancellation } from "@/app/lib/school/services/teaching";
import { bookAs } from "./helpers/fixtures";
import { dayFrom, freezeTime, freshSchool, sync } from "./helpers/school";

const TEACHER = "teacher-alex";
const STUDENT = "student-ava";
const OTHER_STUDENT = "student-mia";
const PRIYA = "manager-priya";
const SENTINEL_COMMENT = "SENTINEL-COMMENT-never-for-students";

const CUTOFF = Date.parse(STUDENT_VISIBLE_NOTE_SINCE);
/**
 * After the note cutoff, so a decision made "now" keeps its note. Anchored to
 * the later of the cutoff and the real clock: a fixed date would drift into the
 * past and every booking in this file would be rejected as a past slot.
 */
const AFTER_CUTOFF = new Date(Math.max(CUTOFF, Date.now()) + 2 * 86_400_000);

function file(studentId = STUDENT, days = 3, time = "10:00") {
  const lesson = bookAs(studentId, TEACHER, dayFrom(AFTER_CUTOFF, days), time);
  expect(sync(requestLessonCancellation(TEACHER, lesson.id, { reason: "Teacher unavailable", comment: SENTINEL_COMMENT })).ok).toBe(true);
  const request = Object.values(getSchoolSnapshot().collections.requests).find((item) => item.type === "lesson-cancellation" && item.lessonId === lesson.id && item.status === "pending");
  if (!request) throw new Error("request not created");
  return { lesson, request };
}

function decisionsFor(studentId: string, ids: string[]) {
  return cancellationDecisionsForStudent(getSchoolSnapshot(), studentId).filter((decision) => ids.includes(decision.id));
}

beforeEach(() => {
  freezeTime(AFTER_CUTOFF);
  freshSchool(AFTER_CUTOFF);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("cancellationDecisionsForStudent (demo derivation)", () => {
  test("pending requests are invisible; a decision appears for the lesson's student only", () => {
    const { request } = file();
    expect(decisionsFor(STUDENT, [request.id])).toEqual([]);
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "Please teach it")).ok).toBe(true);
    expect(decisionsFor(STUDENT, [request.id])).toHaveLength(1);
    expect(decisionsFor(OTHER_STUDENT, [request.id])).toEqual([]);
  });

  test("no identity fields and the teacher comment is never surfaced", () => {
    const { request } = file();
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "We will rebook you")).ok).toBe(true);
    const [decision] = decisionsFor(STUDENT, [request.id]);
    expect(Object.keys(decision ?? {}).sort()).toEqual(["decidedAt", "id", "lessonId", "reason", "reviewNote", "status"]);
    const json = JSON.stringify(cancellationDecisionsForStudent(getSchoolSnapshot(), STUDENT));
    expect(json).not.toContain(SENTINEL_COMMENT);
    expect(json).not.toContain(PRIYA);
    expect(json).not.toContain('"reviewedBy"');
    expect(json).not.toContain('"attachmentId"');
    expect(json).not.toContain('"comment"');
  });

  test("reject -> re-file -> approve on the same lesson lists both, newest first", () => {
    const { lesson, request } = file();
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "")).ok).toBe(true);
    vi.setSystemTime(new Date(AFTER_CUTOFF.getTime() + 60_000));
    expect(sync(requestLessonCancellation(TEACHER, lesson.id, { reason: "Technical issue", comment: "Laptop broke down" })).ok).toBe(true);
    const second = Object.values(getSchoolSnapshot().collections.requests).find((item) => item.type === "lesson-cancellation" && item.lessonId === lesson.id && item.status === "pending");
    if (!second) throw new Error("second request not created");
    vi.setSystemTime(new Date(AFTER_CUTOFF.getTime() + 120_000));
    expect(sync(reviewRequest(PRIYA, second.id, "approved", "")).ok).toBe(true);
    const decisions = decisionsFor(STUDENT, [request.id, second.id]);
    expect(decisions.map((decision) => decision.status)).toEqual(["approved", "rejected"]);
  });

  test("API collection wins over the derivation and is scoped to the student's lessons", () => {
    const { lesson, request } = file();
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "")).ok).toBe(true);
    const fromApi: LessonDecision = { id: request.id, lessonId: lesson.id, status: "rejected", decidedAt: new Date().toISOString(), reason: "From API" };
    updateSchool((draft) => { draft.collections.lessonDecisions[request.id] = fromApi; });
    const decisions = decisionsFor(STUDENT, [request.id]);
    expect(decisions).toEqual([fromApi]);
    expect(decisionsFor(OTHER_STUDENT, [request.id])).toEqual([]);
  });

  test("demo derivation equals API lessonDecisions shape", () => {
    const { lesson, request } = file();
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "See you next week")).ok).toBe(true);
    const derived = decisionsFor(STUDENT, [request.id]);
    const stored = getSchoolSnapshot().collections.requests[request.id];
    // What the backend projection builds from the same row.
    const apiShaped: LessonDecision = {
      id: request.id,
      lessonId: lesson.id,
      status: "approved",
      decidedAt: stored?.reviewedAt ?? "",
      reason: "Teacher unavailable",
      reviewNote: "See you next week",
    };
    expect(derived).toEqual([apiShaped]);
    updateSchool((draft) => {
      draft.collections.requests = {};
      draft.collections.lessonDecisions = { [apiShaped.id]: apiShaped };
    });
    expect(decisionsFor(STUDENT, [request.id])).toEqual(derived);
  });
});

describe("STUDENT_VISIBLE_NOTE_SINCE in the demo derivation", () => {
  function decideAt(reviewedAt: string | undefined) {
    const { request } = file();
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "School note")).ok).toBe(true);
    updateSchool((draft) => { patch(draft, "requests", request.id, { reviewedAt }); });
    const [decision] = decisionsFor(STUDENT, [request.id]);
    if (!decision) throw new Error("decision missing");
    return decision;
  }

  test("reviewNote omitted before the cutoff or with null reviewedAt, kept at and after", () => {
    expect(decideAt(new Date(CUTOFF - 1).toISOString()).reviewNote).toBeUndefined();
    expect(decideAt(undefined).reviewNote).toBeUndefined();
    expect(decideAt(new Date(CUTOFF).toISOString()).reviewNote).toBe("School note");
    expect(decideAt(new Date(CUTOFF + 1000).toISOString()).reviewNote).toBe("School note");
  });

  test("old decisions still show outcome, date and reason", () => {
    const before = new Date(CUTOFF - 86_400_000).toISOString();
    const decision = decideAt(before);
    expect(decision.status).toBe("approved");
    expect(decision.decidedAt).toBe(before);
    expect(decision.reason).toBe("Teacher unavailable");
  });

  test("the demo seed's resolved cancellation is pre-cutoff, so it shows no note", () => {
    // The seed decision is ~5 days before the real "now" used when it was built at module load.
    const seeded = Object.values(getSchoolSnapshot().collections.requests).find((item) => item.id === "request-cancel-teacher-lesson-18");
    if (seeded) {
      updateSchool((draft) => { upsert(draft, "requests", { ...seeded, reviewNote: "Old note", reviewedAt: new Date(CUTOFF - 5 * 86_400_000).toISOString() }); });
      const all = cancellationDecisionsForStudent(getSchoolSnapshot(), getSchoolSnapshot().collections.lessons["teacher-lesson-18"]?.studentId ?? "");
      expect(all.find((decision) => decision.id === seeded.id)?.reviewNote).toBeUndefined();
    }
  });
});

describe("AC19 payload size bound", () => {
  test("1000 serialised LessonDecision rows stay under the byte budget", () => {
    const BUDGET_BYTES = 400 * 1024;
    const rows: Record<string, LessonDecision> = {};
    for (let index = 0; index < 1000; index += 1) {
      const id = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
      rows[id] = {
        id,
        lessonId: `11111111-1111-4111-8111-${String(index).padStart(12, "0")}`,
        status: index % 2 ? "approved" : "rejected",
        decidedAt: new Date(CUTOFF + index * 60_000).toISOString(),
        reason: "Student requested a change",
        reviewNote: "We moved your lesson to next week at the same time.",
      };
    }
    const bytes = new TextEncoder().encode(JSON.stringify(rows)).length;
    console.info(`AC19: 1000 lessonDecisions rows serialise to ${bytes} bytes (budget ${BUDGET_BYTES}).`);
    expect(bytes).toBeLessThan(BUDGET_BYTES);
  });
});

describe("AC14 privacy notice", () => {
  test("the teacher cancellation modal states who sees the reason and the comment", () => {
    const source = readFileSync(fileURLToPath(new URL("../app/components/teacher/TeacherCancelRequestModal.tsx", import.meta.url)), "utf8");
    expect(source).toContain('className="teacher-cancel-privacy-note');
    expect(source).toContain("The reason you pick is shown to the student and family once the school decides. Your comment stays with the school.");
  });
});
