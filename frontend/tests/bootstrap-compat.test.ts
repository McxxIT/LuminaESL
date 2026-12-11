import { describe, expect, test } from "vitest";
import { parseSchoolData, SchoolBootstrapError } from "@/app/lib/school/api/bootstrap";
import { DEFAULT_SCHOOL_PREFERENCES } from "@/app/lib/school/preferences";
import { createSeedSchool } from "@/app/lib/school/seed";

/** A bootstrap payload as an older backend (before `lessonDecisions`) would send it. */
function payloadWithout(key: string): { collections: Record<string, unknown> } {
  const data = structuredClone(createSeedSchool("2026-03-02T09:00:00.000Z")) as unknown as { collections: Record<string, unknown> };
  delete data.collections[key];
  return data;
}

describe("bootstrap compatibility", () => {
  test("old bootstrap payload without lessonDecisions hydrates; other missing key still throws", () => {
    const parsed = parseSchoolData(payloadWithout("lessonDecisions"));
    expect(parsed.collections.lessonDecisions).toEqual({});

    expect(() => parseSchoolData(payloadWithout("requests"))).toThrow(SchoolBootstrapError);
    expect(() => parseSchoolData(payloadWithout("lessonLibraryItems"))).toThrow(SchoolBootstrapError);
  });

  test("a present lessonDecisions collection is kept", () => {
    const payload = payloadWithout("lessonDecisions");
    const row = { id: "r1", lessonId: "l1", status: "rejected", decidedAt: "2026-12-02T00:00:00.000Z", reason: "Other" };
    payload.collections.lessonDecisions = { r1: row };
    expect(parseSchoolData(payload).collections.lessonDecisions).toEqual({ r1: row });
  });

  test("a lessonDecisions value that is not an object is rejected", () => {
    const payload = payloadWithout("lessonDecisions");
    payload.collections.lessonDecisions = null;
    expect(() => parseSchoolData(payload)).toThrow(SchoolBootstrapError);
  });

  test("a bootstrap payload without preferences hydrates with defaults", () => {
    const payload = structuredClone(createSeedSchool("2026-03-02T09:00:00.000Z")) as unknown as {
      preferences?: unknown;
      preferencesUpdatedAt?: unknown;
      collections: Record<string, unknown>;
    };
    delete payload.preferences;
    delete payload.preferencesUpdatedAt;

    const parsed = parseSchoolData(payload);
    expect(parsed.preferences).toEqual(DEFAULT_SCHOOL_PREFERENCES);
    expect(parsed.preferencesUpdatedAt).toBeNull();
  });

  test("stored preference values are sanitized before they reach a screen", () => {
    const payload = structuredClone(createSeedSchool("2026-03-02T09:00:00.000Z")) as unknown as {
      preferences: Record<string, unknown>;
      collections: Record<string, unknown>;
    };
    payload.preferences = { theme: "neon", compactSchedule: "yes", extra: 1 };

    const parsed = parseSchoolData(payload);
    expect(parsed.preferences.theme).toBe(DEFAULT_SCHOOL_PREFERENCES.theme);
    expect(parsed.preferences.compactSchedule).toBe(false);
    expect(parsed.preferences).not.toHaveProperty("extra");
  });
});
