import { describe, expect, it } from "vitest";
import {
  isValidTimeZone,
  localDateRange,
  localDateString,
  localWeekdayShort,
  shiftLocalDate,
  zonedWallClockToInstant,
} from "../src/lib/zoned-time";

describe("zoned-time", () => {
  it("validates IANA zones", () => {
    expect(isValidTimeZone("Asia/Singapore")).toBe(true);
    expect(isValidTimeZone("America/New_York")).toBe(true);
    expect(isValidTimeZone("Mars/Olympus")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
  });

  it("resolves a wall clock across a DST change", () => {
    expect(
      zonedWallClockToInstant("2026-03-07", "12:00", "America/New_York").toISOString(),
    ).toBe("2026-03-07T17:00:00.000Z");
    expect(
      zonedWallClockToInstant("2026-03-08", "12:00", "America/New_York").toISOString(),
    ).toBe("2026-03-08T16:00:00.000Z");
  });

  it("resolves Singapore wall clocks as UTC+8", () => {
    expect(
      zonedWallClockToInstant("2026-12-15", "08:00", "Asia/Singapore").toISOString(),
    ).toBe("2026-12-15T00:00:00.000Z");
  });

  it("rejects malformed dates and times", () => {
    expect(() => zonedWallClockToInstant("15-12-2026", "08:00", "Asia/Singapore")).toThrow();
    expect(() => zonedWallClockToInstant("2026-12-15", "8am", "Asia/Singapore")).toThrow();
  });

  it("derives local dates, weekdays, shifts, and ranges", () => {
    const instant = new Date("2026-12-14T17:00:00.000Z"); // Tuesday 01:00 SGT
    expect(localDateString(instant, "Asia/Singapore")).toBe("2026-12-15");
    expect(localWeekdayShort(instant, "Asia/Singapore")).toBe("Tue");
    expect(shiftLocalDate("2026-12-15", -8)).toBe("2026-12-07");
    expect(shiftLocalDate("2026-02-28", 1)).toBe("2026-03-01");
    expect(localDateRange(instant, "Asia/Singapore", 7, 7)).toEqual({
      from: "2026-12-08",
      to: "2026-12-22",
    });
  });
});
