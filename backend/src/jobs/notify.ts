import { maskEmail, type Mailer } from "../lib/mailer.js";
import {
  renderNewBookingEmail,
  renderReminderEmail,
  renderWeeklySummaryEmail,
} from "../lib/notification-emails.js";
import type { RenderedEmail } from "../lib/invite-email.js";
import {
  planNotifications,
  type DeliveryKind,
  type PlannedNotification,
} from "../lib/notification-planner.js";
import type { NotificationStore } from "./notification-store.js";

/**
 * Notification job runner: load a snapshot, plan, send, then record. A failed
 * send writes no delivery row, so the next run retries it. Nothing here opens a
 * database connection or reads `process.env`; the route and CLI wire those in.
 */

export type NotifyLogger = {
  info: (obj: object, message?: string) => void;
  warn: (obj: object, message?: string) => void;
};

export type NotifyJobOptions = {
  store: NotificationStore;
  mailer: Mailer;
  schoolName: string;
  now: Date;
  logger?: NotifyLogger;
  dryRun?: boolean;
  /** Only these kinds (default: every kind). */
  kinds?: readonly DeliveryKind[];
  /** Cap how many emails this run sends (default: no cap). */
  limit?: number;
};

export type NotifyPreview = {
  userId: string;
  kind: DeliveryKind;
  targetKey: string;
};

export type NotifyJobResult = {
  createdAt: string;
  dryRun: boolean;
  planned: number;
  selected: number;
  sent: number;
  failed: number;
  skipped: number;
  preview: NotifyPreview[];
};

function render(
  notification: PlannedNotification,
  schoolName: string,
): RenderedEmail | null {
  if (notification.kind === "lesson_reminder_24h" || notification.kind === "lesson_reminder_1h") {
    if (!notification.lesson) return null;
    return renderReminderEmail({
      name: notification.recipient.name,
      role: notification.recipient.role,
      schoolName,
      lesson: notification.lesson,
      hoursUntil: notification.kind === "lesson_reminder_1h" ? 1 : 24,
    });
  }
  if (notification.kind === "new_booking") {
    if (!notification.lesson) return null;
    return renderNewBookingEmail({
      name: notification.recipient.name,
      schoolName,
      lesson: notification.lesson,
    });
  }
  if (!notification.weekly) return null;
  return renderWeeklySummaryEmail({
    name: notification.recipient.name,
    schoolName,
    ...notification.weekly,
  });
}

export async function runNotifyJob({
  store,
  mailer,
  schoolName,
  now,
  logger,
  dryRun = false,
  kinds,
  limit,
}: NotifyJobOptions): Promise<NotifyJobResult> {
  const input = await store.load(now);
  const planned = planNotifications(input);
  const allowed = kinds ? new Set<DeliveryKind>(kinds) : null;
  const filtered = allowed
    ? planned.filter((notification) => allowed.has(notification.kind))
    : planned;
  const selected =
    typeof limit === "number" && limit >= 0 ? filtered.slice(0, limit) : filtered;

  const result: NotifyJobResult = {
    createdAt: now.toISOString(),
    dryRun,
    planned: planned.length,
    selected: selected.length,
    sent: 0,
    failed: 0,
    skipped: planned.length - selected.length,
    preview: selected.map(({ userId, kind, targetKey }) => ({
      userId,
      kind,
      targetKey,
    })),
  };
  if (dryRun) return result;

  for (const notification of selected) {
    const rendered = render(notification, schoolName);
    if (!rendered) {
      logger?.warn(
        { kind: notification.kind, userId: notification.userId },
        "notification skipped: incomplete plan entry",
      );
      result.failed += 1;
      continue;
    }

    try {
      await mailer.send({
        to: notification.recipient.email,
        subject: rendered.subject,
        text: rendered.text,
        html: rendered.html,
      });
    } catch (error) {
      result.failed += 1;
      logger?.warn(
        {
          kind: notification.kind,
          userId: notification.userId,
          to: maskEmail(notification.recipient.email),
          error:
            error instanceof Error ? error.name : "UnknownNotificationError",
        },
        "notification email failed; it will be retried",
      );
      continue;
    }

    await store.record({
      userId: notification.userId,
      kind: notification.kind,
      targetKey: notification.targetKey,
    });
    result.sent += 1;
  }

  logger?.info(
    {
      planned: result.planned,
      selected: result.selected,
      sent: result.sent,
      failed: result.failed,
    },
    "notification job finished",
  );
  return result;
}
