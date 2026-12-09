import { describe, expect, it } from "vitest";
import { hoursUntil, isSlotInPast, slotStartDate } from "../src/lib/time";

const NOW = new Date(2026, 2, 2, 11, 0, 0);

describe("isSlotInPast", () => {
  it("is true once the start time has passed", () => {
    expect(isSlotInPast("2026-03-02", "10:00", NOW)).toBe(true);
  });

  it("is false for a slot that starts later today or on a later date", () => {
    expect(isSlotInPast("2026-03-02", "11:30", NOW)).toBe(false);
    expect(isSlotInPast("2026-03-03", "09:00", NOW)).toBe(false);
  });

  it("treats the exact start moment as not yet past, matching the frontend rule", () => {
    expect(isSlotInPast("2026-03-02", "11:00", NOW)).toBe(false);
    expect(isSlotInPast("2026-03-02", "11:00", new Date(NOW.getTime() + 1))).toBe(true);
  });
});

describe("hoursUntil", () => {
  it("is negative once the slot has started", () => {
    expect(hoursUntil("2026-03-02", "10:00", NOW)).toBeLessThan(0);
    expect(hoursUntil("2026-03-02", "12:00", NOW)).toBeCloseTo(1, 10);
  });

  it("uses the same local slot start as isSlotInPast", () => {
    const start = slotStartDate("2026-03-02", "12:00");
    expect(hoursUntil("2026-03-02", "12:00", NOW)).toBeCloseTo((start.getTime() - NOW.getTime()) / 3_600_000, 10);
  });
});
