import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  getSchoolSnapshot,
  pendingRequestsForUser,
  resolvedRequestsForUser,
  updateSchool,
  type SchoolData,
  type SchoolRequest,
  type SchoolUser,
} from "@/app/lib/school";
import { patch, remove, upsert } from "@/app/lib/school/repositories";
import { reviewRequest } from "@/app/lib/school/services/approvals";
import { requestLessonCancellation } from "@/app/lib/school/services/teaching";
import { toResolvedRow } from "@/app/components/manager/useApprovals";
import { bookAs } from "./helpers/fixtures";
import { dayFrom, freezeTime, freshSchool, sync, TEST_NOW } from "./helpers/school";

const TEACHER = "teacher-alex"; // manager-priya's team
const STUDENT = "student-ava";
const ADMIN = "admin-jamie";
const PRIYA = "manager-priya";
const MARCO = "manager-marco";

function user(id: string): SchoolUser {
  const found = getSchoolSnapshot().collections.users[id];
  if (!found) throw new Error(`missing user ${id}`);
  return found;
}

function fileCancellation(days: number, time = "10:00") {
  const lesson = bookAs(STUDENT, TEACHER, dayFrom(TEST_NOW, days), time);
  expect(sync(requestLessonCancellation(TEACHER, lesson.id, { reason: "Teacher unavailable", comment: "Doctor appointment" })).ok).toBe(true);
  const request = Object.values(getSchoolSnapshot().collections.requests).find((item) => item.type === "lesson-cancellation" && item.lessonId === lesson.id && item.status === "pending");
  if (!request) throw new Error("request not created");
  return { lesson, request };
}

/** Rows this test created (the demo seed has its own resolved request). */
function resolvedIds(data: SchoolData, viewer: SchoolUser, ids: string[]) {
  return resolvedRequestsForUser(data, viewer).map((request) => request.id).filter((id) => ids.includes(id));
}

beforeEach(() => {
  freezeTime();
  freshSchool();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resolvedRequestsForUser", () => {
  test("resolved selector orders by reviewedAt desc with no cutoff", () => {
    const first = fileCancellation(3, "10:00");
    const second = fileCancellation(4, "11:00");
    expect(sync(reviewRequest(PRIYA, first.request.id, "rejected", "Please keep it")).ok).toBe(true);
    vi.setSystemTime(new Date(TEST_NOW.getTime() + 60_000));
    expect(sync(reviewRequest(PRIYA, second.request.id, "approved", "")).ok).toBe(true);

    const ids = [first.request.id, second.request.id];
    expect(resolvedIds(getSchoolSnapshot(), user(PRIYA), ids)).toEqual([second.request.id, first.request.id]);
  });

  test("a year-old decision is still listed", () => {
    const { request } = fileCancellation(3);
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "")).ok).toBe(true);
    const yearAgo = new Date(TEST_NOW.getTime() - 400 * 86_400_000).toISOString();
    updateSchool((draft) => { patch(draft, "requests", request.id, { reviewedAt: yearAgo }); });
    expect(resolvedIds(getSchoolSnapshot(), user(PRIYA), [request.id])).toEqual([request.id]);
  });

  test("scope: admin and owning manager see it, another manager and non-staff do not", () => {
    const { request } = fileCancellation(3);
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "")).ok).toBe(true);
    const data = getSchoolSnapshot();
    expect(resolvedIds(data, user(ADMIN), [request.id])).toEqual([request.id]);
    expect(resolvedIds(data, user(PRIYA), [request.id])).toEqual([request.id]);
    expect(resolvedIds(data, user(MARCO), [request.id])).toEqual([]);
    expect(resolvedRequestsForUser(data, user(TEACHER))).toEqual([]);
    expect(resolvedRequestsForUser(data, user(STUDENT))).toEqual([]);
  });

  test("teacher reassigned to another manager moves the history with them", () => {
    const { request } = fileCancellation(3);
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "")).ok).toBe(true);
    updateSchool((draft) => { patch(draft, "teacherProfiles", TEACHER, { managerId: MARCO }); });
    const data = getSchoolSnapshot();
    expect(resolvedIds(data, user(PRIYA), [request.id])).toEqual([]);
    expect(resolvedIds(data, user(MARCO), [request.id])).toEqual([request.id]);
  });

  test("pending lists and counts are unchanged by decided requests", () => {
    const pendingBefore = pendingRequestsForUser(getSchoolSnapshot(), user(PRIYA)).length;
    const a = fileCancellation(3, "10:00");
    fileCancellation(4, "11:00");
    expect(pendingRequestsForUser(getSchoolSnapshot(), user(PRIYA)).length).toBe(pendingBefore + 2);
    expect(sync(reviewRequest(PRIYA, a.request.id, "approved", "")).ok).toBe(true);
    const data = getSchoolSnapshot();
    expect(pendingRequestsForUser(data, user(PRIYA)).length).toBe(pendingBefore + 1);
    expect(pendingRequestsForUser(data, user(PRIYA)).some((item) => item.id === a.request.id)).toBe(false);
  });
});

describe("resolved view rows", () => {
  test("carries reviewer, note, lesson title and status", () => {
    const { lesson, request } = fileCancellation(3);
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "We need you there")).ok).toBe(true);
    const data = getSchoolSnapshot();
    const row = toResolvedRow(data, data.collections.requests[request.id] as SchoolRequest);
    expect(row).toMatchObject({
      id: request.id,
      status: "rejected",
      reviewerName: data.collections.users[PRIYA]?.name,
      note: "We need you there",
      lessonTitle: lesson.title,
      lessonMissing: false,
      reason: "Teacher unavailable",
    });
  });

  test("missing lesson, note and reviewer fall back safely", () => {
    const { lesson, request } = fileCancellation(3);
    expect(sync(reviewRequest(PRIYA, request.id, "approved", "")).ok).toBe(true);
    updateSchool((draft) => {
      remove(draft, "lessons", lesson.id);
      patch(draft, "requests", request.id, { reviewedBy: "user-deleted" });
    });
    const data = getSchoolSnapshot();
    const row = toResolvedRow(data, data.collections.requests[request.id] as SchoolRequest);
    expect(row.lessonMissing).toBe(true);
    expect(row.lessonTitle).toBeUndefined();
    expect(row.note).toBeUndefined();
    expect(row.reviewerName).toBe("Staff member");
    // The staff row survives the lesson deletion.
    expect(resolvedIds(data, user(PRIYA), [request.id])).toEqual([request.id]);
  });

  test("no reviewedAt (imported) dates by requestedAt", () => {
    const { request } = fileCancellation(3);
    updateSchool((draft) => {
      const current = draft.collections.requests[request.id];
      if (!current) return;
      upsert(draft, "requests", { ...current, status: "approved", reviewedAt: undefined, reviewedBy: undefined });
    });
    const data = getSchoolSnapshot();
    const row = toResolvedRow(data, data.collections.requests[request.id] as SchoolRequest);
    expect(row.decidedAt).toBe(request.requestedAt);
    expect(row.decidedAt).not.toBe("");
  });
});
