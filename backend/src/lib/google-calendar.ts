import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import { google, type calendar_v3 } from "googleapis";
import type { Env } from "../config/env.js";

/**
 * Per-teacher Google Calendar integration: the OAuth round trip, encryption of
 * the stored refresh token, and Calendar events that carry a Google Meet link.
 *
 * The refresh token is the only long-lived secret this module handles. It is
 * encrypted at rest (AES-256-GCM) before it touches Postgres, and the plaintext
 * never leaves the server.
 */

export const GOOGLE_CALENDAR_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";
/** `openid email` only so the callback can record which account was connected. */
export const GOOGLE_OAUTH_SCOPES = [
  "openid",
  "email",
  GOOGLE_CALENDAR_SCOPE,
] as const;

/** A broader Calendar grant also covers `calendar.events`. */
const GOOGLE_CALENDAR_FULL_SCOPE = "https://www.googleapis.com/auth/calendar";

/**
 * True when a consent callback's `scope` response grants Calendar event
 * access. Compare by set: Google normalizes `email` to `userinfo.email`, and a
 * previously granted broader Calendar scope satisfies the request too.
 */
export function googleScopeGrantsCalendarEvents(
  grantedScope: string | null | undefined,
): boolean {
  if (!grantedScope) return false;
  const granted = new Set(grantedScope.split(/\s+/).filter(Boolean));
  return (
    granted.has(GOOGLE_CALENDAR_SCOPE) || granted.has(GOOGLE_CALENDAR_FULL_SCOPE)
  );
}

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
/** A stale "Connect" tab must not be usable hours later. */
const STATE_TTL_MS = 10 * 60_000;
const STATE_PURPOSE = "google-calendar";
const TOKEN_VERSION = "v1";

export type GoogleCalendarConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** IANA timezone used for event start/end (lessons store naive local times). */
  timezone: string;
  /** AES-256-GCM key for the stored refresh token. */
  tokenKey: Buffer;
};

type GoogleEnvSlice = Pick<
  Env,
  | "GOOGLE_CLIENT_ID"
  | "GOOGLE_CLIENT_SECRET"
  | "GOOGLE_REDIRECT_URI"
  | "GOOGLE_CALENDAR_TIMEZONE"
  | "GOOGLE_TOKEN_ENCRYPTION_KEY"
> & { JWT_SECRET?: string };

/** The server's timezone, which a deployment sets with `TZ`. */
export function defaultCalendarTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

/**
 * Key used for refresh-token encryption. An explicit
 * `GOOGLE_TOKEN_ENCRYPTION_KEY` wins; otherwise a key is derived from
 * `JWT_SECRET` so the feature works without extra setup (and rotating
 * JWT_SECRET disconnects Google, which is the documented trade-off).
 */
export function googleTokenKey(
  env: Pick<Env, "GOOGLE_TOKEN_ENCRYPTION_KEY"> & { JWT_SECRET?: string },
): Buffer {
  const configured = env.GOOGLE_TOKEN_ENCRYPTION_KEY?.trim();
  if (configured) {
    const key = Buffer.from(configured, "base64");
    if (key.length === 32) return key;
  }
  return createHash("sha256")
    .update(`lumina-google-token:${env.JWT_SECRET ?? ""}`)
    .digest();
}

/**
 * Resolve the Google configuration, or `null` when the OAuth client is not
 * configured. `MEETING_PROVIDER=google` is rejected by the env schema unless
 * all three OAuth values are present, so a `null` here only happens when the
 * provider is something else.
 */
export function googleCalendarConfigFromEnv(
  env: GoogleEnvSlice,
): GoogleCalendarConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !redirectUri) return null;
  return {
    clientId,
    clientSecret,
    redirectUri,
    timezone: env.GOOGLE_CALENDAR_TIMEZONE?.trim() || defaultCalendarTimezone(),
    tokenKey: googleTokenKey(env),
  };
}

