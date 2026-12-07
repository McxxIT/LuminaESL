import { ApiError, request } from "../../api/client";
import { getSessionSnapshot } from "../../auth/session";
import { refreshSchoolFromApi } from "./bootstrap";
import type { Guardian, SchoolRole, SchoolSettings } from "../types";
import type { ApiUser, InviteOutcome } from "../../api/types";

export type SchoolSettingsCommand = Partial<
  Pick<
    SchoolSettings,
    | "schoolName"
    | "onTheSpotCancellationHours"
    | "performanceWindowDays"
    | "studentLateCancellationHours"
    | "refundTeacherCancellations"
  >
>;

export type UserCommandInput = {
  name: string;
  email: string;
  role: SchoolRole;
  managerId?: string | null;
};

export type TeacherCommandInput = {
  name: string;
  email: string;
  headline: string;
  specializations: string[] | string;
  languages?: string[] | string;
  bio?: string;
  managerId?: string | null;
  /** Personal room link used when MEETING_PROVIDER=static. Empty clears it. */
  meetingUrl?: string;
};

export type StudentCommandInput = {
  name: string;
  email: string;
  level: string;
  targetLevel: string;
  goal: string;
  guardian?: Guardian | null;
  managerId?: string | null;
};

function splitList(value: string[] | string | undefined, fallback = "English"): string[] {
  const items = Array.isArray(value) ? value : (value ?? fallback).split(",");
  return items.map((item) => item.trim()).filter(Boolean);
}

/** A created account (status `invited`) plus the outcome of its invitation email. */
export type CreatedUser = ApiUser & { invite?: InviteOutcome };

/**
 * Create an account without a password: the server creates it `invited` and
 * emails a single-use set-password link. Managers create on their own team.
 */
export async function createUser(input: UserCommandInput): Promise<CreatedUser> {
  return request("/users", {
    method: "POST",
    body: { ...input, managerId: input.managerId ?? undefined },
  });
}

/** Send a fresh invitation (the previous link stops working). */
export async function resendInvite(userId: string): Promise<InviteOutcome> {
  const result = await request<{ invite: InviteOutcome }>(`/users/${encodeURIComponent(userId)}/invite`, {
    method: "POST",
  });
  return result.invite;
}

function isAdminSession(): boolean {
  return getSessionSnapshot().user?.role === "admin";
}

/**
 * Update a person's account record. Managers may only send a name (email is
 * admin-only); an admin's email is normalised. An admin changing an INVITED
 * person's email returns the outcome of the new invitation that was mailed.
 */
export async function updateUser(
  userId: string,
  input: { name: string; email?: string },
): Promise<{ invite?: InviteOutcome }> {
  const email = input.email?.trim().toLowerCase();
  const body = isAdminSession()
    ? { name: input.name, ...(email ? { email } : {}) }
    : { name: input.name };
  const result = await request<CreatedUser>(`/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body,
  });
  return result?.invite ? { invite: result.invite } : {};
}

/**
 * Outcome of a person edit. `invite` is present when an admin changed an invited
 * person's email and a new invitation was mailed; `warning` is present when the
 * account patch committed but the follow-up profile patch did not.
 */
export type PersonEditResult = { invite?: InviteOutcome; warning?: string };

/**
 * The account patch of a two-call edit already committed; say exactly which part
 * was saved. The invite (if any) is kept so the screen can still show the link.
 */
function profileSaveWarning(error: unknown): string {
  const detail = error instanceof Error ? error.message : "the request failed";
  return `The account was saved, but the profile details were not: ${detail}. Try again.`;
}


/** Admin-only password reset for another account; ends that account's refresh sessions. */
export async function resetUserPassword(userId: string, newPassword: string): Promise<void> {
  await request(`/users/${encodeURIComponent(userId)}/reset-password`, {
    method: "POST",
    body: { newPassword },
  });
}

export async function setUserStatus(userId: string, status: "active" | "paused"): Promise<void> {
  await request(`/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: { status },
  });
}

