import { describe, expect, test } from "vitest";
import {
  DEFAULT_SCHOOL_PREFERENCES,
  normalizeSchoolPreferences,
  preferencesFromStudentSettings,
  preferencesFromTeacherSettings,
  studentSettingsFromPreferences,
  teacherSettingsFromPreferences,
} from "@/app/lib/school/preferences";
import { defaultStudentSettings, defaultTeacherSettings } from "@/app/lib/data";

describe("normalizeSchoolPreferences", () => {
  test("returns defaults for unusable input", () => {
    for (const input of [undefined, null, "x", [], {}]) {
      expect(normalizeSchoolPreferences(input)).toEqual(DEFAULT_SCHOOL_PREFERENCES);
    }
  });

  test("keeps valid fields, drops unknown keys, and falls back per field", () => {
    const normalized = normalizeSchoolPreferences({
      theme: "dark",
      compactSchedule: true,
      bufferMinutes: "30",
      language: "Spanish",
      extra: true,
      showLocalTimezone: "nope",
    });
    expect(normalized.theme).toBe("dark");
    expect(normalized.compactSchedule).toBe(true);
    expect(normalized.bufferMinutes).toBe("30");
    expect(normalized.language).toBe("Spanish");
    expect(normalized.showLocalTimezone).toBe(DEFAULT_SCHOOL_PREFERENCES.showLocalTimezone);
    expect(normalized).not.toHaveProperty("extra");
  });
});

describe("role mappings", () => {
  test("student settings round-trip through preferences", () => {
    const settings = { ...defaultStudentSettings, theme: "dark" as const, compactSchedule: true };
    expect(studentSettingsFromPreferences({
      ...DEFAULT_SCHOOL_PREFERENCES,
      ...preferencesFromStudentSettings(settings),
    })).toEqual(settings);
  });

  test("teacher settings round-trip through preferences", () => {
    const settings = {
      ...defaultTeacherSettings,
      theme: "system" as const,
      bufferMinutes: "30" as const,
      autoAcceptBookings: true,
    };
    expect(teacherSettingsFromPreferences({
      ...DEFAULT_SCHOOL_PREFERENCES,
      ...preferencesFromTeacherSettings(settings),
    })).toEqual(settings);
  });

  test("student and teacher mappings do not overwrite the other role's keys", () => {
    const student = preferencesFromStudentSettings(defaultStudentSettings);
    expect(student).not.toHaveProperty("newBookingAlerts");
    expect(student).not.toHaveProperty("bufferMinutes");

    const teacher = preferencesFromTeacherSettings(defaultTeacherSettings);
    expect(teacher).not.toHaveProperty("productUpdates");
    expect(teacher).not.toHaveProperty("autoJoinReminder");
  });
});
