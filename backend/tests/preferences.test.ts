import { describe, expect, it } from "vitest";
import {
  DEFAULT_PREFERENCES,
  mergePreferences,
  normalizePreferences,
  preferencesPatchSchema,
} from "../src/lib/preferences";

describe("normalizePreferences", () => {
  it("should return the defaults for an absent or unusable payload", () => {
    expect(normalizePreferences(undefined)).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences("nope")).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences([])).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences({})).toEqual(DEFAULT_PREFERENCES);
  });

  it("should keep valid values and drop unknown keys", () => {
    const normalized = normalizePreferences({
      theme: "dark",
      compactSchedule: true,
      bufferMinutes: "30",
      language: "Japanese",
      somethingElse: "ignore me",
    });
    expect(normalized.theme).toBe("dark");
    expect(normalized.compactSchedule).toBe(true);
    expect(normalized.bufferMinutes).toBe("30");
    expect(normalized.language).toBe("Japanese");
    expect(normalized).not.toHaveProperty("somethingElse");
  });

  it("should fall back per field instead of rejecting the whole object", () => {
    const normalized = normalizePreferences({
      theme: "neon",
      compactSchedule: "yes",
      showLocalTimezone: false,
      bufferMinutes: "45",
      defaultDuration: "50",
    });
    expect(normalized.theme).toBe(DEFAULT_PREFERENCES.theme);
    expect(normalized.compactSchedule).toBe(DEFAULT_PREFERENCES.compactSchedule);
    expect(normalized.showLocalTimezone).toBe(false);
    expect(normalized.bufferMinutes).toBe(DEFAULT_PREFERENCES.bufferMinutes);
    expect(normalized.defaultDuration).toBe("25");
  });
});

describe("mergePreferences", () => {
  it("should apply only the patch keys", () => {
    const merged = mergePreferences(
      { ...DEFAULT_PREFERENCES },
      { theme: "system", weeklySummary: false },
    );
    expect(merged.theme).toBe("system");
    expect(merged.weeklySummary).toBe(false);
    expect(merged.lessonReminders).toBe(DEFAULT_PREFERENCES.lessonReminders);
  });
});

describe("preferencesPatchSchema", () => {
  it("should accept a partial patch", () => {
    expect(preferencesPatchSchema.parse({ theme: "dark" })).toEqual({ theme: "dark" });
    expect(preferencesPatchSchema.parse({})).toEqual({});
  });

  it("should reject unknown keys and invalid values", () => {
    expect(preferencesPatchSchema.safeParse({ theme: "neon" }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ nickname: "x" }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ bufferMinutes: "10" }).success).toBe(false);
    expect(preferencesPatchSchema.safeParse({ compactSchedule: "true" }).success).toBe(false);
  });
});
