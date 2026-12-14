import { and, eq, gte, lte, or, sql } from "drizzle-orm";
import {
  absences,
  creditEntries,
  emailDeliveries,
  lessons,
  ratings,
  userPreferences,
  users,
} from "../db/schema.js";
import type { DbOrTx } from "../lib/db-handle.js";
import type {
  PlannerInput,
  PlannerDelivery,
} from "../lib/notification-planner.js";
import { normalizePreferences } from "../lib/preferences.js";
import { localDateRange } from "../lib/zoned-time.js";

/**
 * Drizzle adapter for the pure planner. `load` gathers one snapshot; the runner
 * sends from the plan and calls `record` only after a successful send, so a
 * failed delivery is retried on the next run.
 */

/** Local calendar days the weekly summary looks back and ahead. */
export const NOTIFICATION_RANGE_DAYS = 7;
/** The new-booking alert looks back this many hours from `now`. */
export const NEW_BOOKING_LOOKBACK_HOURS = 24;
/** Deliveries older than this cannot affect planning (weekly gap is 6 days). */
const DELIVERY_RETENTION_DAYS = 7;

export type NotificationStore = {
  load(now: Date): Promise<PlannerInput>;
  record(delivery: Omit<PlannerDelivery, "sentAt">): Promise<void>;
};

export function createNotificationStore(
  db: DbOrTx,
  timeZone: string,
): NotificationStore {
  return {
    async load(now) {
      const { from, to } = localDateRange(
        now,
        timeZone,
        NOTIFICATION_RANGE_DAYS,
        NOTIFICATION_RANGE_DAYS,
      );
      const bookingCutoff = new Date(
        now.getTime() - NEW_BOOKING_LOOKBACK_HOURS * 3_600_000,
      );
      const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
      const deliveriesSince = new Date(
        now.getTime() - DELIVERY_RETENTION_DAYS * 86_400_000,
      );

      const userRows = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          status: users.status,
          preferences: userPreferences.preferences,
        })
        .from(users)
        .leftJoin(userPreferences, eq(userPreferences.userId, users.id));

      const lessonRows = await db
        .select({
          id: lessons.id,
          teacherId: lessons.teacherId,
          studentId: lessons.studentId,
          date: lessons.date,
          time: lessons.time,
          endTime: lessons.endTime,
          title: lessons.title,
          status: lessons.status,
          meetingUrl: lessons.meetingUrl,
          createdAt: lessons.createdAt,
        })
        .from(lessons)
        .where(
          or(
            and(gte(lessons.date, from), lte(lessons.date, to)),
            gte(lessons.createdAt, bookingCutoff),
          ),
        );

      const absenceRows = await db
        .select({
          teacherId: absences.teacherId,
          reportedAt: absences.reportedAt,
        })
        .from(absences)
        .where(gte(absences.reportedAt, weekAgo));

      const ratingRows = await db
        .select({
          teacherId: ratings.teacherId,
          score: ratings.score,
          createdAt: ratings.createdAt,
        })
        .from(ratings)
        .where(gte(ratings.createdAt, weekAgo));

      const creditRows = await db
        .select({
          studentId: creditEntries.studentId,
          hours: sql<string | null>`sum(${creditEntries.hours})`,
        })
        .from(creditEntries)
        .groupBy(creditEntries.studentId);

      const deliveryRows = await db
        .select({
          userId: emailDeliveries.userId,
          kind: emailDeliveries.kind,
          targetKey: emailDeliveries.targetKey,
          sentAt: emailDeliveries.sentAt,
        })
        .from(emailDeliveries)
        .where(gte(emailDeliveries.sentAt, deliveriesSince));

      const creditsByStudent: Record<string, number> = {};
      for (const row of creditRows) {
        creditsByStudent[row.studentId] = Number(row.hours ?? 0);
      }

      return {
        now,
        timeZone,
        users: userRows.map((row) => ({
          id: row.id,
          name: row.name,
          email: row.email,
          role: row.role,
          status: row.status,
          preferences: normalizePreferences(row.preferences),
        })),
        lessons: lessonRows,
        absences: absenceRows,
        ratings: ratingRows,
        creditsByStudent,
        deliveries: deliveryRows,
      };
    },

    async record(delivery) {
      await db
        .insert(emailDeliveries)
        .values({
          userId: delivery.userId,
          kind: delivery.kind,
          targetKey: delivery.targetKey,
        })
        .onConflictDoNothing();
    },
  };
}