/** AES-256-GCM ciphertext: `v1:<iv>:<tag>:<data>` (all base64url). */
export function encryptToken(plaintext: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    TOKEN_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    data.toString("base64url"),
  ].join(":");
}

export function decryptToken(payload: string, key: Buffer): string {
  const [version, ivPart, tagPart, dataPart] = payload.split(":");
  if (version !== TOKEN_VERSION || !ivPart || !tagPart || !dataPart) {
    throw new Error("Unsupported Google refresh-token format");
  }
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivPart, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const data = Buffer.concat([
    decipher.update(Buffer.from(dataPart, "base64url")),
    decipher.final(),
  ]);
  return data.toString("utf8");
}

function signState(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

/**
 * Signed, short-lived OAuth state. It carries the user id so the callback does
 * not depend on a cookie that may not survive the cross-site redirect.
 */
export function signGoogleState(
  userId: string,
  secret: string,
  now: number = Date.now(),
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: now + STATE_TTL_MS,
      purpose: STATE_PURPOSE,
    }),
  ).toString("base64url");
  return `${payload}.${signState(payload, secret)}`;
}

/** Verify a state and return its user id, or `null` when it is invalid/expired. */
export function verifyGoogleState(
  state: string | undefined,
  secret: string,
  now: number = Date.now(),
): string | null {
  if (!state) return null;
  const [payload, signature] = state.split(".");
  if (!payload || !signature) return null;

  const expected = signState(payload, secret);
  const provided = Buffer.from(signature);
  const wanted = Buffer.from(expected);
  if (
    provided.length !== wanted.length ||
    !timingSafeEqual(provided, wanted)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { sub?: unknown; exp?: unknown; purpose?: unknown };
    if (
      parsed.purpose !== STATE_PURPOSE ||
      typeof parsed.sub !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= now
    ) {
      return null;
    }
    return parsed.sub;
  } catch {
    return null;
  }
}

/** Which Google connection a role may manage: admin -> school, teacher -> personal. */
export function googleConnectScope(
  role: string,
): "school" | "teacher" | null {
  if (role === "admin") return "school";
  if (role === "teacher") return "teacher";
  return null;
}

/** Consent URL. `prompt=consent` is what makes Google return a refresh token again. */
export function googleAuthUrl(
  config: GoogleCalendarConfig,
  state: string,
): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", config.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_OAUTH_SCOPES.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", state);
  return url.toString();
}

function oauthClient(config: GoogleCalendarConfig) {
  return new google.auth.OAuth2({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    redirectUri: config.redirectUri,
  });
}

export type GoogleTokenExchange = {
  refreshToken: string;
  accountEmail: string | null;
};

/** Raised when Google completes consent but returns no refresh token. */
export class GoogleRefreshTokenError extends Error {
  constructor() {
    super(
      "Google did not return a refresh token. Remove Lumina from the account's third-party access and connect again.",
    );
    this.name = "GoogleRefreshTokenError";
  }
}

/** Exchange the one-time authorization code for a refresh token. */
export async function exchangeGoogleCode(
  config: GoogleCalendarConfig,
  code: string,
): Promise<GoogleTokenExchange> {
  const client = oauthClient(config);
  const { tokens } = await client.getToken(code);
  const refreshToken = tokens.refresh_token?.trim();
  if (!refreshToken) {
    throw new GoogleRefreshTokenError();
  }

  let accountEmail: string | null = null;
  if (tokens.id_token) {
    try {
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: config.clientId,
      });
      accountEmail = ticket.getPayload()?.email ?? null;
    } catch {
      // The token itself is still usable; the email is display-only.
      accountEmail = null;
    }
  }

  return { refreshToken, accountEmail };
}

export type GoogleMeetLesson = {
  id: string;
  title?: string;
  date: string;
  time: string;
  endTime: string;
};

export type GoogleMeetEvent = {
  eventId: string;
  meetingUrl: string;
};

export type CreateGoogleMeetEventInput = {
  config: GoogleCalendarConfig;
  refreshToken: string;
  lesson: GoogleMeetLesson;
  teacherEmail: string;
  studentEmail?: string | null;
};

