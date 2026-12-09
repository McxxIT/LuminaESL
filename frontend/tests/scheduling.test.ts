import { describe, expect, test } from "vitest";
import { countdownParts, hasLessonEnded, hasLessonStarted, lessonPhase, needsLessonReport, nextUpcomingLesson, upcomingLessons } from "@/app/lib/scheduling";

type Row = { id: string; date: string; time: string; endTime: string; status: string };

function lesson(overrides: Partial<Row> & Pick<Row, "id" | "date" | "time">): Row {
  const [hours, minutes] = overrides.time.split(":").map(Number);
  const end = hours * 60 + minutes + 25;
  return {
    endTime: `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`,
    status: "scheduled",
    ...overrides,
  };
}

describe("countdownParts", () => {
  test("splits milliseconds into hours, minutes, and seconds", () => {
    expect(countdownParts(3_723_000)).toEqual({ hours: 1, minutes: 2, seconds: 3, totalSeconds: 3723 });
  });

  test("rounds partial seconds up and never goes negative", () => {
    expect(countdownParts(999)).toMatchObject({ hours: 0, minutes: 0, seconds: 1, totalSeconds: 1 });
    expect(countdownParts(-5_000)).toMatchObject({ hours: 0, minutes: 0, seconds: 0, totalSeconds: 0 });
  });
});

describe("nextUpcomingLesson", () => {
  const now = new Date(2026, 11, 2, 10, 0, 0);

  test("picks the earliest scheduled lesson that has not ended", () => {
    const lessons = [
      lesson({ id: "later", date: "2026-12-02", time: "11:00" }),
      lesson({ id: "next", date: "2026-12-02", time: "10:10" }),
      lesson({ id: "done", date: "2026-12-02", time: "09:30" }),
      lesson({ id: "cancelled", date: "2026-12-02", time: "10:05", status: "cancelled" }),
    ];
    expect(nextUpcomingLesson(lessons, now)?.id).toBe("next");
  });

  test("keeps a live lesson first and ignores lessons that already ended", () => {
    const lessons = [
      lesson({ id: "live", date: "2026-12-02", time: "09:50", status: "live" }),
      lesson({ id: "later", date: "2026-12-03", time: "08:00" }),
    ];
    expect(nextUpcomingLesson(lessons, now)?.id).toBe("live");
    expect(nextUpcomingLesson([lesson({ id: "past", date: "2026-12-02", time: "09:00" })], now)).toBeUndefined();
  });
});

describe("upcomingLessons", () => {
  const now = new Date(2026, 11, 2, 10, 0, 0);

  test("sorts chronologically and keeps lessons that have not ended", () => {
    const lessons = [
      lesson({ id: "later", date: "2026-12-03", time: "08:00" }),
      lesson({ id: "next", date: "2026-12-02", time: "10:10" }),
      lesson({ id: "live", date: "2026-12-02", time: "09:50", status: "live" }),
      lesson({ id: "upcoming-view", date: "2026-12-04", time: "12:00", status: "upcoming" }),
    ];
    expect(upcomingLessons(lessons, now).map((item) => item.id)).toEqual(["live", "next", "later", "upcoming-view"]);
  });

  test("drops lessons that have ended, completed, or been cancelled", () => {
    const lessons = [
      lesson({ id: "ended", date: "2026-12-02", time: "09:00" }),
      lesson({ id: "completed", date: "2026-12-02", time: "10:30", status: "completed" }),
      lesson({ id: "cancelled", date: "2026-12-03", time: "08:00", status: "cancelled" }),
      lesson({ id: "kept", date: "2026-12-02", time: "10:10" }),
    ];
    expect(upcomingLessons(lessons, now).map((item) => item.id)).toEqual(["kept"]);
  });
});

describe("hasLessonEnded", () => {
  const now = new Date(2026, 11, 2, 10, 40, 0);

  test("is false until the end time and true once it has passed", () => {
    const upcoming = lesson({ id: "later", date: "2026-12-02", time: "10:20" });
    expect(hasLessonEnded(upcoming, now)).toBe(false);
    expect(hasLessonEnded(upcoming, new Date(2026, 11, 2, 10, 45, 0))).toBe(true);
    expect(hasLessonEnded(lesson({ id: "past", date: "2026-12-01", time: "09:00" }), now)).toBe(true);
  });
});

describe("needsLessonReport", () => {
  const now = new Date(2026, 11, 2, 10, 40, 0);

  test("flags only scheduled or live lessons that have already ended", () => {
    expect(needsLessonReport(lesson({ id: "ended", date: "2026-12-02", time: "10:00" }), now)).toBe(true);
    expect(needsLessonReport(lesson({ id: "ended-live", date: "2026-12-02", time: "10:00", status: "live" }), now)).toBe(true);
    expect(needsLessonReport(lesson({ id: "later", date: "2026-12-02", time: "11:00" }), now)).toBe(false);
    expect(needsLessonReport(lesson({ id: "done", date: "2026-12-02", time: "10:00", status: "completed" }), now)).toBe(false);
    expect(needsLessonReport(lesson({ id: "cancelled", date: "2026-12-02", time: "10:00", status: "cancelled" }), now)).toBe(false);
  });
});

describe("lessonPhase", () => {
  const now = (hours: number, minutes: number) => new Date(2026, 11, 2, hours, minutes, 0);
  const session = { date: "2026-12-02", time: "10:10", endTime: "10:35" };

  test("moves from waiting to open to live to ended", () => {
    expect(lessonPhase(session, now(10, 0))).toBe("waiting");
    expect(lessonPhase(session, now(10, 6))).toBe("open");
    expect(lessonPhase(session, now(10, 12))).toBe("live");
    expect(lessonPhase(session, now(10, 36))).toBe("ended");
  });
});

describe("hasLessonStarted", () => {
  const session = { date: "2026-12-02", time: "10:10" };

  test("is false before the start and true at or after it", () => {
    expect(hasLessonStarted(session, new Date(2026, 11, 2, 10, 9, 59))).toBe(false);
    expect(hasLessonStarted(session, new Date(2026, 11, 2, 10, 10, 0))).toBe(true);
    expect(hasLessonStarted(session, new Date(2026, 11, 2, 11, 30, 0))).toBe(true);
  });
});
