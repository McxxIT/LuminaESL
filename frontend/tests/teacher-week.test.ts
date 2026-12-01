import { describe, expect, test } from "vitest";
import {
  buildWeek,
  buildWeekSlots,
  deriveWeek,
  formatWeekRange,
  initialScrollRow,
  shiftWeek,
  timezoneLabel,
  weekStartOf,
  type WeekCell,
} from "@/app/lib/teacherWeek";
import type { TeacherLesson, TeacherSlotClosure, TeacherSlotOpening } from "@/app/lib/types";

// Wednesday 2 Dec 2026, 10:00 local time.
const NOW = new Date(2026, 11, 2, 10, 0, 0);
const WEEK = "2026-11-30";

function lesson(overrides: Partial<TeacherLesson> & Pick<TeacherLesson, "id" | "date" | "time">): TeacherLesson {
  const [hours, minutes] = overrides.time.split(":").map(Number);
  const endMinutes = hours * 60 + minutes + 25;
  return {
    endTime: `${String(Math.floor(endMinutes / 60)).padStart(2, "0")}:${String(endMinutes % 60).padStart(2, "0")}`,
    duration: 25,
    title: "Conversation",
    focus: ["Speaking"],
    studentName: "Ava Stone",
    studentInitials: "AS",
    studentColor: "indigo",
    status: "scheduled",
    ...overrides,
  };
}

function opening(date: string, time: string): TeacherSlotOpening {
  return { id: `open-${date}-${time}`, date, time, openedAt: "2026-11-01T00:00:00.000Z" };
}

function closure(date: string, time: string, status: TeacherSlotClosure["status"]): TeacherSlotClosure {
  return { id: `close-${date}-${time}-${status}`, date, time, reason: "Doctor", status, requestedAt: "2026-11-01T00:00:00.000Z" };
}

function cell(days: { date: string; cells: WeekCell[] }[], date: string, time: string): WeekCell {
  const found = days.find((day) => day.date === date)?.cells.find((item) => item.time === time);
  if (!found) throw new Error(`no cell ${date} ${time}`);
  return found;
}

