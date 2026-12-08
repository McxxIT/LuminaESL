import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Env } from "../config/env.js";
import {
  googleMeetAccount,
  lessons,
  teacherProfiles,
  users,
} from "../db/schema.js";
import type { DbOrTx } from "./db-handle.js";
import {
  createGoogleMeetEvent,
  decryptToken,
  deleteGoogleMeetEvent,
  googleCalendarConfigFromEnv,
  updateGoogleMeetEvent,
  type GoogleCalendarConfig,
} from "./google-calendar.js";
import { slotStartDate } from "./time.js";

/**
 * Lesson video rooms. `google` creates a Calendar event with a Meet link from
 * the teacher's connected Google account, `daily` creates a throwaway room
 * through the Daily.co REST API (free plan), `static` reuses the teacher's
 * personal room URL. Resolution never throws: a provider failure falls through
 * to the static URL, then to `null`, so a booking is never lost because video
 * hosting is unavailable.
 */

export type MeetingProvider = "daily" | "static" | "google";

export type MeetingRoomConfig = {
  provider: MeetingProvider;
  dailyApiKey: string | null;
  /** Minutes past the lesson end before a generated room expires. */
  expiryGraceMinutes: number;
  /** Minutes before the lesson start when a generated room opens. */
  openEarlyMinutes: number;
  /** OAuth client + token key, or null when the Google client is unconfigured. */
  google: GoogleCalendarConfig | null;
};

export type MeetingRoom = {
  meetingUrl: string;
  provider: MeetingProvider;
  externalRoomId: string | null;
};

/** The minimum lesson shape needed to size a room window and title an event. */
export type MeetingLesson = {
  id: string;
  teacherId: string;
  studentId?: string;
  date: string;
  time: string;
  endTime: string;
  title?: string;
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
> &
  Partial<
    Pick<
      Env,
      | "GOOGLE_CLIENT_ID"
      | "GOOGLE_CLIENT_SECRET"
      | "GOOGLE_REDIRECT_URI"
      | "GOOGLE_CALENDAR_TIMEZONE"
      | "GOOGLE_TOKEN_ENCRYPTION_KEY"
      | "JWT_SECRET"
    >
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
    google: googleCalendarConfigFromEnv(env),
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
  /** Decrypted Google refresh token, when the teacher has connected Calendar. */
  googleRefreshToken?: string | null;
  /** Attendee addresses for a Google Calendar event. */
  teacherEmail?: string | null;
  studentEmail?: string | null;
  fetchImpl?: typeof fetch;
  /** Test seam; defaults to the googleapis-backed creator. */
  createGoogleEvent?: typeof createGoogleMeetEvent;
  /** Receives provider failures so callers can log them without failing the request. */
  onError?: (error: unknown) => void;
};

export async function resolveMeetingRoom({
  lesson,
  config,
  teacherMeetingUrl,
  googleRefreshToken,
  teacherEmail,
  studentEmail,
  fetchImpl = fetch,
  createGoogleEvent = createGoogleMeetEvent,
  onError,
}: ResolveMeetingRoomInput): Promise<MeetingRoom | null> {
  if (config.provider === "google" && config.google) {
    if (googleRefreshToken && teacherEmail) {
      try {
        const event = await createGoogleEvent({
          config: config.google,
          refreshToken: googleRefreshToken,
          lesson,
          teacherEmail,
          studentEmail: studentEmail ?? null,
        });
        return {
          meetingUrl: event.meetingUrl,
          provider: "google",
          externalRoomId: event.eventId,
        };
      } catch (error) {
        // Fall through to the teacher's static room: never lose a booking.
        onError?.(error);
      }
    }
  }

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
  createGoogleEvent?: typeof createGoogleMeetEvent;
  updateGoogleEvent?: typeof updateGoogleMeetEvent;
  onError?: (error: unknown) => void;
};

async function readGoogleToken(
  db: DbOrTx,
  lesson: Pick<MeetingLesson, "teacherId">,
  config: MeetingRoomConfig,
  onError?: (error: unknown) => void,
): Promise<string | null> {
  if (config.provider !== "google" || !config.google) return null;

  // The school account is the default. The teacher's own token is a legacy
  // fallback for classrooms connected before the school account existed.
  const [school] = await db
    .select({ refreshToken: googleMeetAccount.refreshToken })
    .from(googleMeetAccount)
    .where(eq(googleMeetAccount.id, 1))
    .limit(1);

  let stored = school?.refreshToken ?? null;
  if (!stored) {
    const [teacher] = await db
      .select({ googleRefreshToken: teacherProfiles.googleRefreshToken })
      .from(teacherProfiles)
      .where(eq(teacherProfiles.userId, lesson.teacherId))
      .limit(1);
    stored = teacher?.googleRefreshToken ?? null;
  }
  if (!stored) return null;

  try {
    return decryptToken(stored, config.google.tokenKey);
  } catch (error) {
    // A rotated key makes the ciphertext unreadable; report and fall back.
    onError?.(error);
    return null;
  }
}

