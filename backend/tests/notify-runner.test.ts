import { describe, expect, it } from "vitest";
import { createArrayMailer } from "../src/lib/mailer";
import { DEFAULT_PREFERENCES } from "../src/lib/preferences";
import type {
  PlannerDelivery,
  PlannerInput,
  PlannerLesson,
  PlannerUser,
} from "../src/lib/notification-planner";
import type { NotificationStore } from "../src/jobs/notification-store";
import { runNotifyJob } from "../src/jobs/notify";

const schoolName = "Lumina ESL";
const now = new Date("2026-12-15T00:00:00.000Z");

const teacher: PlannerUser = {
  id: "11111111-1111-1111-1111-111111111111",
  name: "Alex Johnson",
  email: "teacher@lumina.school",
  role: "teacher",
  status: "active",
  preferences: { ...DEFAULT_PREFERENCES },
};

const student: PlannerUser = {
  id: "22222222-2222-2222-2222-222222222222",
  name: "Mia Chen",
  email: "student@lumina.school",
  role: "student",
  status: "active",
  preferences: { ...DEFAULT_PREFERENCES },
};

const lesson: PlannerLesson = {
  id: "33333333-3333-3333-3333-333333333333",
  teacherId: teacher.id,
  studentId: student.id,
  date: "2026-12-16",
  time: "08:00",
  endTime: "08:25",
  title: "Business English",
  status: "scheduled",
  meetingUrl: "https://meet.example.com/lesson",
  createdAt: new Date("2026-12-14T12:00:00.000Z"),
};

function memoryStore(
  base: Partial<PlannerInput> = {},
): NotificationStore & { deliveryRows: PlannerDelivery[] } {
  const deliveryRows: PlannerDelivery[] = [];
  return {
    deliveryRows,
    async load(at) {
      return {
        now: at,
        timeZone: "Asia/Singapore",
        users: [teacher, student],
        lessons: [lesson],
        absences: [],
        ratings: [],
        creditsByStudent: { [student.id]: 8 },
        ...base,
        deliveries: [...(base.deliveries ?? []), ...deliveryRows],
      };
    },
    async record(delivery) {
      deliveryRows.push({ ...delivery, sentAt: now });
    },
  };
}

describe("runNotifyJob", () => {
  it("plans without sending or recording in dry-run mode", async () => {
    const store = memoryStore();
    const mailer = createArrayMailer();
    const result = await runNotifyJob({
      store,
      mailer,
      schoolName,
      now,
      dryRun: true,
      kinds: ["lesson_reminder_24h"],
    });

    expect(result).toMatchObject({
      dryRun: true,
      planned: 3,
      selected: 2,
      sent: 0,
      failed: 0,
      skipped: 1,
    });
    expect(result.preview).toHaveLength(2);
    expect(mailer.outbox).toHaveLength(0);
    expect(store.deliveryRows).toHaveLength(0);
  });

  it("records each successful send and stays idempotent on the next run", async () => {
    const store = memoryStore();
    const mailer = createArrayMailer();
    const options = {
      store,
      mailer,
      schoolName,
      now,
      kinds: ["lesson_reminder_24h"] as const,
    };

    const first = await runNotifyJob({ ...options });
    expect(first).toMatchObject({ sent: 2, failed: 0 });
    expect(mailer.outbox).toHaveLength(2);
    expect(store.deliveryRows).toHaveLength(2);

    const second = await runNotifyJob({ ...options });
    expect(second).toMatchObject({ planned: 1, selected: 0, sent: 0 });
    expect(mailer.outbox).toHaveLength(2);
  });

  it("does not record a failed send so the next run retries it", async () => {
    const store = memoryStore();
    const mailer = createArrayMailer();
    mailer.failNext(new Error("smtp unavailable"));
    const options = {
      store,
      mailer,
      schoolName,
      now,
      kinds: ["new_booking"] as const,
    };

    const failed = await runNotifyJob({ ...options });
    expect(failed).toMatchObject({ planned: 3, selected: 1, sent: 0, failed: 1 });
    expect(store.deliveryRows).toHaveLength(0);

    const retried = await runNotifyJob({ ...options });
    expect(retried).toMatchObject({ sent: 1, failed: 0 });
    expect(store.deliveryRows).toEqual([
      expect.objectContaining({
        userId: teacher.id,
        kind: "new_booking",
        targetKey: lesson.id,
      }),
    ]);
  });

  it("caps sends with the limit and reports the remainder as skipped", async () => {
    const store = memoryStore();
    const mailer = createArrayMailer();
    const result = await runNotifyJob({
      store,
      mailer,
      schoolName,
      now,
      kinds: ["lesson_reminder_24h"],
      limit: 1,
    });

    expect(result).toMatchObject({ planned: 3, selected: 1, sent: 1, skipped: 2 });
    expect(mailer.outbox).toHaveLength(1);
  });

  it("filters to requested kinds before applying the limit", async () => {
    const store = memoryStore();
    const mailer = createArrayMailer();
    const result = await runNotifyJob({
      store,
      mailer,
      schoolName,
      now,
      kinds: ["new_booking"],
    });

    expect(result.planned).toBe(3);
    expect(result.selected).toBe(1);
    expect(result.preview[0]).toMatchObject({
      kind: "new_booking",
      userId: teacher.id,
    });
  });
});
