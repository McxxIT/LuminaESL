import { validateUploadFile, largeFileKey, saveLargeFile } from "../school/files";
import { createId } from "../school/repositories";
import type { SchoolRole } from "../school/types";
import {
  canChangeFeedbackStatus,
  feedbackNoteRequired,
} from "./policy";
import {
  FEEDBACK_STATUSES,
  MAX_FEEDBACK_FILES,
  type CreateFeedbackInput,
  type FeedbackActor,
  type FeedbackAttachment,
  type FeedbackItem,
  type FeedbackStatus,
} from "./types";

/**
 * Demo-mode feedback store. Feedback is deliberately kept out of the school snapshot
 * (`lumina-school:v1`) so adding this feature does not bump `SCHOOL_SCHEMA_VERSION`;
 * it still scopes rows to the signed-in account and reuses the attachment byte store.
 */
const STORAGE_KEY = "lumina-feedback:v1";

type LocalStore = {
  version: 1;
  items: FeedbackItem[];
};

function emptyStore(): LocalStore {
  return { version: 1, items: [] };
}

function isStatus(value: unknown): value is FeedbackStatus {
  return typeof value === "string" && FEEDBACK_STATUSES.includes(value as FeedbackStatus);
}

function readStore(): LocalStore {
  if (typeof window === "undefined") return emptyStore();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw) as Partial<LocalStore>;
    if (!Array.isArray(parsed.items)) return emptyStore();
    return {
      version: 1,
      items: parsed.items
        .filter((item): item is FeedbackItem => Boolean(item) && isStatus(item.status))
        .map((item) => ({
          ...item,
          events: Array.isArray(item.events) ? item.events : [],
          attachments: Array.isArray(item.attachments) ? item.attachments : [],
        })),
    };
  } catch {
    return emptyStore();
  }
}

function writeStore(store: LocalStore) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Quota failures are surfaced by the caller as a generic "could not save" message.
    throw new Error("The browser refused to store this feedback.");
  }
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function listLocalFeedback(actor: FeedbackActor): FeedbackItem[] {
  const store = readStore();
  const visible =
    actor.role === "admin"
      ? store.items
      : store.items.filter((item) => item.submittedBy === actor.id);
  return [...visible].sort(
    (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  );
}

export async function createLocalFeedback(
  actor: FeedbackActor,
  input: CreateFeedbackInput,
): Promise<FeedbackItem> {
  if (input.files.length > MAX_FEEDBACK_FILES) {
    throw new Error(`Attach up to ${MAX_FEEDBACK_FILES} files.`);
  }

  const attachments: FeedbackAttachment[] = [];
  for (const file of input.files) {
    const invalid = validateUploadFile(file);
    if (invalid) throw new Error(invalid);
    const id = createId("feedback-attachment");
    let dataUrl: string;
    try {
      dataUrl = await readAsDataUrl(file);
    } catch {
      throw new Error(`Could not read ${file.name}. Try another file.`);
    }
    const storageKey = largeFileKey(id);
    if (!(await saveLargeFile(storageKey, dataUrl))) {
      throw new Error("The browser refused to store this file. Free some space and try again.");
    }
    attachments.push({
      id,
      name: file.name,
      type: file.type,
      size: file.size,
      storageKey,
      uploadedAt: new Date().toISOString(),
    });
  }

  const now = new Date().toISOString();
  const item: FeedbackItem = {
    id: createId("feedback"),
    title: input.title.trim(),
    description: input.description.trim(),
    expectedResult: input.expectedResult.trim(),
    status: "pending",
    submittedBy: actor.id,
    submittedRole: actor.role as SchoolRole,
    createdAt: now,
    updatedAt: now,
    submitter: actor,
    attachments,
    events: [
      {
        id: createId("feedback-event"),
        actorId: actor.id,
        actorName: actor.name,
        fromStatus: null,
        toStatus: "pending",
        note: null,
        createdAt: now,
      },
    ],
  };

  const store = readStore();
  store.items.unshift(item);
  writeStore(store);
  return item;
}

export function updateLocalFeedbackStatus(
  actor: FeedbackActor,
  feedbackId: string,
  next: FeedbackStatus,
  note?: string,
): FeedbackItem {
  const store = readStore();
  const index = store.items.findIndex((item) => item.id === feedbackId);
  if (index < 0) throw new Error("That feedback no longer exists.");

  const current = store.items[index]!;
  if (current.submittedBy !== actor.id && actor.role !== "admin") {
    throw new Error("You do not have access to this feedback.");
  }
  if (!canChangeFeedbackStatus(actor.role, current.status, next)) {
    throw new Error(
      current.status === "ready_for_testing"
        ? "You can only mark this done or send it back to the developer."
        : "That status change is not allowed.",
    );
  }

  const trimmed = note?.trim() || null;
  if (feedbackNoteRequired(next) && (!trimmed || trimmed.length < 3)) {
    throw new Error(
      next === "reopened"
        ? "Add a note so the developer knows what still fails."
        : "Add a note explaining why this is being declined.",
    );
  }

  const now = new Date().toISOString();
  const terminal = next === "done" || next === "rejected";
  const updated: FeedbackItem = {
    ...current,
    status: next,
    updatedAt: now,
    resolvedBy: terminal ? actor.id : null,
    resolvedAt: terminal ? now : null,
    events: [
      ...current.events,
      {
        id: createId("feedback-event"),
        actorId: actor.id,
        actorName: actor.name,
        fromStatus: current.status,
        toStatus: next,
        note: trimmed,
        createdAt: now,
      },
    ],
  };
  store.items[index] = updated;
  writeStore(store);
  return updated;
}
