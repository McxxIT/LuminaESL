import { buildDaySlots, isSlotInPast, slotStartDate, type DaySlot, type DaySlotStatus } from "./scheduling";
import { parseISODate, toISODate } from "./student";
import type { TeacherLesson, TeacherSlotClosure, TeacherSlotOpening } from "./types";

/**
 * Pure week model for the teacher "Booking slots" grid. It composes the shared, unmodified
 * `buildDaySlots` seven times (Monday first). The slot composition does not depend on the clock;
 * `deriveWeek` adds the time-dependent fields (past, live, next class) in a cheap second pass.
 */

export type WeekCellKind = "open" | "booked" | "next-class" | "live" | "completed" | "pending" | "shift-off" | "closed-approved";

export type WeekCell = {
  date: string;
  time: string;
  endTime: string;
  status: DaySlotStatus;
  kind: WeekCellKind;
  past: boolean;
  lesson?: TeacherLesson;
  closure?: TeacherSlotClosure;
  rejected: boolean;
};

export type WeekDay = {
  date: string;
  isToday: boolean;
  cells: WeekCell[];
  counts: { open: number; booked: number };
};

export type Week = { days: WeekDay[]; totals: { open: number; booked: number } };

export type WeekSlots = { date: string; slots: DaySlot[] }[];

type WeekInput = {
  weekStart: string;
  closures: TeacherSlotClosure[];
  openedSlots: TeacherSlotOpening[];
  lessons: TeacherLesson[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function addDays(isoDate: string, days: number) {
  const date = parseISODate(isoDate);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Monday of the week that contains `isoDate`. */
export function weekStartOf(isoDate: string) {
  const day = parseISODate(isoDate).getDay();
  return addDays(isoDate, -((day + 6) % 7));
}

export function shiftWeek(weekStart: string, weeks: number) {
  return addDays(weekStart, weeks * 7);
}

export function weekDates(weekStart: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
}

/** e.g. "30 Nov - 6 Dec 2026". */
export function formatWeekRange(weekStart: string) {
  const start = parseISODate(weekStart);
  const end = parseISODate(addDays(weekStart, 6));
  const startYear = start.getFullYear() === end.getFullYear() ? "" : ` ${start.getFullYear()}`;
  return `${start.getDate()} ${MONTHS[start.getMonth()]}${startYear} - ${end.getDate()} ${MONTHS[end.getMonth()]} ${end.getFullYear()}`;
}

/** Clock-independent part: seven days of shared day slots. Safe to memoise on its inputs. */
export function buildWeekSlots({ weekStart, closures, openedSlots, lessons }: WeekInput): WeekSlots {
  return weekDates(weekStart).map((date) => ({
    date,
    slots: buildDaySlots({ date, closures, openedSlots, lessons, includeClosed: true }),
  }));
}

/** The earliest scheduled lesson (across all lessons, not only the visible week) starting at or after `now`. */
function nextClassId(lessons: TeacherLesson[], now: Date) {
  let best: { id: string; start: number } | null = null;
  for (const lesson of lessons) {
    if (lesson.status !== "scheduled") continue;
    const start = slotStartDate(lesson.date, lesson.time).getTime();
    if (start < now.getTime()) continue;
    if (!best || start < best.start) best = { id: lesson.id, start };
  }
  return best?.id;
}

function lessonKind(lesson: TeacherLesson, nextId: string | undefined, now: Date): WeekCellKind {
  if (lesson.status === "completed") return "completed";
  const start = slotStartDate(lesson.date, lesson.time).getTime();
  const end = slotStartDate(lesson.date, lesson.endTime).getTime();
  if (lesson.status === "live" || (start <= now.getTime() && now.getTime() < end)) return "live";
  if (lesson.id === nextId) return "next-class";
  return "booked";
}

/** Clock-dependent part: kinds, past flags, today, per-day counts and weekly totals. */
export function deriveWeek(weekSlots: WeekSlots, lessons: TeacherLesson[], now: Date): Week {
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const nextId = nextClassId(lessons, now);
  const today = toISODate(now);
  const totals = { open: 0, booked: 0 };

  const days = weekSlots.map(({ date, slots }) => {
    const counts = { open: 0, booked: 0 };
    const cells = slots.map((slot): WeekCell => {
      const lesson = slot.lesson ? byId.get(slot.lesson.id) : undefined;
      const kind: WeekCellKind = slot.status === "booked" && lesson
        ? lessonKind(lesson, nextId, now)
        : slot.status === "booked" ? "booked"
          : slot.status === "pending" ? "pending"
            : slot.status === "closed" ? (slot.closure?.status === "approved" ? "closed-approved" : "shift-off")
              : "open";
      if (slot.status === "open") counts.open += 1;
      if (slot.status === "booked") counts.booked += 1;
      return {
        date,
        time: slot.time,
        endTime: slot.endTime,
        status: slot.status,
        kind,
        past: isSlotInPast(date, slot.time, now),
        lesson,
        closure: slot.closure,
        rejected: slot.status === "open" && slot.closure?.status === "rejected",
      };
    });
    totals.open += counts.open;
    totals.booked += counts.booked;
    return { date, isToday: date === today, cells, counts };
  });

  return { days, totals };
}

export function buildWeek(input: WeekInput & { now: Date }): Week {
  return deriveWeek(buildWeekSlots(input), input.lessons, input.now);
}

/**
 * Compact corner-badge label for a profile timezone such as "Asia/Singapore (UTC+8)".
 * Prefers the "(UTC±N)" offset, then the IANA city part, then the raw string.
 */
export function timezoneLabel(timezone: string) {
  const raw = timezone.trim();
  if (!raw) return "Local time";
  const offset = raw.match(/\((?:UTC|GMT)\s*([+\-−]\s*\d{1,2}(?::?\d{2})?)?\)/i);
  if (offset) return `UTC${(offset[1] ?? "").replace(/\s+/g, "").replace("−", "-")}`;
  const zone = raw.split(/\s+/)[0];
  if (zone.includes("/")) return zone.slice(zone.lastIndexOf("/") + 1).replace(/_/g, " ");
  return raw;
}

/**
 * Row the grid should open scrolled to. A week containing today -> the first row in today's
 * column that has not ended yet (the current-time row, else the next upcoming row); otherwise,
 * or when today is over, the first row with any slot that is not closed (shift off or approved closure); none -> 0 (08:00).
 */
export function initialScrollRow(week: Week, now: Date) {
  const today = week.days.find((day) => day.isToday);
  if (today) {
    const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const current = today.cells.findIndex((cell) => !cell.past || cell.endTime > clock);
    if (current >= 0) return current;
  }
  const rows = week.days[0]?.cells.length ?? 0;
  for (let row = 0; row < rows; row += 1) {
    if (week.days.some((day) => { const kind = day.cells[row]?.kind; return kind !== "shift-off" && kind !== "closed-approved"; })) return row;
  }
  return 0;
}
