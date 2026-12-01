"use client";

import { useCallback } from "react";
import { useSchool } from "../../lib/hooks/useSchool";
import { lessonById, nameOf, pendingRequestsForUser, resolvedRequestsForUser, toTeacherLessonView, type SchoolData, type SchoolRequest, type SchoolUser } from "../../lib/school";
import { reviewRequest, type ReviewDecision, type ServiceCall } from "../../lib/school/services";
import type { TeacherLesson, TeacherSlotClosure } from "../../lib/types";

type PendingCancellation = TeacherLesson & { requestId: string; teacherName: string };

/** One decided request for the "Recently resolved" panel. */
export type ResolvedRequestRow = {
  id: string;
  type: SchoolRequest["type"];
  status: "approved" | "rejected";
  teacherName: string;
  /** Slot or lesson date (YYYY-MM-DD); empty when the lesson no longer exists. */
  date: string;
  time: string;
  /** Lesson title for cancellations; undefined for slot closures. */
  lessonTitle?: string;
  lessonMissing: boolean;
  reason: string;
  reviewerName: string;
  /** `reviewedAt ?? requestedAt`. */
  decidedAt: string;
  note?: string;
};

export function toResolvedRow(data: SchoolData, request: SchoolRequest): ResolvedRequestRow {
  const base = {
    id: request.id,
    type: request.type,
    status: request.status === "approved" ? "approved" as const : "rejected" as const,
    teacherName: nameOf(data, request.teacherId, "Teacher"),
    reason: request.reason,
    reviewerName: nameOf(data, request.reviewedBy, "Staff member"),
    decidedAt: request.reviewedAt ?? request.requestedAt,
    note: request.reviewNote?.trim() ? request.reviewNote : undefined,
  };
  if (request.type === "slot-closure") {
    return { ...base, date: request.date, time: request.time, lessonMissing: false };
  }
  const lesson = lessonById(data, request.lessonId);
  return lesson
    ? { ...base, date: lesson.date, time: lesson.time, lessonTitle: lesson.title, lessonMissing: false }
    : { ...base, date: "", time: "", lessonMissing: true };
}

function selectApprovals(data: SchoolData, user: SchoolUser | undefined) {
  if (!user) return { closures: [] as TeacherSlotClosure[], cancellations: [] as PendingCancellation[], resolved: [] as ResolvedRequestRow[] };
  const pending = pendingRequestsForUser(data, user);
  const closures: TeacherSlotClosure[] = pending.flatMap((request) => request.type !== "slot-closure" ? [] : [{
    id: request.id,
    date: request.date,
    time: request.time,
    reason: request.reason,
    status: request.status,
    requestedAt: request.requestedAt,
    requestedBy: nameOf(data, request.requestedBy, "Teacher"),
  }]);
  const cancellations: PendingCancellation[] = pending.flatMap((request) => {
    if (request.type !== "lesson-cancellation") return [];
    const lesson = lessonById(data, request.lessonId);
    return lesson ? [{ ...toTeacherLessonView(data, lesson), requestId: request.id, teacherName: nameOf(data, lesson.teacherId, "Teacher") }] : [];
  });
  const resolved = resolvedRequestsForUser(data, user).map((request) => toResolvedRow(data, request));
  return { closures, cancellations, resolved };
}

/** Pending teacher requests in this user's scope (manager: their teachers; admin: everyone). */
export function useApprovals(user: SchoolUser | undefined) {
  const select = useCallback((data: SchoolData) => selectApprovals(data, user), [user]);
  const { closures, cancellations, resolved } = useSchool(select);

  const reviewClosure = useCallback((requestId: string, decision: ReviewDecision, note: string): ServiceCall => (
    user ? reviewRequest(user.id, requestId, decision, note) : { ok: false, error: "Sign in again to review requests." }
  ), [user]);

  const reviewCancellation = useCallback((lessonId: string, decision: ReviewDecision, note: string): ServiceCall => {
    const request = cancellations.find((item) => item.id === lessonId);
    if (!user || !request) return { ok: false, error: "That request is no longer pending." };
    return reviewRequest(user.id, request.requestId, decision, note);
  }, [user, cancellations]);

  return {
    loaded: true,
    closures,
    cancellations,
    /** Decided requests in scope, newest first (no cutoff). Not part of `pendingCount`. */
    resolved,
    pendingCount: closures.length + cancellations.length,
    reviewClosure,
    reviewCancellation,
  };
}
