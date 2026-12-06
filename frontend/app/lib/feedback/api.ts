import { request } from "../api/client";
import type { SchoolRole } from "../school/types";
import { uploadFile } from "../school/api/uploads";
import type {
  FeedbackItem,
  FeedbackListResponse,
  FeedbackStatus,
} from "./types";

export type FeedbackQuery = {
  status?: FeedbackStatus;
  role?: SchoolRole;
};

function queryString(query: FeedbackQuery): string {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.role) params.set("role", query.role);
  const value = params.toString();
  return value ? `?${value}` : "";
}

export function listFeedbackApi(query: FeedbackQuery = {}): Promise<FeedbackListResponse> {
  return request<FeedbackListResponse>(`/feedback${queryString(query)}`);
}

export function getFeedbackApi(id: string): Promise<FeedbackItem> {
  return request<FeedbackItem>(`/feedback/${encodeURIComponent(id)}`);
}

export function createFeedbackApi(body: {
  title: string;
  description: string;
  expectedResult: string;
  attachmentIds: string[];
}): Promise<FeedbackItem> {
  return request<FeedbackItem>("/feedback", { method: "POST", body });
}

export function changeFeedbackStatusApi(
  id: string,
  status: FeedbackStatus,
  note?: string,
): Promise<FeedbackItem> {
  return request<FeedbackItem>(
    `/feedback/${encodeURIComponent(id)}/status`,
    { method: "PATCH", body: { status, note: note?.trim() || undefined } },
  );
}

/** Upload one file through the shared attachments pipeline (4 MB, PDF/image/Office). */
export function uploadFeedbackFile(file: File) {
  return uploadFile(file);
}
