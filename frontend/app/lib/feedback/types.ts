import type { SchoolRole } from "../school/types";

export type FeedbackStatus =
  | "pending"
  | "in_progress"
  | "ready_for_testing"
  | "done"
  | "reopened"
  | "rejected";

export const FEEDBACK_STATUSES: FeedbackStatus[] = [
  "pending",
  "in_progress",
  "ready_for_testing",
  "done",
  "reopened",
  "rejected",
];

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  pending: "Pending",
  in_progress: "In progress",
  ready_for_testing: "Ready for testing",
  done: "Done",
  reopened: "Reopened",
  rejected: "Declined",
};

export type FeedbackAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  /** Demo-mode bytes key in IndexedDB. API mode uses `id` against `/uploads`. */
  storageKey?: string;
  uploadedAt?: string;
};

export type FeedbackActor = {
  id: string;
  name: string;
  email: string;
  role: SchoolRole;
  avatarColor?: string;
};

export type FeedbackEvent = {
  id: string;
  actorId: string;
  actorName?: string;
  fromStatus: FeedbackStatus | null;
  toStatus: FeedbackStatus;
  note?: string | null;
  createdAt: string;
};

export type FeedbackItem = {
  id: string;
  title: string;
  description: string;
  expectedResult: string;
  status: FeedbackStatus;
  submittedBy: string;
  submittedRole: SchoolRole;
  resolvedBy?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  submitter: FeedbackActor;
  attachments: FeedbackAttachment[];
  events: FeedbackEvent[];
};

export type FeedbackListResponse = {
  items: FeedbackItem[];
  total: number;
};

export type CreateFeedbackInput = {
  title: string;
  description: string;
  expectedResult: string;
  files: File[];
};

export const MAX_FEEDBACK_FILES = 3;

export const FEEDBACK_ROLE_LABELS: Record<SchoolRole, string> = {
  admin: "Admin",
  manager: "Manager",
  teacher: "Teacher",
  student: "Student",
};
