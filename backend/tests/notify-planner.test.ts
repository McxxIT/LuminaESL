import { describe, expect, it } from "vitest";
import { DEFAULT_PREFERENCES } from "../src/lib/preferences";
import {
  planNotifications,
  type PlannerInput,
  type PlannerLesson,
  type PlannerUser,
} from "../src/lib/notification-planner";

const TIME_ZONE = "Asia/Singapore";

const teacher: PlannerUser = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Alex Johnson",
  email: "teacher@lumina.school",
  role: "teacher",
  status: "active",
  preferences: { ...DEFAULT_PREFERENCES },
};

const student: PlannerUser = {
  id: "22222222-2222-2222-2222-222222222222",
  name: "Mia Chen",
  email: "student@lumina.school",
  role: "student",
  status: "active",
  preferences: { ...DEFAULT_PREFERENCES },
};

function lesson(overrides: Partial<PlannerLesson> = {}): PlannerLesson {
  return {
    id: "33333333-3333-3333-3333-333333333333",
    teacherId: teacher.id,
    studentId: student.id,
    date: "2026-12-16",
    time: "08:00",
    endTime: "08:25",
    title: "Business English",
    status: "scheduled",
    meetingUrl: "https://meet.example.com/lesson",
    createdAt: new Date("2026-12-01T00:00:00.000Z"),
    ...overrides,
  };
}

function input(overrides: Partial<PlannerInput> = {}): PlannerInput {
  return {
    now: new Date("2026-12-15T00:00:00.000Z"), // Tuesday 08:00 in Singapore
    timeZone: TIME_ZONE,
    users: [teacher, student],
    lessons: [lesson()],
    absences: [],
    ratings: [],
    creditsByStudent: { [student.id]: 8 },
    deliveries: [],
    ...overrides,
  };
}

describe("planNotifications reminders", () => {
  it("plans a 24-hour reminder for both participants in the window", () => {
    const planned = planNotifications(input());
    const reminders = planned.filter((item) => item.kind === "lesson_reminder_24h");
    expect(reminders.map((item) => item.userId).sort()).toEqual(
      [teacher.id, student.id].sort(),
    );
    expect(reminders[0]?.lesson?.meetingUrl).toBe(
      "https://meet.example.com/lesson",
    );
  });

  it("sends the 1-hour reminder only after a 24-hour delivery was recorded", () => {
    const oneHour = lesson({
      id: "44444444-4444-4444-4444-444444444444",
      date: "2026-12-15",
      time: "09:00",
      endTime: "09:25",
    });
    const target = {
      userId: student.id,
      kind: "lesson_reminder_24h",
      targetKey: oneHour.id,
      sentAt: new Date("2026-12-14T00:00:00.000Z"),
    };

    const without = planNotifications(input({ lessons: [oneHour] }));
    expect(without.filter((item) => item.kind === "lesson_reminder_1h")).toEqual([]);

    const withDelivery = planNotifications(
      input({ lessons: [oneHour], deliveries: [target] }),
    );
    const reminders = withDelivery.filter(
      (item) => item.kind === "lesson_reminder_1h",
    );
    expect(reminders.map((item) => item.userId)).toEqual([student.id]);
  });

  it("honors email and per-kind opt-outs, and ignores inactive users", () => {
    const off = planNotifications(
      input({
        users: [
          { ...teacher, status: "paused" },
          { ...student, preferences: { ...student.preferences, lessonReminders: false } },
        ],
      }),
    );
    expect(off.filter((item) => item.kind === "lesson_reminder_24h")).toEqual([]);

    const noEmail = planNotifications(
      input({
        users: [
          { ...teacher, preferences: { ...teacher.preferences, emailNotifications: false } },
          student,
        ],
      }),
    );
    expect(noEmail.filter((item) => item.kind === "lesson_reminder_24h")).toHaveLength(
      1,
    );
  });

  it("does not plan a reminder that was already delivered", () => {
    const target = lesson();
    const planned = planNotifications(
      input({
        deliveries: [
          {
            userId: student.id,
            kind: "lesson_reminder_24h",
            targetKey: target.id,
            sentAt: new Date("2026-12-15T00:00:00.000Z"),
          },
        ],
      }),
    );
    expect(
      planned.some(
        (item) => item.kind === "lesson_reminder_24h" && item.userId === student.id,
      ),
    ).toBe(false);
  });

  it("resolves wall-clock lessons in the job timezone, not the server zone", () => {
    const planned = planNotifications(
      input({ lessons: [lesson({ date: "2026-12-16", time: "09:00" })] }),
    );
    // 09:00 in Singapore is 25 hours after 08:00 local; the inclusive window
    // still holds, while a UTC reading would be 33 hours away.
    expect(planned.filter((item) => item.kind === "lesson_reminder_24h")).toHaveLength(
      2,
    );
  });
});

