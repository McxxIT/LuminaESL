import { describe, expect, it } from "vitest";
import {
  allowedFeedbackTransitions,
  canChangeFeedbackStatus,
  feedbackNoteRequired,
} from "../app/lib/feedback/policy";

/** Keeps the demo-mode policy mirrored to backend/src/lib/feedback-policy.ts. */
describe("feedback policy (demo mirror)", () => {
  it("lets only the admin drive the build lane", () => {
    expect(canChangeFeedbackStatus("admin", "pending", "in_progress")).toBe(true);
    expect(canChangeFeedbackStatus("manager", "pending", "in_progress")).toBe(false);
    expect(canChangeFeedbackStatus("teacher", "in_progress", "ready_for_testing")).toBe(false);
  });

  it("lets the submitter close or reopen at ready for testing", () => {
    expect(canChangeFeedbackStatus("student", "ready_for_testing", "done")).toBe(true);
    expect(canChangeFeedbackStatus("student", "ready_for_testing", "reopened")).toBe(true);
    expect(canChangeFeedbackStatus("student", "ready_for_testing", "in_progress")).toBe(false);
    expect(canChangeFeedbackStatus("teacher", "pending", "done")).toBe(false);
  });

  it("keeps done and rejected terminal", () => {
    expect(allowedFeedbackTransitions("admin", "done")).toEqual([]);
    expect(allowedFeedbackTransitions("admin", "rejected")).toEqual([]);
  });

  it("requires a note for reopened and rejected", () => {
    expect(feedbackNoteRequired("reopened")).toBe(true);
    expect(feedbackNoteRequired("rejected")).toBe(true);
    expect(feedbackNoteRequired("done")).toBe(false);
  });
});
