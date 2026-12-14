const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Lesson rows store `date` + `time` as a naive school wall clock (no offset), so
 * a job running in UTC must resolve them in an explicit IANA zone. These helpers
 * keep that conversion in one place; `lib/time.ts` still serves the request path,
 * where the server is expected to run in the school's timezone.
 */

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

type ZonedParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function formatter(timeZone: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const parts = formatter(timeZone).formatToParts(instant);
  const value = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((item) => item.type === type);
    return part ? Number(part.value) : 0;
  };
  return {
    year: value("year"),
    month: value("month"),
    day: value("day"),
    hour: value("hour"),
    minute: value("minute"),
    second: value("second"),
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Offset of `timeZone` at `instant`, in milliseconds east of UTC. */
function offsetMs(instant: Date, timeZone: string): number {
  const parts = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  const wholeSecond = Math.floor(instant.getTime() / 1000) * 1000;
  return asUtc - wholeSecond;
}

/**
 * Resolve a naive `YYYY-MM-DD` + `HH:MM` wall clock in `timeZone` to an instant.
 * The second offset pass handles a DST boundary between the UTC guess and the
 * real instant.
 */
export function zonedWallClockToInstant(
  date: string,
  time: string,
  timeZone: string,
): Date {
  if (!DATE_PATTERN.test(date)) throw new Error(`Invalid date: ${date}`);
  const match = TIME_PATTERN.exec(time);
  if (!match) throw new Error(`Invalid clock time: ${time}`);

  const [yearText, monthText, dayText] = date.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  const firstOffset = offsetMs(new Date(guess), timeZone);
  let instant = guess - firstOffset;
  const secondOffset = offsetMs(new Date(instant), timeZone);
  if (secondOffset !== firstOffset) instant = guess - secondOffset;
  return new Date(instant);
}

/** `YYYY-MM-DD` of `instant` in `timeZone`. */
export function localDateString(instant: Date, timeZone: string): string {
  const parts = zonedParts(instant, timeZone);
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
}

/** Short English weekday (`Sun`…`Sat`) of `instant` in `timeZone`. */
export function localWeekdayShort(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short" }).format(
    instant,
  );
}

/** Move a `YYYY-MM-DD` calendar date by whole days (no timezone involved). */
export function shiftLocalDate(date: string, days: number): string {
  if (!DATE_PATTERN.test(date)) throw new Error(`Invalid date: ${date}`);
  const [yearText, monthText, dayText] = date.split("-");
  const shifted = new Date(
    Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + days),
  );
  return `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(
    shifted.getUTCDate(),
  )}`;
}

/** Inclusive local calendar range around `now`, as `YYYY-MM-DD` bounds. */
export function localDateRange(
  now: Date,
  timeZone: string,
  daysBack: number,
  daysForward: number,
): { from: string; to: string } {
  const today = localDateString(now, timeZone);
  return {
    from: shiftLocalDate(today, -daysBack),
    to: shiftLocalDate(today, daysForward),
  };
}