export async function createTeacher(input: TeacherCommandInput): Promise<{ userId: string; invite?: InviteOutcome }> {
  const user = await createUser({ name: input.name, email: input.email, role: "teacher", managerId: input.managerId });
  const userId = user.id;
  await request(`/teachers/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: {
      headline: input.headline.trim() || "ESL teacher",
      specializations: splitList(input.specializations, ""),
      languages: splitList(input.languages),
      bio: input.bio?.trim() ?? "",
      meetingUrl: input.meetingUrl?.trim() ?? "",
    },
  });
  return { userId, invite: user.invite };
}

export async function updateTeacher(userId: string, input: TeacherCommandInput): Promise<PersonEditResult> {
  const saved = await updateUser(userId, { name: input.name, email: input.email });
  try {
    await request(`/teachers/${encodeURIComponent(userId)}`, {
      method: "PATCH",
      body: {
        headline: input.headline.trim(),
        specializations: splitList(input.specializations, ""),
        languages: splitList(input.languages),
        bio: input.bio?.trim() ?? "",
        meetingUrl: input.meetingUrl?.trim() ?? "",
      },
    });
  } catch (error) {
    return { ...saved, warning: profileSaveWarning(error) };
  }
  return saved;
}

export async function assignTeacherToManager(teacherId: string, managerId: string | null): Promise<void> {
  await request(`/teachers/${encodeURIComponent(teacherId)}`, {
    method: "PATCH",
    body: { managerId },
  });
}

export async function createStudent(input: StudentCommandInput): Promise<{ userId: string; invite?: InviteOutcome }> {
  const user = await createUser({ name: input.name, email: input.email, role: "student", managerId: input.managerId });
  const userId = user.id;
  await updateStudentProfile(userId, input);
  return { userId, invite: user.invite };
}

export async function updateStudent(userId: string, input: StudentCommandInput): Promise<PersonEditResult> {
  const saved = await updateUser(userId, { name: input.name, email: input.email });
  try {
    await updateStudentProfile(userId, input);
  } catch (error) {
    return { ...saved, warning: profileSaveWarning(error) };
  }
  return saved;
}

async function updateStudentProfile(userId: string, input: StudentCommandInput): Promise<void> {
  const guardian = input.guardian;
  await request(`/students/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: {
      level: input.level,
      targetLevel: input.targetLevel,
      goal: input.goal.trim(),
      // Only an admin may move a student between managers; the backend rejects
      // a manager sending managerId (the team was set atomically on create).
      ...(isAdminSession() ? { managerId: input.managerId } : {}),
      guardianName: guardian?.name?.trim() || null,
      guardianEmail: guardian?.email?.trim().toLowerCase() || null,
      guardianPhone: guardian?.phone?.trim() || null,
      guardianRelationship: guardian?.relationship?.trim() || null,
    },
  });
}

export async function enrollStudent(studentId: string, teacherId: string, courseId: string): Promise<void> {
  await request("/enrollments", {
    method: "POST",
    body: { studentId, teacherId, courseId },
  });
}

export async function recordCreditAdjustment(studentId: string, hours: number, description: string): Promise<void> {
  await request("/credits", {
    method: "POST",
    body: { studentId, hours, reason: "adjustment", description },
  });
}

export async function updateSchoolSettings(input: SchoolSettingsCommand): Promise<void> {
  await request("/settings", { method: "PATCH", body: input });
}

export async function updateMyName(userId: string, name: string): Promise<void> {
  await request(`/users/${encodeURIComponent(userId)}`, {
    method: "PATCH",
    body: { name },
  });
}

/** Upload or replace a profile picture. Self or admin only on the server. */
export async function uploadAvatar(
  userId: string,
  file: Blob,
  filename: string,
): Promise<{ avatarUrl: string | null }> {
  const form = new FormData();
  form.append("file", file, filename);
  return request(`/users/${encodeURIComponent(userId)}/avatar`, {
    method: "POST",
    body: form,
  });
}

