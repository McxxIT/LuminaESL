/**
 * Pure feedback status policy, shared by the route guard and the unit tests.
 *
 * Admin drives the build lane (pending -> in_progress -> ready_for_testing) and may
 * reject at any open state or close from ready_for_testing. The submitter may only act
 * once the item is ready for testing: mark it done, or send it back to the developer
 * (reopened) with a note. `done` and `rejected` are terminal.
 */
export type FeedbackActorRole = "admin" | "manager" | "teacher" | "student";

export type FeedbackStatus =
  | "pending"
  | "in_progress"
  | "ready_for_testing"
  | "done"
  | "reopened"
  | "rejected";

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
  actorRole: FeedbackActorRole,
  current: FeedbackStatus,
): readonly FeedbackStatus[] {
  return actorRole === "admin"
    ? ADMIN_TRANSITIONS[current]
    : SUBMITTER_TRANSITIONS[current];
}

export function canChangeFeedbackStatus(
  actorRole: FeedbackActorRole,
  current: FeedbackStatus,
  next: FeedbackStatus,
): boolean {
  return allowedFeedbackTransitions(actorRole, current).includes(next);
}

/** A note is required when the submitter sends work back or the admin declines it. */
export function feedbackNoteRequired(next: FeedbackStatus): boolean {
  return next === "reopened" || next === "rejected";
}

/** Statuses that end the item's life; setting one resolves the record. */
export function isTerminalFeedbackStatus(status: FeedbackStatus): boolean {
  return status === "done" || status === "rejected";
}