describe("teacher week model", () => {
  test("should start the week on Monday", () => {
    expect(weekStartOf("2026-12-02")).toBe(WEEK); // Wednesday
    expect(weekStartOf("2026-11-30")).toBe(WEEK); // Monday
    expect(weekStartOf("2026-12-06")).toBe(WEEK); // Sunday belongs to the week that started Monday
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
  });

  test("shiftWeek moves whole weeks and crosses month/year boundaries", () => {
    expect(shiftWeek(WEEK, 1)).toBe("2026-12-07");
    expect(shiftWeek(WEEK, -1)).toBe("2026-11-23");
    expect(shiftWeek("2026-12-28", 1)).toBe("2027-01-04");
  });

  test("formatWeekRange renders the visible week", () => {
    expect(formatWeekRange(WEEK)).toBe("30 Nov - 6 Dec 2026");
  });

  test("should build 7 days of 32 slots", () => {
    const week = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: NOW });
    expect(week.days).toHaveLength(7);
    expect(week.days.map((day) => day.date)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
    for (const day of week.days) {
      expect(day.cells).toHaveLength(32);
      expect(day.cells[0].time).toBe("08:00");
      expect(day.cells[0].endTime).toBe("08:25");
      expect(day.cells[31].time).toBe("23:30");
    }
    expect(week.days.find((day) => day.isToday)?.date).toBe("2026-12-02");
  });

  test("counts open and booked per day and totals them for the week", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [],
      openedSlots: [opening("2026-12-03", "09:00"), opening("2026-12-03", "09:30"), opening("2026-12-05", "12:00")],
      lessons: [lesson({ id: "l1", date: "2026-12-03", time: "10:00" }), lesson({ id: "l2", date: "2026-12-04", time: "10:00", status: "completed" })],
      now: NOW,
    });
    const thursday = week.days.find((day) => day.date === "2026-12-03")!;
    expect(thursday.counts).toEqual({ open: 2, booked: 1 });
    expect(week.totals).toEqual({ open: 3, booked: 2 });
    expect(week.totals.open).toBe(week.days.reduce((sum, day) => sum + day.counts.open, 0));
    expect(week.totals.booked).toBe(week.days.reduce((sum, day) => sum + day.counts.booked, 0));
  });

  test("maps every display kind", () => {
    const lessons = [
      lesson({ id: "live", date: "2026-12-02", time: "10:00", status: "live" }),
      lesson({ id: "next", date: "2026-12-02", time: "11:00" }),
      lesson({ id: "later", date: "2026-12-03", time: "11:00" }),
      lesson({ id: "done", date: "2026-12-01", time: "11:00", status: "completed" }),
    ];
    const week = buildWeek({
      weekStart: WEEK,
      closures: [closure("2026-12-04", "09:00", "pending"), closure("2026-12-04", "10:00", "approved")],
      openedSlots: [opening("2026-12-04", "11:00"), opening("2026-12-04", "09:00")],
      lessons,
      now: NOW,
    });
    expect(cell(week.days, "2026-12-02", "10:00").kind).toBe("live");
    expect(cell(week.days, "2026-12-02", "11:00").kind).toBe("next-class");
    expect(cell(week.days, "2026-12-03", "11:00").kind).toBe("booked");
    expect(cell(week.days, "2026-12-01", "11:00").kind).toBe("completed");
    expect(cell(week.days, "2026-12-04", "09:00").kind).toBe("pending");
    expect(cell(week.days, "2026-12-04", "10:00").kind).toBe("closed-approved");
    expect(cell(week.days, "2026-12-04", "11:00").kind).toBe("open");
    expect(cell(week.days, "2026-12-04", "12:00").kind).toBe("shift-off");
    expect(cell(week.days, "2026-12-03", "11:00").lesson?.id).toBe("later");
  });

  test("should derive completed kind from lesson status", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [],
      openedSlots: [],
      lessons: [lesson({ id: "done", date: "2026-12-05", time: "09:00", status: "completed" })],
      now: NOW,
    });
    const done = cell(week.days, "2026-12-05", "09:00");
    expect(done.status).toBe("booked");
    expect(done.kind).toBe("completed");
  });

  test("a scheduled lesson whose window contains now is live", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [],
      openedSlots: [],
      lessons: [lesson({ id: "now", date: "2026-12-02", time: "09:50" })],
      now: new Date(2026, 11, 2, 10, 5),
    });
    expect(cell(week.days, "2026-12-02", "09:30").kind).toBe("live");
  });

  test("should derive next-class as earliest upcoming scheduled lesson", () => {
    const lessons = [
      lesson({ id: "past", date: "2026-12-01", time: "09:00" }),
      lesson({ id: "far", date: "2027-02-01", time: "09:00" }),
      lesson({ id: "soon", date: "2026-12-04", time: "15:00" }),
      lesson({ id: "cancelled", date: "2026-12-03", time: "09:00", status: "cancelled" }),
    ];
    const week = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons, now: NOW });
    const nextCells = week.days.flatMap((day) => day.cells).filter((item) => item.kind === "next-class");
    expect(nextCells.map((item) => item.lesson?.id)).toEqual(["soon"]);
    expect(cell(week.days, "2026-12-01", "09:00").kind).toBe("booked");

    // The global next class can be outside the visible week.
    const later = buildWeek({ weekStart: "2027-02-01", closures: [], openedSlots: [], lessons, now: NOW });
    expect(later.days.flatMap((day) => day.cells).some((item) => item.kind === "next-class")).toBe(false);
  });

  test("an approved closure gets its own kind, keeps status closed and is not counted", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [closure("2026-12-04", "10:00", "approved"), closure("2026-12-04", "09:00", "pending")],
      openedSlots: [opening("2026-12-04", "09:00"), opening("2026-12-04", "10:00")],
      lessons: [],
      now: NOW,
    });
    const approved = cell(week.days, "2026-12-04", "10:00");
    expect(approved.kind).toBe("closed-approved");
    expect(approved.status).toBe("closed");
    expect(approved.closure?.status).toBe("approved");
    expect(approved.rejected).toBe(false);
    expect(cell(week.days, "2026-12-04", "09:00").kind).toBe("pending");
    expect(cell(week.days, "2026-12-04", "13:00").kind).toBe("shift-off");
    expect(week.totals).toEqual({ open: 0, booked: 0 });
  });

  test("a rejected closure leaves the slot open and flags it", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [closure("2026-12-05", "14:00", "rejected")],
      openedSlots: [opening("2026-12-05", "14:00")],
      lessons: [],
      now: NOW,
    });
    const slot = cell(week.days, "2026-12-05", "14:00");
    expect(slot.status).toBe("open");
    expect(slot.kind).toBe("open");
    expect(slot.rejected).toBe(true);
  });

  test("flags past slots against now", () => {
    const week = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: NOW });
    expect(cell(week.days, "2026-12-02", "09:30").past).toBe(true);
    expect(cell(week.days, "2026-12-02", "10:30").past).toBe(false);
    expect(cell(week.days, "2026-11-30", "23:30").past).toBe(true);
    expect(cell(week.days, "2026-12-06", "08:00").past).toBe(false);
  });

  test("a cancelled lesson does not block the slot", () => {
    const week = buildWeek({
      weekStart: WEEK,
      closures: [],
      openedSlots: [opening("2026-12-03", "13:00")],
      lessons: [lesson({ id: "c", date: "2026-12-03", time: "13:00", status: "cancelled" })],
      now: NOW,
    });
    const slot = cell(week.days, "2026-12-03", "13:00");
    expect(slot.status).toBe("open");
    expect(slot.lesson).toBeUndefined();
  });

  test("the slot composition is independent of now; only the derived kind changes", () => {
    const lessons = [lesson({ id: "x", date: "2026-12-03", time: "09:00" })];
    const base = buildWeekSlots({ weekStart: WEEK, closures: [], openedSlots: [], lessons });
    const before = deriveWeek(base, lessons, new Date(2026, 11, 3, 8, 0));
    const during = deriveWeek(base, lessons, new Date(2026, 11, 3, 9, 10));
    expect(before.days.map((day) => day.cells.map((item) => item.status))).toEqual(
      during.days.map((day) => day.cells.map((item) => item.status)),
    );
    expect(cell(before.days, "2026-12-03", "09:00").kind).toBe("next-class");
    expect(cell(during.days, "2026-12-03", "09:00").kind).toBe("live");
  });
});

