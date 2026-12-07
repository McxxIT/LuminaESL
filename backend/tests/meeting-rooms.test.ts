import { describe, expect, it, vi } from "vitest";
import { envSchema } from "../src/config/env";
import { lessons, teacherProfiles } from "../src/db/schema";
import type { DbOrTx } from "../src/lib/db-handle";
import {
  attachMeetingRoom,
  dailyRoomWindow,
  isHttpUrl,
  meetingConfigFromEnv,
  resolveMeetingRoom,
  type MeetingRoomConfig,
} from "../src/lib/meeting-rooms";
import { slotStartDate } from "../src/lib/time";

const lesson = {
  id: "11111111-1111-1111-1111-111111111111",
  teacherId: "22222222-2222-2222-2222-222222222222",
  date: "2026-12-07",
  time: "10:00",
  endTime: "10:25",
};

const dailyConfig: MeetingRoomConfig = {
  provider: "daily",
  dailyApiKey: "daily-test-key",
  expiryGraceMinutes: 15,
  openEarlyMinutes: 5,
};

const staticConfig: MeetingRoomConfig = {
  provider: "static",
  dailyApiKey: null,
  expiryGraceMinutes: 15,
  openEarlyMinutes: 5,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("meeting provider selection", () => {
  it("creates a Daily room sized around the lesson window", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ name: "esl-abc", url: "https://demo.daily.co/esl-abc" }),
    );

    const room = await resolveMeetingRoom({
      lesson,
      config: dailyConfig,
      teacherMeetingUrl: "https://meet.example.com/teacher",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(room).toEqual({
      meetingUrl: "https://demo.daily.co/esl-abc",
      provider: "daily",
      externalRoomId: "esl-abc",
    });

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({
      authorization: "Bearer daily-test-key",
    });
    const body = JSON.parse(String(init.body)) as {
      name: string;
      properties: { exp: number; nbf: number };
    };
    const expected = dailyRoomWindow(lesson, dailyConfig);
    expect(body.properties.exp).toBe(expected.exp);
    expect(body.properties.nbf).toBe(expected.nbf);
    expect(body.name).toMatch(/^esl-/);
  });

  it("falls back to the teacher's room when Daily fails", async () => {
    const onError = vi.fn();
    const room = await resolveMeetingRoom({
      lesson,
      config: dailyConfig,
      teacherMeetingUrl: "https://meet.example.com/teacher",
      fetchImpl: vi.fn(async () => jsonResponse({}, 500)) as unknown as typeof fetch,
      onError,
    });

    expect(onError).toHaveBeenCalledTimes(1);
    expect(room).toEqual({
      meetingUrl: "https://meet.example.com/teacher",
      provider: "static",
      externalRoomId: null,
    });
  });

  it("returns null when the provider fails and there is no teacher room", async () => {
    const onError = vi.fn();
    const room = await resolveMeetingRoom({
      lesson,
      config: dailyConfig,
      teacherMeetingUrl: null,
      fetchImpl: vi.fn(async () => {
        throw new Error("network down");
      }) as unknown as typeof fetch,
      onError,
    });

    expect(room).toBeNull();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it("never calls Daily when the provider is static", async () => {
    const fetchImpl = vi.fn();
    const room = await resolveMeetingRoom({
      lesson,
      config: staticConfig,
      teacherMeetingUrl: "https://meet.example.com/teacher",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(room?.provider).toBe("static");
  });

  it("ignores a teacher value that is not an http(s) URL", async () => {
    for (const teacherMeetingUrl of ["ESL-1234", "javascript:alert(1)", "ftp://files.example"]) {
      const room = await resolveMeetingRoom({
        lesson,
        config: staticConfig,
        teacherMeetingUrl,
      });
      expect(room, teacherMeetingUrl).toBeNull();
    }
  });
});

describe("dailyRoomWindow", () => {
  it("expires after the lesson end plus the grace period and opens early", () => {
    const { exp, nbf } = dailyRoomWindow(lesson, dailyConfig);
    const end = slotStartDate(lesson.date, lesson.endTime).getTime();
    const start = slotStartDate(lesson.date, lesson.time).getTime();
    expect(exp * 1000).toBe(end + 15 * 60_000);
    expect(nbf * 1000).toBe(start - 5 * 60_000);
  });
});

describe("isHttpUrl", () => {
  it("accepts only absolute http(s) URLs", () => {
    expect(isHttpUrl("https://meet.jit.si/room")).toBe(true);
    expect(isHttpUrl("http://localhost:3000/room")).toBe(true);
    expect(isHttpUrl("  https://meet.jit.si/room  ")).toBe(true);
    expect(isHttpUrl("meet.jit.si/room")).toBe(false);
    expect(isHttpUrl("//meet.jit.si/room")).toBe(false);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("")).toBe(false);
    expect(isHttpUrl(null)).toBe(false);
  });
});

describe("meetingConfigFromEnv", () => {
  it("defaults to the static provider with a 15 minute grace window", () => {
    expect(meetingConfigFromEnv({})).toEqual({
      provider: "static",
      dailyApiKey: null,
      expiryGraceMinutes: 15,
      openEarlyMinutes: 5,
    });
  });

  it("reads the configured provider and overrides", () => {
    expect(
      meetingConfigFromEnv({
        MEETING_PROVIDER: "daily",
        DAILY_API_KEY: "key",
        MEETING_ROOM_EXPIRY_GRACE_MINUTES: 30,
        MEETING_ROOM_OPEN_EARLY_MINUTES: 10,
      }),
    ).toEqual({
      provider: "daily",
      dailyApiKey: "key",
      expiryGraceMinutes: 30,
      openEarlyMinutes: 10,
    });
  });

  it("rejects daily without an API key in the env schema", () => {
    const base = {
      DATABASE_URL: "postgres://x@localhost/x",
      JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
    };
    const missing = envSchema.safeParse({ ...base, MEETING_PROVIDER: "daily" });
    expect(missing.success).toBe(false);
    if (!missing.success) {
      expect(missing.error.issues.some((issue) => issue.path.includes("DAILY_API_KEY"))).toBe(true);
    }
    expect(
      envSchema.safeParse({ ...base, MEETING_PROVIDER: "daily", DAILY_API_KEY: "key" }).success,
    ).toBe(true);
  });
});

type FakeDbOptions = {
  existingUrl?: string | null;
  teacherUrl?: string | null;
};

function fakeDb({ existingUrl = null, teacherUrl = null }: FakeDbOptions = {}) {
  const updates: Record<string, unknown>[] = [];
  const db = {
    select: () => ({
      from: (table: unknown) => ({
        where: () => ({
          limit: async () => {
            if (table === lessons) return [{ meetingUrl: existingUrl }];
            if (table === teacherProfiles) return [{ meetingUrl: teacherUrl }];
            return [];
          },
        }),
      }),
    }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        updates.push(values);
        return {
          where: () => ({
            returning: async () => [{ id: lesson.id }],
          }),
        };
      },
    }),
  };
  return { db: db as unknown as DbOrTx, updates };
}

