import type { UserPreferences } from "./preferences.js";
import {
  localDateString,
  localWeekdayShort,
  zonedWallClockToInstant,
} from "./zoned-time.js";

/**
 * Pure notification planning: no database, mailer, clock or filesystem. The job
 * runner loads a snapshot, calls `planNotifications`, then sends and records the
 * candidates. Keeping this pure makes the windows, gating and dedup testable
 * with a fake clock.
 */

export const DELIVERY_KINDS = [
  "lesson_reminder_24h",
  "lesson_reminder_1h",
  "new_booking",
  "weekly_summary",
] as const;

export type DeliveryKind = (typeof DELIVERY_KINDS)[number];

export const REMINDER_24H_WINDOW_MINUTES = { before: 25 * 60, after: 23 * 60 };
export const REMINDER_1H_WINDOW_MINUTES = { before: 90, after: 30 };
export const NEW_BOOKING_LOOKBACK_HOURS = 24;
export const WEEKLY_SUMMARY_MIN_GAP_DAYS = 6;

const GATE_BY_KIND: Record<DeliveryKind, keyof UserPreferences> = {
  lesson_reminder_24h: "lessonReminders",
  lesson_reminder_1h: "lessonReminders",
  new_booking: "newBookingAlerts",
  weekly_summary: "weeklySummary",
};

type Role = "admin" | "manager" | "teacher" | "student";
type UserStatus = "active" | "paused" | "inactive" | "archived" | "invited";
type LessonStatus = "scheduled" | "live" | "completed" | "cancelled";

export type PlannerUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  preferences: UserPreferences;
};

export type PlannerLesson = {
  id: string;
  teacherId: string;
  studentId: string;
  date: string;
  time: string;
  endTime: string;
  title: string;
  status: LessonStatus;
  meetingUrl: string | null;
  createdAt: Date;
};

export type PlannerAbsence = {
  teacherId: string;
  reportedAt: Date;
};

export type PlannerRating = {
  teacherId: string;
  score: number;
  createdAt: Date;
};

export type PlannerDelivery = {
  userId: string;
  kind: string;
  targetKey: string;
  sentAt: Date;
};

export type PlannerInput = {
  now: Date;
  timeZone: string;
  users: PlannerUser[];
  lessons: PlannerLesson[];
  absences: PlannerAbsence[];
  ratings: PlannerRating[];
  creditsByStudent: Record<string, number>;
  deliveries: PlannerDelivery[];
};

export type PlannedRecipient = {
  userId: string;
  name: string;
  email: string;
  role: "teacher" | "student";
};

export type PlannedLesson = {
  id: string;
  title: string;
  date: string;
  time: string;
  endTime: string;
  teacherName: string;
  studentName: string;
  meetingUrl: string | null;
};

export type PlannedWeeklySummary = {
  role: "student" | "teacher";
  completed: number;
  upcoming?: number;
  creditsLeft?: number;
  absences?: number;
  averageRating?: number | null;
};

export type PlannedNotification = {
  userId: string;
  kind: DeliveryKind;
  targetKey: string;
  recipient: PlannedRecipient;
  lesson?: PlannedLesson;
  weekly?: PlannedWeeklySummary;
};

const DAY_MS = 86_400_000;

function deliveryKey(userId: string, kind: string, targetKey: string): string {
  return `${userId}\u0000${kind}\u0000${targetKey}`;
}

function optedIn(user: PlannerUser, kind: DeliveryKind): boolean {
  return (
    user.status === "active" &&
    user.email.trim().length > 0 &&
    user.preferences.emailNotifications &&
    user.preferences[GATE_BY_KIND[kind]] === true
  );
}

function recipientOf(user: PlannerUser): PlannedRecipient {
  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    role: user.role === "teacher" ? "teacher" : "student",
  };
}

function inWindow(
  start: Date,
  now: Date,
  afterMinutes: number,
  beforeMinutes: number,
): boolean {
  const delta = start.getTime() - now.getTime();
  return delta >= afterMinutes * 60_000 && delta <= beforeMinutes * 60_000;
}

function validJoinUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Plan every email the current snapshot justifies, newest-independent and
 * sorted by kind, user and target for deterministic output.
 */