describe("planNotifications new booking", () => {
  it("notifies the teacher for a lesson created in the last 24 hours", () => {
    const planned = planNotifications(
      input({
        lessons: [lesson({ createdAt: new Date("2026-12-14T12:00:00.000Z") })],
      }),
    );
    const alerts = planned.filter((item) => item.kind === "new_booking");
    expect(alerts.map((item) => item.userId)).toEqual([teacher.id]);
  });

  it("does not notify for an older booking or a cancelled lesson", () => {
    const old = planNotifications(
      input({
        lessons: [lesson({ createdAt: new Date("2026-12-01T00:00:00.000Z") })],
      }),
    );
    expect(old.filter((item) => item.kind === "new_booking")).toEqual([]);

    const cancelled = planNotifications(
      input({
        lessons: [
          lesson({
            status: "cancelled",
            createdAt: new Date("2026-12-14T12:00:00.000Z"),
          }),
        ],
      }),
    );
    expect(cancelled.filter((item) => item.kind === "new_booking")).toEqual([]);
  });
});

describe("planNotifications weekly summary", () => {
  const monday = new Date("2026-12-14T00:00:00.000Z"); // Monday 08:00 in Singapore

  it("plans one Monday email per opted-in participant with role-specific counts", () => {
    const planned = planNotifications(
      input({
        now: monday,
        lessons: [
          lesson({
            id: "55555555-5555-5555-5555-555555555555",
            date: "2026-12-09",
            time: "10:00",
            status: "completed",
          }),
          lesson({
            id: "66666666-6666-6666-6666-666666666666",
            date: "2026-12-16",
            time: "10:00",
            status: "scheduled",
          }),
        ],
        absences: [
          { teacherId: teacher.id, reportedAt: new Date("2026-12-10T00:00:00.000Z") },
        ],
        ratings: [
          { teacherId: teacher.id, score: 5, createdAt: new Date("2026-12-11T00:00:00.000Z") },
          { teacherId: teacher.id, score: 4, createdAt: new Date("2026-12-12T00:00:00.000Z") },
        ],
      }),
    );

    const weekly = planned.filter((item) => item.kind === "weekly_summary");
    expect(weekly).toHaveLength(2);
    expect(weekly.every((item) => item.targetKey === "weekly:2026-12-14")).toBe(true);

    const studentSummary = weekly.find((item) => item.userId === student.id)?.weekly;
    expect(studentSummary).toMatchObject({
      role: "student",
      completed: 1,
      upcoming: 1,
      creditsLeft: 8,
    });

    const teacherSummary = weekly.find((item) => item.userId === teacher.id)?.weekly;
    expect(teacherSummary).toMatchObject({
      role: "teacher",
      completed: 1,
      absences: 1,
      averageRating: 4.5,
    });
  });

  it("stays quiet on other weekdays and within six days of the last summary", () => {
    const tuesday = planNotifications(input({ now: new Date("2026-12-15T00:00:00.000Z") }));
    expect(tuesday.filter((item) => item.kind === "weekly_summary")).toEqual([]);

    const recent = planNotifications(
      input({
        now: monday,
        deliveries: [
          {
            userId: student.id,
            kind: "weekly_summary",
            targetKey: "weekly:2026-12-08",
            sentAt: new Date("2026-12-10T00:00:00.000Z"),
          },
        ],
      }),
    );
    expect(
      recent.filter(
        (item) => item.kind === "weekly_summary" && item.userId === student.id,
      ),
    ).toEqual([]);
  });
});
