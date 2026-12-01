import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { activityNotification, getSchoolSnapshot, mergeNotifications, notificationsForUser, updateSchool, type ActivityEntry, type SchoolUser } from "@/app/lib/school";
import { patch } from "@/app/lib/school/repositories";
import { reviewRequest } from "@/app/lib/school/services/approvals";
import { requestLessonCancellation } from "@/app/lib/school/services/teaching";
import { bookAs } from "./helpers/fixtures";
import { dayFrom, freezeTime, freshSchool, sync, TEST_NOW } from "./helpers/school";

type UserRole = SchoolUser["role"];

function entry(action: string): ActivityEntry {
  return { id: "a1", actorId: "admin-jamie", action, targetType: "libraryItem", targetId: "lib-1", summary: "Added an item", createdAt: "2026-03-02T09:00:00.000Z" };
}

describe("library activity notifications", () => {
  const expected: [UserRole, string][] = [
    ["admin", "Curriculum"],
    ["manager", "Curriculum"],
    ["teacher", "Lessons"],
    ["student", "Lessons"],
  ];

  for (const action of ["library.created", "library.updated", "library.archived"]) {
    test(`${action} opens Curriculum for staff and Lessons for teachers and students`, () => {
      for (const [role, nav] of expected) {
        const notification = activityNotification(entry(action), role);
        expect(notification.nav, `${action} as ${role}`).toBe(nav);
        expect(notification.category).toBe("plans");
      }
    });
  }
});

describe("decided request notifications", () => {
  const TEACHER = "teacher-alex";
  const STUDENT = "student-ava";
  const PRIYA = "manager-priya";
  const ADMIN = "admin-jamie";

  beforeEach(() => {
    freezeTime();
    freshSchool();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function file(days = 3, time = "10:00") {
    const lesson = bookAs(STUDENT, TEACHER, dayFrom(TEST_NOW, days), time);
    expect(sync(requestLessonCancellation(TEACHER, lesson.id, { reason: "Teacher unavailable", comment: "SENTINEL comment" })).ok).toBe(true);
    const request = Object.values(getSchoolSnapshot().collections.requests).find((item) => item.type === "lesson-cancellation" && item.lessonId === lesson.id);
    if (!request) throw new Error("no request");
    return request;
  }

  function decided(decision: "approved" | "rejected", by = PRIYA) {
    const request = file();
    expect(sync(reviewRequest(by, request.id, decision, "Note")).ok).toBe(true);
    return request;
  }

  function bell(userId: string) {
    const data = getSchoolSnapshot();
    return notificationsForUser(data, data.collections.users[userId]);
  }

  const priyaName = () => getSchoolSnapshot().collections.users[PRIYA]?.name ?? "";

  test("staff get a decided entry worded by you for their own decision and by name otherwise", () => {
    const request = decided("approved");
    const own = bell(PRIYA).find((item) => item.id === `decided-${request.id}`);
    expect(own).toMatchObject({ category: "approvals", nav: "Approvals", title: "Cancellation approved" });
    expect(own?.detail.endsWith("by you")).toBe(true);
    const admin = bell(ADMIN).find((item) => item.id === `decided-${request.id}`);
    expect(admin?.detail.endsWith(`by ${priyaName()}`)).toBe(true);
  });

  test("decided entries fall out of the bell after 7 days", () => {
    const request = decided("rejected");
    updateSchool((draft) => { patch(draft, "requests", request.id, { reviewedAt: new Date(TEST_NOW.getTime() - 8 * 86_400_000).toISOString() }); });
    expect(bell(PRIYA).some((item) => item.id === `decided-${request.id}`)).toBe(false);
  });

  test("decided bell entry dedupes against the activity feed row", () => {
    const request = decided("approved");
    const feed = [activityNotification({ id: "feed-1", actorId: PRIYA, action: "request.approved", targetType: "request", targetId: request.id, summary: "Approved", createdAt: TEST_NOW.toISOString() }, "manager")];
    const merged = mergeNotifications(bell(PRIYA), feed);
    expect(merged.some((item) => item.id === "act-feed-1")).toBe(false);
    expect(merged.some((item) => item.id === `decided-${request.id}`)).toBe(true);
  });

  test("students get a decision entry once decided, never for a pending request", () => {
    const request = file(4, "11:00");
    expect(bell(STUDENT).some((item) => item.id.includes(request.id))).toBe(false);
    expect(sync(reviewRequest(PRIYA, request.id, "rejected", "")).ok).toBe(true);
    const entry = bell(STUDENT).find((item) => item.id === `decision-${request.id}`);
    expect(entry).toMatchObject({ title: "Cancellation declined", nav: "Lessons" });
    expect(entry?.detail).not.toContain(priyaName());
    expect(entry?.detail).not.toContain("SENTINEL");
    expect(bell(STUDENT).some((item) => item.id.startsWith("cancelled-"))).toBe(false);
  });

  test("teacher reviewed entry names the reviewer", () => {
    const request = decided("approved");
    const entry = bell(TEACHER).find((item) => item.id === `reviewed-${request.id}`);
    expect(entry?.detail).toContain(`by ${priyaName()}`);
  });
});
