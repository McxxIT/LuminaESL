import { escapeHtml } from "./email-html.js";
import { sanitizeDisplayName, type RenderedEmail } from "./invite-email.js";

/**
 * Notification email templates. They reuse the invite escaping/sanitizing
 * helpers and the admin's saved school name. No logo (backlog item), and a join
 * link is included only for an absolute http(s) `meetingUrl`.
 */

const CONTROL_OR_INVISIBLE = /[\p{Cc}\p{Cf}]/gu;

/** Display-only cleaning for free text (lesson titles): no controls, one line. */
export function sanitizeEmailText(value: string): string {
  const cleaned = value
    .normalize("NFKC")
    .replace(CONTROL_OR_INVISIBLE, " ")
    .replace(/\s+/g, " ")
    .trim();
  const capped = Array.from(cleaned).slice(0, 120).join("");
  return capped.length > 0 ? capped : "Lesson";
}

function joinUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

export type NotificationLesson = {
  title: string;
  date: string;
  time: string;
  endTime: string;
  teacherName: string;
  studentName: string;
  meetingUrl: string | null;
};

export type ReminderEmailInput = {
  name: string;
  role: "teacher" | "student";
  schoolName: string;
  lesson: NotificationLesson;
  hoursUntil: 24 | 1;
};

export type NewBookingEmailInput = {
  name: string;
  schoolName: string;
  lesson: NotificationLesson;
};

export type WeeklySummaryEmailInput = {
  name: string;
  role: "teacher" | "student";
  schoolName: string;
  completed: number;
  upcoming?: number;
  creditsLeft?: number;
  absences?: number;
  averageRating?: number | null;
};

function lessonWhen(lesson: NotificationLesson): string {
  return `${lesson.date} ${lesson.time}–${lesson.endTime}`;
}

/**
 * 24-hour or 1-hour lesson reminder. The counterpart name tells the recipient
 * who they are meeting; the join link is optional.
 */
export function renderReminderEmail({
  name,
  role,
  schoolName,
  lesson,
  hoursUntil,
}: ReminderEmailInput): RenderedEmail {
  const safeName = sanitizeDisplayName(name);
  const safeSchool = sanitizeDisplayName(schoolName);
  const safeTitle = sanitizeEmailText(lesson.title);
  const counterpart =
    role === "teacher" ? lesson.studentName : lesson.teacherName;
  const safeCounterpart = sanitizeDisplayName(counterpart);
  const when = lessonWhen(lesson);
  const window = hoursUntil === 1 ? "in about 1 hour" : "in about 24 hours";
  const link = joinUrl(lesson.meetingUrl);

  const subject = `Reminder: ${safeTitle} ${window}`;
  const intro =
    role === "teacher"
      ? `You are teaching ${safeCounterpart} ${window}.`
      : `You are learning with ${safeCounterpart} ${window}.`;
  const text = [
    `Hello ${safeName},`,
    "",
    intro,
    "",
    `${safeTitle}`,
    `${when}`,
    "",
    ...(link
      ? ["Join the lesson here:", link, ""]
      : ["Open the lesson in the workspace to join.", ""]),
    `This reminder comes from ${safeSchool}. Change email preferences in Settings.`,
  ].join("\n");
  const safeLink = link ? escapeHtml(link) : null;
  const html = [
    `<p>Hello ${escapeHtml(safeName)},</p>`,
    `<p>${escapeHtml(intro)}</p>`,
    `<p><strong>${escapeHtml(safeTitle)}</strong><br>${escapeHtml(when)}</p>`,
    ...(safeLink
      ? [`<p>Join the lesson here:<br><a href="${safeLink}">${safeLink}</a></p>`]
      : ["<p>Open the lesson in the workspace to join.</p>"]),
    `<p>This reminder comes from ${escapeHtml(safeSchool)}. Change email preferences in Settings.</p>`,
  ].join("\n");
  return { subject, text, html };
}

/** Teacher alert for a lesson booked (or rescheduled) in the last day. */
export function renderNewBookingEmail({
  name,
  schoolName,
  lesson,
}: NewBookingEmailInput): RenderedEmail {
  const safeName = sanitizeDisplayName(name);
  const safeSchool = sanitizeDisplayName(schoolName);
  const safeTitle = sanitizeEmailText(lesson.title);
  const safeStudent = sanitizeDisplayName(lesson.studentName);
  const when = lessonWhen(lesson);
  const subject = `New booking: ${safeTitle}`;
  const text = [
    `Hello ${safeName},`,
    "",
    `A lesson was just booked with ${safeStudent}.`,
    "",
    `${safeTitle}`,
    `${when}`,
    "",
    `Review the lesson in ${safeSchool}. Change email preferences in Settings.`,
  ].join("\n");
  const html = [
    `<p>Hello ${escapeHtml(safeName)},</p>`,
    `<p>A lesson was just booked with ${escapeHtml(safeStudent)}.</p>`,
    `<p><strong>${escapeHtml(safeTitle)}</strong><br>${escapeHtml(when)}</p>`,
    `<p>Review the lesson in ${escapeHtml(safeSchool)}. Change email preferences in Settings.</p>`,
  ].join("\n");
  return { subject, text, html };
}

/**
 * Weekly Monday summary. Students see completed/upcoming lessons and credits
 * left; teachers see completed lessons, absences, and their average rating.
 * No lesson notes, rating comments, or guardian details.
 */
export function renderWeeklySummaryEmail({
  name,
  role,
  schoolName,
  completed,
  upcoming,
  creditsLeft,
  absences,
  averageRating,
}: WeeklySummaryEmailInput): RenderedEmail {
  const safeName = sanitizeDisplayName(name);
  const safeSchool = sanitizeDisplayName(schoolName);
  const subject = `Your ${safeSchool} week at a glance`;
  const lines =
    role === "student"
      ? [
          `Lessons completed last week: ${completed}`,
          `Lessons coming up: ${upcoming ?? 0}`,
          `Lesson credits left: ${creditsLeft ?? 0}`,
        ]
      : [
          `Lessons completed last week: ${completed}`,
          `Absences reported last week: ${absences ?? 0}`,
          `Average rating last week: ${
            averageRating == null ? "not rated yet" : averageRating.toFixed(1)
          }`,
        ];
  const text = [
    `Hello ${safeName},`,
    "",
    `Here is your week at ${safeSchool}.`,
    "",
    ...lines,
    "",
    "Change email preferences in Settings.",
  ].join("\n");
  const html = [
    `<p>Hello ${escapeHtml(safeName)},</p>`,
    `<p>Here is your week at ${escapeHtml(safeSchool)}.</p>`,
    `<ul>${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>`,
    "<p>Change email preferences in Settings.</p>",
  ].join("\n");
  return { subject, text, html };
}