describe("timezoneLabel", () => {
  test("prefers the UTC offset in brackets", () => {
    expect(timezoneLabel("Asia/Singapore (UTC+8)")).toBe("UTC+8");
    expect(timezoneLabel("America/St_Johns (UTC-3:30)")).toBe("UTC-3:30");
    expect(timezoneLabel("Europe/London (UTC)")).toBe("UTC");
    expect(timezoneLabel("Asia/Kolkata (GMT +5:30)")).toBe("UTC+5:30");
  });

  test("falls back to the IANA city, then the raw string, then Local time", () => {
    expect(timezoneLabel("America/New_York")).toBe("New York");
    expect(timezoneLabel("CET")).toBe("CET");
    expect(timezoneLabel("   ")).toBe("Local time");
    expect(timezoneLabel("")).toBe("Local time");
  });
});

describe("initialScrollRow", () => {
  const rowOf = (week: { days: { cells: WeekCell[] }[] }, time: string) => week.days[0].cells.findIndex((item) => item.time === time);

  test("today's week opens at the current-time row", () => {
    const week = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: NOW });
    expect(initialScrollRow(week, NOW)).toBe(rowOf(week, "10:00"));
    const mid = new Date(2026, 11, 2, 10, 10);
    const midWeek = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: mid });
    expect(initialScrollRow(midWeek, mid)).toBe(rowOf(midWeek, "10:00"));
    const gap = new Date(2026, 11, 2, 10, 27);
    const gapWeek = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: gap });
    expect(initialScrollRow(gapWeek, gap)).toBe(rowOf(gapWeek, "10:30"));
  });

  test("another week opens at the first non-shift-off slot", () => {
    const week = buildWeek({ weekStart: "2026-12-07", closures: [], openedSlots: [opening("2026-12-10", "14:00"), opening("2026-12-08", "09:00")], lessons: [], now: NOW });
    expect(initialScrollRow(week, NOW)).toBe(rowOf(week, "09:00"));
  });

  test("an all shift-off week, or today already over with nothing else, opens at 08:00", () => {
    const empty = buildWeek({ weekStart: "2026-12-07", closures: [], openedSlots: [], lessons: [], now: NOW });
    expect(initialScrollRow(empty, NOW)).toBe(0);
    const late = new Date(2026, 11, 2, 23, 59);
    const over = buildWeek({ weekStart: WEEK, closures: [], openedSlots: [], lessons: [], now: late });
    expect(initialScrollRow(over, late)).toBe(0);
  });
});