export function planNotifications(input: PlannerInput): PlannedNotification[] {
  const { now, timeZone, users, lessons, absences, ratings, creditsByStudent } =
    input;
  const usersById = new Map(users.map((user) => [user.id, user]));
  const delivered = new Set(
    input.deliveries.map((delivery) =>
      deliveryKey(delivery.userId, delivery.kind, delivery.targetKey),
    ),
  );
  const latestWeeklyByUser = new Map<string, Date>();
  for (const delivery of input.deliveries) {
    if (delivery.kind !== "weekly_summary") continue;
    const current = latestWeeklyByUser.get(delivery.userId);
    if (!current || delivery.sentAt > current) {
      latestWeeklyByUser.set(delivery.userId, delivery.sentAt);
    }
  }

  const lessonStarts = new Map<string, Date>();
  for (const lesson of lessons) {
    lessonStarts.set(
      lesson.id,
      zonedWallClockToInstant(lesson.date, lesson.time, timeZone),
    );
  }

  const planned: PlannedNotification[] = [];
  const add = (candidate: PlannedNotification): void => {
    if (
      delivered.has(
        deliveryKey(candidate.userId, candidate.kind, candidate.targetKey),
      )
    ) {
      return;
    }
    planned.push(candidate);
  };

  for (const lesson of lessons) {
    if (lesson.status !== "scheduled" && lesson.status !== "live") continue;
    const start = lessonStarts.get(lesson.id);
    if (!start) continue;

    const teacher = usersById.get(lesson.teacherId);
    const student = usersById.get(lesson.studentId);
    const payload: PlannedLesson = {
      id: lesson.id,
      title: lesson.title,
      date: lesson.date,
      time: lesson.time,
      endTime: lesson.endTime,
      teacherName: teacher?.name ?? "Teacher",
      studentName: student?.name ?? "Student",
      meetingUrl: validJoinUrl(lesson.meetingUrl),
    };

    const is24h = inWindow(
      start,
      now,
      REMINDER_24H_WINDOW_MINUTES.after,
      REMINDER_24H_WINDOW_MINUTES.before,
    );
    const is1h = inWindow(
      start,
      now,
      REMINDER_1H_WINDOW_MINUTES.after,
      REMINDER_1H_WINDOW_MINUTES.before,
    );

    for (const user of [teacher, student]) {
      if (!user) continue;
      if (is24h && optedIn(user, "lesson_reminder_24h")) {
        add({
          userId: user.id,
          kind: "lesson_reminder_24h",
          targetKey: lesson.id,
          recipient: recipientOf(user),
          lesson: payload,
        });
      }
      if (is1h && optedIn(user, "lesson_reminder_1h")) {
        const sent24h = delivered.has(
          deliveryKey(user.id, "lesson_reminder_24h", lesson.id),
        );
        if (sent24h) {
          add({
            userId: user.id,
            kind: "lesson_reminder_1h",
            targetKey: lesson.id,
            recipient: recipientOf(user),
            lesson: payload,
          });
        }
      }
    }

    const createdWithinLookback =
      lesson.createdAt.getTime() >=
      now.getTime() - NEW_BOOKING_LOOKBACK_HOURS * 3_600_000;
    if (teacher && createdWithinLookback && optedIn(teacher, "new_booking")) {
      add({
        userId: teacher.id,
        kind: "new_booking",
        targetKey: lesson.id,
        recipient: recipientOf(teacher),
        lesson: payload,
      });
    }
  }

  if (localWeekdayShort(now, timeZone) === "Mon") {
    const targetKey = `weekly:${localDateString(now, timeZone)}`;
    const weekAgo = now.getTime() - 7 * DAY_MS;
    const weekAhead = now.getTime() + 7 * DAY_MS;

    for (const user of users) {
      if (user.role !== "student" && user.role !== "teacher") continue;
      if (!optedIn(user, "weekly_summary")) continue;
      const lastWeekly = latestWeeklyByUser.get(user.id);
      if (
        lastWeekly &&
        now.getTime() - lastWeekly.getTime() <
          WEEKLY_SUMMARY_MIN_GAP_DAYS * DAY_MS
      ) {
        continue;
      }

      let completed = 0;
      let upcoming = 0;
      for (const lesson of lessons) {
        if (
          (user.role === "student" && lesson.studentId !== user.id) ||
          (user.role === "teacher" && lesson.teacherId !== user.id)
        ) {
          continue;
        }
        const start = lessonStarts.get(lesson.id);
        if (!start) continue;
        const at = start.getTime();
        if (lesson.status === "completed" && at >= weekAgo && at <= now.getTime()) {
          completed += 1;
        } else if (
          (lesson.status === "scheduled" || lesson.status === "live") &&
          at > now.getTime() &&
          at <= weekAhead
        ) {
          upcoming += 1;
        }
      }

      const weekly: PlannedWeeklySummary =
        user.role === "student"
          ? {
              role: "student",
              completed,
              upcoming,
              creditsLeft: creditsByStudent[user.id] ?? 0,
            }
          : {
              role: "teacher",
              completed,
              absences: absences.filter(
                (absence) =>
                  absence.teacherId === user.id &&
                  absence.reportedAt.getTime() >= weekAgo,
              ).length,
              averageRating: averageRating(ratings, user.id, weekAgo),
            };

      add({
        userId: user.id,
        kind: "weekly_summary",
        targetKey,
        recipient: recipientOf(user),
        weekly,
      });
    }
  }

  return planned.sort(
    (left, right) =>
      left.kind.localeCompare(right.kind) ||
      left.userId.localeCompare(right.userId) ||
      left.targetKey.localeCompare(right.targetKey),
  );
}

function averageRating(
  ratings: PlannerRating[],
  teacherId: string,
  since: number,
): number | null {
  const scores = ratings
    .filter(
      (rating) =>
        rating.teacherId === teacherId && rating.createdAt.getTime() >= since,
    )
    .map((rating) => rating.score);
  if (scores.length === 0) return null;
  const total = scores.reduce((sum, score) => sum + score, 0);
  return Math.round((total / scores.length) * 10) / 10;
}
