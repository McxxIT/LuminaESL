import { describe, expect, it } from "vitest";
import {
  allowedFeedbackTransitions,
  canChangeFeedbackStatus,
  feedbackNoteRequired,
  isTerminalFeedbackStatus,
} from "../src/lib/feedback-policy";

describe("feedback status policy", () => {
  it("moves the admin through the build lane", () => {
    expect(canChangeFeedbackStatus("admin", "pending", "in_progress")).toBe(true);
    expect(
      canChangeFeedbackStatus("admin", "in_progress", "ready_for_testing"),
    ).toBe(true);
    expect(
      canChangeFeedbackStatus("admin", "ready_for_testing", "done"),
    ).toBe(true);
  });

  it("lets the admin reject or reopen but not skip to done", () => {
    expect(canChangeFeedbackStatus("admin", "pending", "done")).toBe(false);
    expect(canChangeFeedbackStatus("admin", "in_progress", "rejected")).toBe(true);
    expect(canChangeFeedbackStatus("admin", "reopened", "in_progress")).toBe(true);
    expect(
      canChangeFeedbackStatus("admin", "reopened", "ready_for_testing"),
    ).toBe(true);
  });

  it("only lets the submitter act while ready for testing", () => {
    for (const role of ["manager", "teacher", "student"] as const) {
      expect(canChangeFeedbackStatus(role, "pending", "done")).toBe(false);
      expect(canChangeFeedbackStatus(role, "in_progress", "done")).toBe(false);
      expect(
        canChangeFeedbackStatus(role, "ready_for_testing", "done"),
      ).toBe(true);
      expect(
        canChangeFeedbackStatus(role, "ready_for_testing", "reopened"),
      ).toBe(true);
      expect(canChangeFeedbackStatus(role, "ready_for_testing", "rejected")).toBe(
        false,
      );
    }
  });

  it("treats done and rejected as terminal", () => {
    expect(isTerminalFeedbackStatus("done")).toBe(true);
    expect(isTerminalFeedbackStatus("rejected")).toBe(true);
    expect(isTerminalFeedbackStatus("ready_for_testing")).toBe(false);
    expect(allowedFeedbackTransitions("admin", "done")).toEqual([]);
    expect(allowedFeedbackTransitions("admin", "rejected")).toEqual([]);
  });

  it("requires a note for reopened and rejected", () => {
    expect(feedbackNoteRequired("reopened")).toBe(true);
    expect(feedbackNoteRequired("rejected")).toBe(true);
    expect(feedbackNoteRequired("done")).toBe(false);
    expect(feedbackNoteRequired("in_progress")).toBe(false);
  });
});
