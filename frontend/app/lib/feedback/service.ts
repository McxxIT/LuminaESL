import { isApiDataMode } from "../auth/mode";
import { fail, type ServiceResult } from "../school/services/result";
import {
  changeFeedbackStatusApi,
  createFeedbackApi,
  listFeedbackApi,
  uploadFeedbackFile,
} from "./api";
import { createLocalFeedback, listLocalFeedback, updateLocalFeedbackStatus } from "./local";
import type {
  CreateFeedbackInput,
  FeedbackActor,
  FeedbackItem,
  FeedbackStatus,
} from "./types";

/** Converts thrown rule/API errors into the shared `ServiceResult` contract. */
async function run<T>(body: () => T | Promise<T>): Promise<ServiceResult<T>> {
  try {
    return { ok: true, value: await body() };
  } catch (error) {
    return fail(error instanceof Error ? error.message : "Something went wrong.");
  }
}

export function loadFeedback(actor: FeedbackActor): Promise<ServiceResult<FeedbackItem[]>> {
  return run(() =>
    isApiDataMode()
      ? listFeedbackApi().then((response) => response.items)
      : listLocalFeedback(actor),
  );
}

export function submitFeedback(
  actor: FeedbackActor,
  input: CreateFeedbackInput,
): Promise<ServiceResult<FeedbackItem>> {
  if (!isApiDataMode()) return run(() => createLocalFeedback(actor, input));

  return run(async () => {
    const attachmentIds: string[] = [];
    for (const file of input.files) {
      const attachment = await uploadFeedbackFile(file);
      attachmentIds.push(attachment.id);
    }
    return createFeedbackApi({
      title: input.title.trim(),
      description: input.description.trim(),
      expectedResult: input.expectedResult.trim(),
      attachmentIds,
    });
  });
}

export function updateFeedbackStatus(
  actor: FeedbackActor,
  feedbackId: string,
  next: FeedbackStatus,
  note?: string,
): Promise<ServiceResult<FeedbackItem>> {
  return run(() =>
    isApiDataMode()
      ? changeFeedbackStatusApi(feedbackId, next, note)
      : updateLocalFeedbackStatus(actor, feedbackId, next, note),
  );
}