/** Remove a profile picture. Self or admin only on the server. */
export async function deleteAvatar(userId: string): Promise<void> {
  await request(`/users/${encodeURIComponent(userId)}/avatar`, { method: "DELETE" });
}

/** Rehydrate the role-scoped read model after a successful command. */
export async function refreshSchoolAfterCommand(): Promise<void> {
  const email = getSessionSnapshot().user?.email;
  if (!email) {
    throw new ApiError(401, "UNAUTHENTICATED", "Your session has expired. Please sign in again.");
  }
  await refreshSchoolFromApi(email);
}

type CommandMethod = "POST" | "PATCH" | "DELETE";
async function command<T = void>(path: string, method: CommandMethod, body?: unknown): Promise<T> {
  return request<T>(path, { method, ...(body === undefined ? {} : { body }) });
}

export async function createCourseCommand(input: { title: string; level: string; summary: string; objectives: string[] }) {
  return command("/courses", "POST", input);
}
export async function updateCourseCommand(id: string, input: Record<string, unknown>) {
  return command(`/courses/${encodeURIComponent(id)}`, "PATCH", input);
}
export async function deleteCourseCommand(id: string) { return command(`/courses/${encodeURIComponent(id)}`, "DELETE"); }
export async function createUnitCommand(courseId: string, title: string, order?: number) {
  return command(`/courses/${encodeURIComponent(courseId)}/units`, "POST", { title, order });
}
export async function updateUnitCommand(courseId: string, unitId: string, input: Record<string, unknown>) {
  return command(`/courses/${encodeURIComponent(courseId)}/units/${encodeURIComponent(unitId)}`, "PATCH", input);
}
export async function deleteUnitCommand(courseId: string, unitId: string) {
  return command(`/courses/${encodeURIComponent(courseId)}/units/${encodeURIComponent(unitId)}`, "DELETE");
}
export async function createPlanCommand(courseId: string, unitId: string, input: Record<string, unknown>) {
  return command(`/courses/${encodeURIComponent(courseId)}/units/${encodeURIComponent(unitId)}/plans`, "POST", input);
}
export async function updatePlanCommand(courseId: string, unitId: string, planId: string, input: Record<string, unknown>) {
  return command(`/courses/${encodeURIComponent(courseId)}/units/${encodeURIComponent(unitId)}/plans/${encodeURIComponent(planId)}`, "PATCH", input);
}
export async function deletePlanCommand(courseId: string, unitId: string, planId: string) {
  return command(`/courses/${encodeURIComponent(courseId)}/units/${encodeURIComponent(unitId)}/plans/${encodeURIComponent(planId)}`, "DELETE");
}
export async function createCreditCommand(input: { studentId: string; hours: number; reason: "purchase" | "refund" | "adjustment"; description: string; amount?: number }) {
  return command("/credits", "POST", input);
}
export async function bookLessonCommand(input: Record<string, unknown>) { return command("/bookings", "POST", input); }
export async function cancelBookingCommand(id: string, reason: string) { return command(`/bookings/${encodeURIComponent(id)}`, "DELETE", { reason }); }
export async function createRequestCommand(input: Record<string, unknown>) { return command("/requests", "POST", input); }
export async function reviewRequestCommand(id: string, input: Record<string, unknown>) { return command(`/requests/${encodeURIComponent(id)}/review`, "POST", input); }
export async function assignmentCommand(path: string, input: Record<string, unknown>) { return command(path, "POST", input); }
export async function lessonCommand(path: string, method: "POST" | "PATCH", input?: Record<string, unknown>) { return command(path, method, input); }

export async function mutateSchool(path: string, method: CommandMethod, body?: Record<string, unknown>) {
  const result = await command(path, method, body);
  await refreshSchoolAfterCommand();
  return result;
}