describe("attachMeetingRoom", () => {
  it("persists a resolved room on a lesson without a link", async () => {
    const { db, updates } = fakeDb({ teacherUrl: "https://meet.example.com/teacher" });

    const room = await attachMeetingRoom(db, {
      lesson,
      config: staticConfig,
    });

    expect(room?.meetingUrl).toBe("https://meet.example.com/teacher");
    expect(updates).toHaveLength(1);
    expect(updates[0]).toMatchObject({
      meetingUrl: "https://meet.example.com/teacher",
      meetingProvider: "static",
      externalRoomId: null,
    });
  });

  it("is idempotent: an existing link is left alone", async () => {
    const { db, updates } = fakeDb({
      existingUrl: "https://meet.example.com/old",
      teacherUrl: "https://meet.example.com/new",
    });

    const room = await attachMeetingRoom(db, { lesson, config: staticConfig });

    expect(room).toBeNull();
    expect(updates).toHaveLength(0);
  });

  it("replaces an existing link when asked", async () => {
    const { db, updates } = fakeDb({
      existingUrl: "https://meet.example.com/old",
      teacherUrl: "https://meet.example.com/new",
    });

    const room = await attachMeetingRoom(db, {
      lesson,
      config: staticConfig,
      replace: true,
    });

    expect(room?.meetingUrl).toBe("https://meet.example.com/new");
    expect(updates).toHaveLength(1);
  });

  it("writes nothing when no room can be resolved", async () => {
    const { db, updates } = fakeDb();

    const room = await attachMeetingRoom(db, { lesson, config: staticConfig });

    expect(room).toBeNull();
    expect(updates).toHaveLength(0);
  });
});
