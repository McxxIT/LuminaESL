import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  configureSchoolDataSource,
  configureSchoolStore,
  createMemoryAdapter,
  hydrateSchool,
} from "@/app/lib/school";
import { createSeedSchool } from "@/app/lib/school/seed";
import { ApiError } from "@/app/lib/api/client";
import { adjustCredits } from "@/app/lib/school/services/people";
import { TEST_NOW } from "./helpers/school";

/**
 * API-mode credit adjustments. The manager dialog starts with an empty reason
 * and the backend used to reject it with a generic `400`, so these tests pin both
 * pre-flight guards and the surfaced validation detail.
 */

const api = vi.hoisted(() => ({
  recordCreditAdjustment: vi.fn(),
  refreshSchoolAfterCommand: vi.fn(async () => undefined),
}));

vi.mock("@/app/lib/school/api/school", async () => {
  const actual = await vi.importActual<typeof import("@/app/lib/school/api/school")>(
    "@/app/lib/school/api/school",
  );
  return {
    ...actual,
    recordCreditAdjustment: api.recordCreditAdjustment,
    refreshSchoolAfterCommand: api.refreshSchoolAfterCommand,
  };
});

const STUDENT = "student-ava";

beforeEach(() => {
  api.recordCreditAdjustment.mockReset();
  api.refreshSchoolAfterCommand.mockClear();
  vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "false");
  vi.stubEnv("NEXT_PUBLIC_DATA_SOURCE", "api");
  configureSchoolDataSource("api");
  configureSchoolStore(createMemoryAdapter(null));
  hydrateSchool(createSeedSchool(TEST_NOW.toISOString()));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("adjustCredits through the API branch", () => {
  test("should send the trimmed note when the form is valid", async () => {
    api.recordCreditAdjustment.mockResolvedValue(undefined);

    const result = await adjustCredits("manager-priya", STUDENT, 2.5, "  Goodwill  ");

    expect(result.ok).toBe(true);
    expect(api.recordCreditAdjustment).toHaveBeenCalledWith(STUDENT, 2.5, "Goodwill");
  });

  test("should refuse a blank reason before any request is sent", async () => {
    const result = await adjustCredits("manager-priya", STUDENT, 1, "   ");

    expect(result).toEqual({ ok: false, error: "Add a reason for the adjustment." });
    expect(api.recordCreditAdjustment).not.toHaveBeenCalled();
  });

  test("should refuse zero credits before any request is sent", async () => {
    const result = await adjustCredits("manager-priya", STUDENT, 0, "Nothing");

    expect(result).toEqual({ ok: false, error: "Enter how many credits to add or remove." });
    expect(api.recordCreditAdjustment).not.toHaveBeenCalled();
  });

  test("should name the failing field when the API rejects the payload", async () => {
    api.recordCreditAdjustment.mockRejectedValue(
      new ApiError(400, "VALIDATION_ERROR", "Invalid request payload", [
        {
          code: "too_small",
          path: ["description"],
          message: "String must contain at least 1 character(s)",
        },
      ]),
    );

    const result = await adjustCredits("manager-priya", STUDENT, 1, "Goodwill");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBe(
        "Invalid request payload: description: String must contain at least 1 character(s)",
      );
    }
  });

  test("should fall back to the API message when there are no details", async () => {
    api.recordCreditAdjustment.mockRejectedValue(
      new ApiError(400, "BAD_REQUEST", "studentId must belong to a student"),
    );

    const result = await adjustCredits("manager-priya", STUDENT, 1, "Goodwill");

    expect(result).toEqual({ ok: false, error: "studentId must belong to a student" });
  });

  test("should also name fields from a Fastify (Ajv) instancePath", async () => {
    api.recordCreditAdjustment.mockRejectedValue(
      new ApiError(400, "VALIDATION_ERROR", "Invalid request payload", [
        { instancePath: "/hours", message: "Expected number" },
      ]),
    );

    const result = await adjustCredits("manager-priya", STUDENT, 1, "Goodwill");

    expect(result).toEqual({
      ok: false,
      error: "Invalid request payload: hours: Expected number",
    });
  });
});
