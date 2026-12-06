import type { SchoolRole } from "../school/types";
import type { FeedbackStatus } from "./types";

/**
 * Demo-mode mirror of `backend/src/lib/feedback-policy.ts`. Keep the two in sync:
 * admin drives the build lane, the submitter only acts at `ready_for_testing`.
 */
const ADMIN_TRANSITIONS: Record<FeedbackStatus, readonly FeedbackStatus[]> = {
  pending: ["in_progress", "rejected"],
  in_progress: ["ready_for_testing", "rejected"],
  ready_for_testing: ["done", "rejected"],
  reopened: ["in_progress", "ready_for_testing", "rejected"],
  done: [],
  rejected: [],
};

const SUBMITTER_TRANSITIONS: Record<FeedbackStatus, readonly FeedbackStatus[]> = {
  pending: [],
  in_progress: [],
  ready_for_testing: ["done", "reopened"],
  reopened: [],
  done: [],
  rejected: [],
};

export function allowedFeedbackTransitions(
  role: SchoolRole,
  current: FeedbackStatus,
): readonly FeedbackStatus[] {
  return role === "admin" ? ADMIN_TRANSITIONS[current] : SUBMITTER_TRANSITIONS[current];
}

export function canChangeFeedbackStatus(
  role: SchoolRole,
  current: FeedbackStatus,
  next: FeedbackStatus,
): boolean {
  return allowedFeedbackTransitions(role, current).includes(next);
}

export function feedbackNoteRequired(next: FeedbackStatus): boolean {
  return next === "reopened" || next === "rejected";
}

export function isTerminalFeedbackStatus(status: FeedbackStatus): boolean {
  return status === "done" || status === "rejected";
}

/** Primary action label for a transition, used by the admin and submitter views. */
export function feedbackActionLabel(next: FeedbackStatus): string {
  switch (next) {
    case "in_progress":
      return "Start work";
    case "ready_for_testing":
      return "Ready for testing";
    case "done":
      return "Mark done";
    case "reopened":
      return "Send back to developer";
    case "rejected":
      return "Decline";
    default:
      return "Update status";
  }
}