async function readUserEmail(
  db: DbOrTx,
  userId: string,
): Promise<string | null> {
  const [user] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return user?.email ?? null;
}

/**
 * Resolves and persists the lesson's meeting link. Returns the room when one was
 * written, or `null` when the lesson already had one, none could be resolved, or
 * the database update failed. Must run after the booking transaction commits.
 */
export async function attachMeetingRoom(
  db: DbOrTx,
  {
    lesson,
    config,
    replace = false,
    fetchImpl,
    createGoogleEvent,
    updateGoogleEvent = updateGoogleMeetEvent,
    onError,
  }: AttachMeetingRoomInput,
): Promise<MeetingRoom | null> {
  const [existing] = await db
    .select({
      meetingUrl: lessons.meetingUrl,
      meetingProvider: lessons.meetingProvider,
      externalRoomId: lessons.externalRoomId,
    })
    .from(lessons)
    .where(eq(lessons.id, lesson.id))
    .limit(1);
  if (!existing) return null;
  if (!replace && existing.meetingUrl) return null;

  const [teacher] = await db
    .select({ meetingUrl: teacherProfiles.meetingUrl })
    .from(teacherProfiles)
    .where(eq(teacherProfiles.userId, lesson.teacherId))
    .limit(1);

  const googleRefreshToken = await readGoogleToken(db, lesson, config, onError);

  // A reschedule keeps the same event and simply moves it.
  if (
    replace &&
    existing.meetingProvider === "google" &&
    existing.externalRoomId &&
    existing.meetingUrl &&
    googleRefreshToken &&
    config.google
  ) {
    try {
      await updateGoogleEvent({
        config: config.google,
        refreshToken: googleRefreshToken,
        eventId: existing.externalRoomId,
        lesson,
      });
      return {
        meetingUrl: existing.meetingUrl,
        provider: "google",
        externalRoomId: existing.externalRoomId,
      };
    } catch (error) {
      onError?.(error);
    }
  }

  const teacherEmail =
    config.provider === "google"
      ? await readUserEmail(db, lesson.teacherId)
      : null;
  const studentEmail =
    config.provider === "google"
      ? await readUserEmail(db, lesson.studentId ?? "")
      : null;

  const room = await resolveMeetingRoom({
    lesson,
    config,
    teacherMeetingUrl: teacher?.meetingUrl ?? null,
    googleRefreshToken,
    teacherEmail,
    studentEmail,
    fetchImpl,
    createGoogleEvent,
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

export type DetachMeetingRoomInput = {
  lesson: Pick<MeetingLesson, "id" | "teacherId">;
  config: MeetingRoomConfig;
  deleteGoogleEvent?: typeof deleteGoogleMeetEvent;
  onError?: (error: unknown) => void;
};

/**
 * Removes the provider-side room for a cancelled lesson. Only a Google event is
 * deleted (Daily rooms expire on their own); the lesson keeps its last known
 * URL as history but loses the event id so it cannot be deleted twice.
 */
export async function detachMeetingRoom(
  db: DbOrTx,
  {
    lesson,
    config,
    deleteGoogleEvent = deleteGoogleMeetEvent,
    onError,
  }: DetachMeetingRoomInput,
): Promise<void> {
  if (!config.google) return;

  const [row] = await db
    .select({
      meetingProvider: lessons.meetingProvider,
      externalRoomId: lessons.externalRoomId,
    })
    .from(lessons)
    .where(eq(lessons.id, lesson.id))
    .limit(1);
  if (row?.meetingProvider !== "google" || !row.externalRoomId) return;

  const googleRefreshToken = await readGoogleToken(db, lesson, config, onError);
  if (!googleRefreshToken) return;

  try {
    await deleteGoogleEvent({
      config: config.google,
      refreshToken: googleRefreshToken,
      eventId: row.externalRoomId,
    });
  } catch (error) {
    onError?.(error);
    return;
  }

  await db
    .update(lessons)
    .set({ externalRoomId: null, updatedAt: new Date() })
    .where(eq(lessons.id, lesson.id));
}
