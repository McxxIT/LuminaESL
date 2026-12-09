import { describe, expect, it } from "vitest";
import {
  createCreditSchema,
  defaultCreditDescription,
} from "../src/routes/credits";

/**
 * Contract for `POST /api/v1/credits`. The route used to require a non-empty
 * `description`, so the manager credit dialog (whose reason field starts empty)
 * failed with a generic `400 Invalid request payload`. The schema now treats the
 * note as optional and rejects a zero `hours` value with a named issue.
 */

const studentId = "00000000-0000-0000-0000-000000000001";

describe("POST /credits payload", () => {
  it("accepts a purchase with a note", () => {
    const parsed = createCreditSchema.parse({
      studentId,
      hours: 5,
      amount: 75,
      reason: "purchase",
      description: "Lesson credits top-up",
    });
    expect(parsed.hours).toBe(5);
    expect(parsed.description).toBe("Lesson credits top-up");
  });

  it("accepts an adjustment with no note", () => {
    const parsed = createCreditSchema.parse({
      studentId,
      hours: 1.5,
      reason: "adjustment",
    });
    expect(parsed.hours).toBe(1.5);
    expect(parsed.description).toBeUndefined();
  });

  it("accepts an empty note and normalises it away", () => {
    const parsed = createCreditSchema.parse({
      studentId,
      hours: 1,
      reason: "adjustment",
      description: "   ",
    });
    expect(parsed.description).toBe("");
  });

  it("defaults the ledger note by reason", () => {
    expect(defaultCreditDescription("purchase")).toBe("Lesson credits purchase");
    expect(defaultCreditDescription("refund")).toBe("Lesson credit refund");
    expect(defaultCreditDescription("adjustment")).toBe("Credit adjustment");
  });

  it("rejects zero hours with a named issue", () => {
    const result = createCreditSchema.safeParse({
      studentId,
      hours: 0,
      reason: "adjustment",
      description: "Nothing",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((item) =>
        item.path.includes("hours"),
      );
      expect(issue?.message).toBe("hours must not be zero");
    }
  });

  it("rejects a string hours value so the 400 names the field", () => {
    const result = createCreditSchema.safeParse({
      studentId,
      hours: "1",
      reason: "adjustment",
      description: "Coerced",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["hours"]);
    }
  });

  it("rejects a non-integer amount", () => {
    const result = createCreditSchema.safeParse({
      studentId,
      hours: 1,
      amount: 12.5,
      reason: "purchase",
      description: "Cents",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["amount"]);
    }
  });
});
