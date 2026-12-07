import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Env } from "../config/env.js";
import { lessons, teacherProfiles } from "../db/schema.js";
import type { DbOrTx } from "./db-handle.js";
import { slotStartDate } from "./time.js";

/**
 * Lesson video rooms. `daily` creates a throwaway room through the Daily.co REST
 * API (free plan), `static` reuses the teacher's personal room URL. Resolution
 * never throws: a provider failure falls through to the static URL, then to
 * `null`, so a booking is never lost because video hosting is unavailable.
 */

export type MeetingProvider = "daily" | "static";

export type MeetingRoomConfig = {
  provider: MeetingProvider;
  dailyApiKey: string | null;
  /** Minutes past the lesson end before a generated room expires. */
  expiryGraceMinutes: number;
  /** Minutes before the lesson start when a generated room opens. */
  openEarlyMinutes: number;
};

export type MeetingRoom = {
  meetingUrl: string;
  provider: MeetingProvider;
  externalRoomId: string | null;
};

/** The minimum lesson shape needed to size a room window. */
export type MeetingLesson = {
  id: string;
  teacherId: string;
  date: string;
  time: string;
  endTime: string;
};

const DEFAULT_EXPIRY_GRACE_MINUTES = 15;
const DEFAULT_OPEN_EARLY_MINUTES = 5;
const DAILY_TIMEOUT_MS = 5_000;
const DAILY_ROOMS_URL = "https://api.daily.co/v1/rooms";

type EnvSlice = Pick<
  Env,
  | "MEETING_PROVIDER"
  | "DAILY_API_KEY"
  | "MEETING_ROOM_EXPIRY_GRACE_MINUTES"
  | "MEETING_ROOM_OPEN_EARLY_MINUTES"
>;

export function meetingConfigFromEnv(env: EnvSlice): MeetingRoomConfig {
  return {
    provider: env.MEETING_PROVIDER ?? "static",
    dailyApiKey: env.DAILY_API_KEY?.trim() || null,
    expiryGraceMinutes:
      env.MEETING_ROOM_EXPIRY_GRACE_MINUTES ??
      DEFAULT_EXPIRY_GRACE_MINUTES,
    openEarlyMinutes:
      env.MEETING_ROOM_OPEN_EARLY_MINUTES ?? DEFAULT_OPEN_EARLY_MINUTES,
  };
}

/** An absolute http(s) URL, the only thing the Join buttons will render as a link. */
export function isHttpUrl(value: string | null | undefined): value is string {
  const candidate = value?.trim();
  if (!candidate) return false;
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Daily room lifetime in Unix seconds. Times are naive local (`slotStartDate`),
 * so the window follows the server timezone; the grace period absorbs skew.
 */
export function dailyRoomWindow(
  lesson: Pick<MeetingLesson, "date" | "time" | "endTime">,
  config: Pick<MeetingRoomConfig, "expiryGraceMinutes" | "openEarlyMinutes">,
): { exp: number; nbf: number } {
  const start = slotStartDate(lesson.date, lesson.time).getTime();
  const end = slotStartDate(lesson.date, lesson.endTime).getTime();
  return {
    exp: Math.floor((end + config.expiryGraceMinutes * 60_000) / 1000),
    nbf: Math.floor((start - config.openEarlyMinutes * 60_000) / 1000),
  };
}

function dailyRoomName(): string {
  return `esl-${randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

async function createDailyRoom(
  lesson: MeetingLesson,
  config: MeetingRoomConfig,
  fetchImpl: typeof fetch,
): Promise<MeetingRoom> {
  if (!config.dailyApiKey) throw new Error("DAILY_API_KEY is not configured");
  const name = dailyRoomName();
  const { exp, nbf } = dailyRoomWindow(lesson, config);

  const response = await fetchImpl(DAILY_ROOMS_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${config.dailyApiKey}`,
    },
    body: JSON.stringify({
      name,
      properties: { exp, nbf, eject_at_room_exp: true },
    }),
    signal: AbortSignal.timeout(DAILY_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Daily room creation failed with status ${response.status}`);
  }

  const payload = (await response.json()) as { url?: unknown; name?: unknown };
  const url = typeof payload.url === "string" ? payload.url : null;
  if (!isHttpUrl(url)) {
    throw new Error("Daily response did not include a room URL");
  }

  return {
    meetingUrl: url.trim(),
    provider: "daily",
    externalRoomId:
      typeof payload.name === "string" && payload.name.trim()
        ? payload.name.trim()
        : name,
  };
}

export type ResolveMeetingRoomInput = {
  lesson: MeetingLesson;
  config: MeetingRoomConfig;
  /** The teacher's personal room, used by the static provider and as fallback. */
  teacherMeetingUrl?: string | null;
  fetchImpl?: typeof fetch;
  /** Receives provider failures so callers can log them without failing the request. */
  onError?: (error: unknown) => void;
};

export async function resolveMeetingRoom({
  lesson,
  config,
  teacherMeetingUrl,
  fetchImpl = fetch,
  onError,
}: ResolveMeetingRoomInput): Promise<MeetingRoom | null> {
  if (config.provider === "daily" && config.dailyApiKey) {
    try {
      return await createDailyRoom(lesson, config, fetchImpl);
    } catch (error) {
      onError?.(error);
    }
  }

  const staticUrl = isHttpUrl(teacherMeetingUrl)
    ? teacherMeetingUrl.trim()
    : null;
  return staticUrl
    ? { meetingUrl: staticUrl, provider: "static", externalRoomId: null }
    : null;
}

export type AttachMeetingRoomInput = {
  lesson: MeetingLesson;
  config: MeetingRoomConfig;
  /** Overwrite an existing link (used when a reschedule invalidates a Daily room). */
  replace?: boolean;
  fetchImpl?: typeof fetch;
  onError?: (error: unknown) => void;
};

/**
 * Resolves and persists the lesson's meeting link. Returns the room when one was
 * written, or `null` when the lesson already had one, none could be resolved, or
 * the database update failed. Must run after the booking transaction commits.
 */
export async function attachMeetingRoom(
  db: DbOrTx,
  { lesson, config, replace = false, fetchImpl, onError }: AttachMeetingRoomInput,
): Promise<MeetingRoom | null> {
  if (!replace) {
    const [existing] = await db
      .select({ meetingUrl: lessons.meetingUrl })
      .from(lessons)
      .where(eq(lessons.id, lesson.id))
      .limit(1);
    if (!existing || existing.meetingUrl) return null;
  }

  const [teacher] = await db
    .select({ meetingUrl: teacherProfiles.meetingUrl })
    .from(teacherProfiles)
    .where(eq(teacherProfiles.userId, lesson.teacherId))
    .limit(1);

  const room = await resolveMeetingRoom({
    lesson,
    config,
    teacherMeetingUrl: teacher?.meetingUrl ?? null,
    fetchImpl,
    onError,
  });
  if (!room) return null;

  const [updated] = await db
    .update(lessons)
    .set({
      meetingUrl: room.meetingUrl,
      meetingProvider: room.provider,
      externalRoomId: room.externalRoomId,
      updatedAt: new Date(),
    })
    .where(eq(lessons.id, lesson.id))
    .returning({ id: lessons.id });
  return updated ? room : null;
}
