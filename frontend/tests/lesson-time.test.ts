import { describe, expect, test } from "vitest";
import { formatLessonTime, timezoneLabel } from "@/app/lib/lesson-time";

const SINGAPORE = "Asia/Singapore (UTC+8)";

describe("timezoneLabel", () => {
  test("prefers a UTC offset", () => {
    expect(timezoneLabel(SINGAPORE)).toBe("UTC+8");
    expect(timezoneLabel("America/St_Johns (UTC-3:30)")).toBe("UTC-3:30");
    expect(timezoneLabel("Europe/London (UTC)")).toBe("UTC");
    expect(timezoneLabel("Asia/Kolkata (GMT +5:30)")).toBe("UTC+5:30");
  });

  test("falls back to the city, then the raw value", () => {
    expect(timezoneLabel("America/New_York")).toBe("New York");
    expect(timezoneLabel("CET")).toBe("CET");
  });

  test("returns a readable default for an empty timezone", () => {
    expect(timezoneLabel("")).toBe("Local time");
  });
});

describe("formatLessonTime", () => {
  test("renders the range unchanged when the preference is off", () => {
    expect(formatLessonTime("14:30", "14:55")).toBe("14:30–14:55");
    expect(formatLessonTime("14:30", "14:55", { showTimezone: false, timezone: SINGAPORE })).toBe("14:30–14:55");
  });

  test("appends the timezone label when the preference is on", () => {
    expect(formatLessonTime("14:30", "14:55", { showTimezone: true, timezone: SINGAPORE })).toBe("14:30–14:55 UTC+8");
  });

  test("handles a single time with no end", () => {
    expect(formatLessonTime("14:30", undefined, { showTimezone: true, timezone: SINGAPORE })).toBe("14:30 UTC+8");
    expect(formatLessonTime("14:30", "14:30", { showTimezone: true, timezone: SINGAPORE })).toBe("14:30 UTC+8");
  });

  test("shows a fallback label when the timezone is missing", () => {
    expect(formatLessonTime("14:30", "14:55", { showTimezone: true })).toBe("14:30–14:55 Local time");
  });

  test("returns an empty string for missing input", () => {
    expect(formatLessonTime("", "14:55", { showTimezone: true, timezone: SINGAPORE })).toBe("");
  });
});