export type UpdateGoogleMeetEventInput = {
  config: GoogleCalendarConfig;
  refreshToken: string;
  eventId: string;
  lesson: Pick<GoogleMeetLesson, "date" | "time" | "endTime">;
};

export type DeleteGoogleMeetEventInput = {
  config: GoogleCalendarConfig;
  refreshToken: string;
  eventId: string;
};

function calendarFor(config: GoogleCalendarConfig, refreshToken: string) {
  const auth = oauthClient(config);
  auth.setCredentials({ refresh_token: refreshToken });
  return google.calendar({ version: "v3", auth });
}

function eventTimes(
  lesson: Pick<GoogleMeetLesson, "date" | "time" | "endTime">,
  timezone: string,
): Pick<calendar_v3.Schema$Event, "start" | "end"> {
  return {
    start: { dateTime: `${lesson.date}T${lesson.time}:00`, timeZone: timezone },
    end: {
      dateTime: `${lesson.date}T${lesson.endTime}:00`,
      timeZone: timezone,
    },
  };
}

/** `hangoutLink` first, then the video entry point from conferenceData. */
function meetLink(event: calendar_v3.Schema$Event): string | null {
  const direct = event.hangoutLink?.trim();
  if (direct) return direct;
  for (const point of event.conferenceData?.entryPoints ?? []) {
    if (point.entryPointType === "video" && point.uri?.trim()) {
      return point.uri.trim();
    }
  }
  return null;
}

/**
 * Create the Calendar event and its Meet conference. Throws when Google returns
 * no event id or no joinable link, so the caller can fall back to the teacher's
 * static room instead of storing a lesson without a way to join.
 */
export async function createGoogleMeetEvent({
  config,
  refreshToken,
  lesson,
  teacherEmail,
  studentEmail,
}: CreateGoogleMeetEventInput): Promise<GoogleMeetEvent> {
  const calendar = calendarFor(config, refreshToken);
  const { data } = await calendar.events.insert({
    calendarId: "primary",
    conferenceDataVersion: 1,
    sendUpdates: "all",
    requestBody: {
      summary: lesson.title ? `Lumina ESL lesson: ${lesson.title}` : "Lumina ESL lesson",
      description: `Scheduled in Lumina ESL (lesson ${lesson.id}).`,
      ...eventTimes(lesson, config.timezone),
      attendees: [
        { email: teacherEmail },
        ...(studentEmail ? [{ email: studentEmail }] : []),
      ],
      conferenceData: {
        createRequest: {
          requestId: randomUUID(),
          conferenceSolutionKey: { type: "hangoutsMeet" },
        },
      },
    },
  });

  const meetingUrl = meetLink(data);
  if (!data.id || !meetingUrl) {
    throw new Error("Google Calendar did not return a Meet link");
  }
  return { eventId: data.id, meetingUrl };
}

/** Move an existing event when the lesson is rescheduled. */
export async function updateGoogleMeetEvent({
  config,
  refreshToken,
  eventId,
  lesson,
}: UpdateGoogleMeetEventInput): Promise<void> {
  const calendar = calendarFor(config, refreshToken);
  await calendar.events.patch({
    calendarId: "primary",
    eventId,
    sendUpdates: "all",
    requestBody: eventTimes(lesson, config.timezone),
  });
}

function isGone(error: unknown): boolean {
  const status =
    (error as { response?: { status?: number } }).response?.status ??
    (error as { code?: number }).code;
  return status === 404 || status === 410;
}

/** Best-effort event removal; an already-deleted event counts as success. */
export async function deleteGoogleMeetEvent({
  config,
  refreshToken,
  eventId,
}: DeleteGoogleMeetEventInput): Promise<void> {
  const calendar = calendarFor(config, refreshToken);
  try {
    await calendar.events.delete({
      calendarId: "primary",
      eventId,
      sendUpdates: "all",
    });
  } catch (error) {
    if (!isGone(error)) throw error;
  }
}
