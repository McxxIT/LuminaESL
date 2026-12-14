import { createHash, randomBytes } from "node:crypto";
import type {
  FastifyInstance,
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
} from "fastify";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  googleMeetAccount,
  refreshTokens,
  studentProfiles,
  teacherProfiles,
  users,
  type User,
} from "../db/schema.js";
import { logActivity } from "../lib/activity.js";
import { avatarUrl } from "../lib/avatars.js";
import { readSchoolName } from "../lib/school-name.js";
import type { DbOrTx } from "../lib/db-handle.js";
import { AppError, forbidden, unauthorized } from "../lib/errors.js";
import {
  GOOGLE_OAUTH_SCOPES,
  GoogleRefreshTokenError,
  encryptToken,
  exchangeGoogleCode,
  googleAuthUrl,
  googleCalendarConfigFromEnv,
  googleConnectScope,
  googleScopeGrantsCalendarEvents,
  signGoogleState,
  verifyGoogleState,
} from "../lib/google-calendar.js";
import type { ObjectStorage } from "../lib/storage.js";
import {
  consumeInvite,
  findInviteUserId,
  lockUser,
  appBaseUrl,
} from "../lib/invites.js";
import {
  consumePasswordReset,
  deliverPasswordReset,
  findPasswordResetUserId,
  issuePasswordReset,
  resolveResetCooldown,
  resolveResetTtl,
} from "../lib/password-reset.js";
import {
  hashPassword,
  passwordSchema,
  verifyPassword,
} from "../lib/password.js";
import {
  REFRESH_COOKIE,
  REFRESH_COOKIE_PATH,
  pruneRefreshTokens,
  refreshCookieOptions,
  revokeUserRefreshTokens,
} from "../lib/refresh-tokens.js";
import { hashToken } from "../lib/tokens.js";

/** The global refresh-token sweep (a table scan) runs at most this often. */
const GLOBAL_PRUNE_INTERVAL_MS = 60 * 60 * 1000;
let lastGlobalPruneAt = 0;

/** User-controlled limiter key parts are truncated to this length before hashing. */
const MAX_KEY_PART = 256;

/** Fixed public message for the retired self-registration endpoint. */
const PUBLIC_REGISTER_DISABLED_MESSAGE =
  "Self-registration is disabled. Accounts are created by invitation only.";

/** Body for `POST /auth/set-password`; the raw token comes from the link fragment. */
const setPasswordSchema = z
  .object({
    token: z.string().min(20).max(128),
    password: passwordSchema,
  })
  .strict();

/** Body for `POST /auth/forgot-password` (public). */
const forgotPasswordSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .transform((value) => value.toLowerCase()),
  })
  .strict();

/** Body for `POST /auth/password-reset/confirm`; the raw token comes from the link fragment. */
const passwordResetConfirmSchema = z
  .object({
    token: z.string().min(20).max(128),
    password: passwordSchema,
  })
  .strict();

/** Google OAuth callback query: `code` on success, `error` when consent was denied. */
const googleCallbackSchema = z.object({
  code: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  error: z.string().optional(),
  /** Space-delimited scopes Google actually granted. */
  scope: z.string().optional(),
});

const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
});

function publicUser(storage: ObjectStorage, user: User) {
  return {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    status: user.status,
    avatarColor: user.avatarColor,
    avatarUrl: avatarUrl(storage, user.id, user.avatarKey),
    createdAt: user.createdAt,
  };
}

/** Short, fixed-length digest of a user-controlled value for limiter keys. */
function keyDigest(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

function requestIp(request: FastifyRequest): string {
  return typeof request.ip === "string" && request.ip ? request.ip : "unknown";
}

/**
 * Limiter keys. Each generator is total: it never throws whatever the body,
 * cookie, or token state, and user-controlled parts are capped and hashed.
 */
export function loginRateLimitKey(request: FastifyRequest): string {
  const body: unknown = request.body;
  let email = "";
  if (typeof body === "object" && body !== null && "email" in body) {
    const raw = (body as { email?: unknown }).email;
    if (typeof raw === "string") {
      email = raw.slice(0, MAX_KEY_PART).trim().toLowerCase();
    }
  }
  return `auth-login:${requestIp(request)}:${keyDigest(email)}`;
}

export function refreshRateLimitKey(request: FastifyRequest): string {
  const cookies: unknown = request.cookies;
  let token = "";
  if (typeof cookies === "object" && cookies !== null) {
    const raw = (cookies as Record<string, unknown>)[REFRESH_COOKIE];
    if (typeof raw === "string") token = raw.slice(0, MAX_KEY_PART);
  }
  return `auth-refresh:${requestIp(request)}:${keyDigest(token).slice(0, 16)}`;
}

/** The `sub` claim of an already-verified access token, or "" before verification. */
function tokenSubject(request: FastifyRequest): string {
  const user: unknown = (request as { user?: unknown }).user;
  if (typeof user === "object" && user !== null && "sub" in user) {
    const raw = (user as { sub?: unknown }).sub;
    if (typeof raw === "string") return raw.slice(0, MAX_KEY_PART);
  }
  return "";
}

export function forgotPasswordRateLimitKey(request: FastifyRequest): string {
  const body: unknown = request.body;
  let email = "";
  if (typeof body === "object" && body !== null && "email" in body) {
    const raw = (body as { email?: unknown }).email;
    if (typeof raw === "string") {
      email = raw.slice(0, MAX_KEY_PART).trim().toLowerCase();
    }
  }
  return `auth-forgot-password:${requestIp(request)}:${keyDigest(email)}`;
}

export function passwordResetRequestRateLimitKey(
  request: FastifyRequest,
): string {
  return `auth-password-reset:${requestIp(request)}:${keyDigest(tokenSubject(request))}`;
}

export function passwordResetConfirmRateLimitKey(
  request: FastifyRequest,
): string {
  return `auth-reset-confirm:${requestIp(request)}`;
}

export function setPasswordRateLimitKey(request: FastifyRequest): string {
  return `auth-set-password:${requestIp(request)}`;
}

/** One answer for unknown, used, expired and archived-user tokens (no oracle). */
function invalidInviteToken(): AppError {
  return new AppError(
    400,
    "INVALID_OR_EXPIRED_TOKEN",
    "This invitation link is invalid or has expired",
  );
}

/** Same no-oracle answer for reset tokens, with reset-specific copy. */
function invalidResetToken(): AppError {
  return new AppError(
    400,
    "INVALID_OR_EXPIRED_TOKEN",
    "This password reset link is invalid or has expired",
  );
}

/** A bounded, non-sensitive error code for log lines. */
function safeErrorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.length <= 64) return code;
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && name.length <= 64) return name;
  }
  return "UNKNOWN";
}

/**
 * The signed-in user behind the refresh cookie, without rotating it. The Google
 * connect flow is a top-level browser navigation, so it cannot carry the
 * in-memory access token; the refresh cookie (path `/api/v1/auth`, which
 * includes these routes) is the only credential the browser sends. Rotating it
 * here would sign every other open tab out.
 */
async function userFromRefreshCookie(
  app: FastifyInstance,
  request: FastifyRequest,
): Promise<User> {
  const rawToken = request.cookies[REFRESH_COOKIE];
  if (!rawToken) throw unauthorized("Missing session");

  const [stored] = await app.db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, hashToken(rawToken)))
    .limit(1);
  if (
    !stored ||
    stored.revokedAt ||
    stored.expiresAt.getTime() <= Date.now()
  ) {
    throw unauthorized("Session is invalid or expired");
  }

  const [user] = await app.db
    .select()
    .from(users)
    .where(eq(users.id, stored.userId))
    .limit(1);
  if (!user || user.status !== "active") {
    throw unauthorized("This account is not active");
  }
  return user;
}

/** Same-origin page to land on after the Google consent round trip. */
function googleResultUrl(
  app: FastifyInstance,
  result: "connected" | "denied" | "error",
): string {
  return `${appBaseUrl(app.config)}/?google=${result}`;
}

/**
 * Structured fields from a googleapis error. Only the OAuth error code and
 * description are kept: the request body can carry the authorization code.
 */
function googleErrorFields(error: unknown): Record<string, unknown> {
  const response = (error as { response?: { data?: unknown } }).response;
  const data = response?.data;
  if (typeof data !== "object" || data === null) return {};
  const record = data as Record<string, unknown>;
  return {
    googleError: typeof record.error === "string" ? record.error : undefined,
    googleErrorDescription:
      typeof record.error_description === "string"
        ? record.error_description
        : undefined,
  };
}

export type GoogleConnectionScope = "school" | "teacher";

export type GoogleConnectionPersistInput = {
  scope: GoogleConnectionScope;
  userId: string;
  encryptedToken: string;
  accountEmail: string | null;
  now: Date;
};

/**
 * Save an encrypted Google refresh token for the role-scoped connection.
 *
 * Both branches upsert. A legacy/imported teacher account can lack a
 * `teacher_profiles` row, and Drizzle's `UPDATE ... WHERE user_id` would then
 * silently affect zero rows while the callback still redirected to success.
 */
export async function persistGoogleConnection(
  db: DbOrTx,
  input: GoogleConnectionPersistInput,
): Promise<void> {
  const { scope, userId, encryptedToken, accountEmail, now } = input;

  if (scope === "school") {
    const [row] = await db
      .insert(googleMeetAccount)
      .values({
        id: 1,
        refreshToken: encryptedToken,
        accountEmail,
        connectedAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: googleMeetAccount.id,
        set: {
          refreshToken: encryptedToken,
          accountEmail,
          connectedAt: now,
          updatedAt: now,
        },
      })
      .returning({ id: googleMeetAccount.id });
    if (!row) {
      throw new Error("Google connection was not saved to google_meet_account");
    }
    return;
  }

  const [row] = await db
    .insert(teacherProfiles)
    .values({
      userId,
      // NOT NULL with no default: a profile created on first connect starts today.
      hireDate: now.toISOString().slice(0, 10),
      googleRefreshToken: encryptedToken,
      googleAccountEmail: accountEmail,
      googleConnectedAt: now,
    })
    .onConflictDoUpdate({
      target: teacherProfiles.userId,
      set: {
        googleRefreshToken: encryptedToken,
        googleAccountEmail: accountEmail,
        googleConnectedAt: now,
      },
    })
    .returning({ userId: teacherProfiles.userId });
  if (!row) {
    throw new Error("Google connection was not saved to teacher_profiles");
  }
}

async function issueSession(
  app: FastifyInstance,
  reply: FastifyReply,
  user: User,
) {
  const accessToken = app.jwt.sign({
    sub: user.id,
    role: user.role,
    email: user.email,
  });

  const refreshToken = randomBytes(48).toString("base64url");
  const expiresAt = new Date(
    Date.now() + app.config.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  );

  await app.db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash: hashToken(refreshToken),
    expiresAt,
  });

  reply.setCookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions(app.config));

  return { accessToken, user: publicUser(app.storage, user) };
}

/**
 * Best-effort refresh-token hygiene: the per-user prune is awaited but can never
 * fail the request; the global sweep is throttled and fire-and-forget.
 */
async function pruneAfterAuth(
  app: FastifyInstance,
  request: FastifyRequest,
  userId: string,
  options: { globalSweep: boolean },
): Promise<void> {
  try {
    await pruneRefreshTokens(app.db, { userId });
  } catch (error) {
    request.log.warn({ err: error }, "refresh-token prune failed");
  }
  if (!options.globalSweep) return;
  const now = Date.now();
  if (now - lastGlobalPruneAt < GLOBAL_PRUNE_INTERVAL_MS) return;
  lastGlobalPruneAt = now;
  pruneRefreshTokens(app.db).catch((error: unknown) => {
    app.log.warn({ err: error }, "global refresh-token sweep failed");
  });
}

export const authRoutes: FastifyPluginAsync = async (app) => {
  /**
   * A route-level `config.rateLimit` replaces the global limiter on that route,
   * so the coarse per-IP ceiling (RATE_LIMIT_MAX) is re-applied manually. It is
   * deliberately not a second route limiter: the plugin's per-request "already
   * ran" flag would make that a silent no-op.
   */
  const ipCeiling = app.createRateLimit({
    max: app.config.RATE_LIMIT_MAX,
    timeWindow: "1 minute",
  });
  const enforceIpCeiling = async (request: FastifyRequest) => {
    const result = await ipCeiling(request);
    if (!result.isAllowed && result.isExceeded) {
      throw new AppError(
        429,
        "RATE_LIMITED",
        `Rate limit exceeded, retry in ${result.ttlInSeconds} seconds`,
      );
    }
  };

  const authRateLimit = (
    keyGenerator: (request: FastifyRequest) => string,
  ) => ({
    max: app.config.AUTH_RATE_LIMIT_MAX,
    timeWindow: "1 minute",
    // preHandler, not the default onRequest: by then the body is parsed and the
    // access token verified, so body- and user-based keys are populated.
    hook: "preHandler" as const,
    keyGenerator,
  });

  // Public self-registration is closed: the school is invite-only. The route is kept
  // so the public URL answers explicitly instead of a generic 404. No body is read,
  // so there is no validation oracle and no schema.
  app.post("/register", () => {
    throw forbidden(PUBLIC_REGISTER_DISABLED_MESSAGE);
  });

  app.post(
    "/login",
    {
      preHandler: enforceIpCeiling,
      config: { rateLimit: authRateLimit(loginRateLimitKey) },
    },
    async (request, reply) => {
      const body = loginSchema.parse(request.body);

      const [user] = await app.db
        .select()
        .from(users)
        .where(eq(users.email, body.email))
        .limit(1);

      if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
        throw unauthorized("Invalid email or password");
      }
      if (user.status !== "active") {
        throw unauthorized("This account is not active");
      }

      await pruneAfterAuth(app, request, user.id, { globalSweep: true });
      return issueSession(app, reply, user);
    },
  );

  app.post(
    "/set-password",
    {
      preHandler: enforceIpCeiling,
      config: { rateLimit: authRateLimit(setPasswordRateLimitKey) },
    },
    async (request, reply) => {
      // Parse first: a policy-invalid password never consumes the token.
      const body = setPasswordSchema.parse(request.body);
      const passwordHash = await hashPassword(body.password);
      const now = new Date();

      await app.db.transaction(async (tx) => {
        // Lock order matches resend/pause/archive/delete: user row, then token.
        const userId = await findInviteUserId(tx, body.token);
        if (!userId) throw invalidInviteToken();
        const locked = await lockUser(tx, userId);
        if (!locked) throw invalidInviteToken();
        if (!(await consumeInvite(tx, body.token, userId, now))) {
          throw invalidInviteToken();
        }
        const [activated] = await tx
          .update(users)
          .set({ passwordHash, status: "active", updatedAt: now })
          .where(and(eq(users.id, userId), eq(users.status, "invited")))
          .returning({ id: users.id, name: users.name });
        // Paused/archived since the invite: roll back, token stays unconsumed.
        if (!activated) throw invalidInviteToken();
        await revokeUserRefreshTokens(tx, activated.id);
        await logActivity(tx, {
          actorId: activated.id,
          action: "user.invite_accepted",
          targetType: "user",
          targetId: activated.id,
          summary: activated.name,
        });
      });

      // No session: the person signs in normally next.
      return reply.status(204).send();
    },
  );

  app.post(
    "/refresh",
    {
      preHandler: enforceIpCeiling,
      config: { rateLimit: authRateLimit(refreshRateLimitKey) },
    },
    async (request, reply) => {
      const rawToken = request.cookies[REFRESH_COOKIE];
      if (!rawToken) throw unauthorized("Missing refresh token");

      const [stored] = await app.db
        .select()
        .from(refreshTokens)
        .where(eq(refreshTokens.tokenHash, hashToken(rawToken)))
        .limit(1);

      if (
        !stored ||
        stored.revokedAt ||
        stored.expiresAt.getTime() <= Date.now()
      ) {
        throw unauthorized("Refresh token is invalid or expired");
      }

      await app.db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.id, stored.id));

      const [user] = await app.db
        .select()
        .from(users)
        .where(eq(users.id, stored.userId))
        .limit(1);

      // Primary gate for paused/archived accounts. Revoking their tokens on a
      // status change (users.ts) is defense in depth, not the gate.
      if (!user || user.status !== "active") {
        throw unauthorized("This account is not active");
      }

      await pruneAfterAuth(app, request, user.id, { globalSweep: false });
      return issueSession(app, reply, user);
    },
  );

  /**
   * Public forgot-password. Answers the same 202 for every validated address so
   * the endpoint cannot be used to test whether an account exists. Mail is only
   * attempted for an active user, and a link is never returned from here.
   */
  app.post(
    "/forgot-password",
    {
      preHandler: enforceIpCeiling,
      config: { rateLimit: authRateLimit(forgotPasswordRateLimitKey) },
    },
    async (request, reply) => {
      const body = forgotPasswordSchema.parse(request.body);
      const now = new Date();

      const [user] = await app.db
        .select()
        .from(users)
        .where(eq(users.email, body.email))
        .limit(1);

      if (user && user.status === "active") {
        try {
          const issued = await app.db.transaction(async (tx) => {
            const token = await issuePasswordReset(tx, user.id, {
              now,
              cooldownSeconds: resolveResetCooldown(app.config),
              ttlMinutes: resolveResetTtl(app.config),
            });
            await logActivity(tx, {
              actorId: user.id,
              action: "user.password_reset_requested",
              targetType: "user",
              targetId: user.id,
              summary: user.name,
            });
            return { user, token };
          });

          // Mail only after the transaction committed.
          const schoolName = await readSchoolName(app.db);
          await deliverPasswordReset({
            mailer: app.mailer,
            env: app.config,
            log: request.log,
            user: issued.user,
            token: issued.token,
            schoolName,
          });
        } catch (error) {
          // Open cooldown, or the account left `active` under us: the answer
          // must stay generic, so this is a log line, never a response.
          request.log.warn(
            {
              event: "password_reset_request_skipped",
              reason: safeErrorCode(error),
            },
            "password reset request skipped",
          );
        }
      }

      return reply.status(202).send({ success: true });
    },
  );

  /**
   * Signed-in "email me a reset link". The caller is the account owner, so the
   * cooldown is reported as a 429 instead of being hidden, and the dev/e2e link
   * exposure rule applies (non-production, non-smtp mailer).
   */
  app.post(
    "/password-reset",
    {
      preHandler: [enforceIpCeiling, app.authenticate],
      config: { rateLimit: authRateLimit(passwordResetRequestRateLimitKey) },
    },
    async (request) => {
      const now = new Date();

      const issued = await app.db.transaction(async (tx) => {
        const [user] = await tx
          .select()
          .from(users)
          .where(eq(users.id, request.user.sub))
          .limit(1);
        if (!user || user.status !== "active") {
          throw unauthorized("This account is not active");
        }

        const token = await issuePasswordReset(tx, user.id, {
          now,
          cooldownSeconds: resolveResetCooldown(app.config),
          ttlMinutes: resolveResetTtl(app.config),
        });
        await logActivity(tx, {
          actorId: user.id,
          action: "user.password_reset_requested",
          targetType: "user",
          targetId: user.id,
          summary: user.name,
        });
        return { user, token };
      });

      const schoolName = await readSchoolName(app.db);
      return deliverPasswordReset({
        mailer: app.mailer,
        env: app.config,
        log: request.log,
        user: issued.user,
        token: issued.token,
        schoolName,
      });
    },
  );

  app.post(
    "/password-reset/confirm",
    {
      preHandler: enforceIpCeiling,
      config: { rateLimit: authRateLimit(passwordResetConfirmRateLimitKey) },
    },
    async (request, reply) => {
      // Parse and hash first: a policy-invalid password never consumes the token.
      const body = passwordResetConfirmSchema.parse(request.body);
      const passwordHash = await hashPassword(body.password);
      const now = new Date();

      await app.db.transaction(async (tx) => {
        // Lock order matches every other account mutation: user row, then token.
        const userId = await findPasswordResetUserId(tx, body.token);
        if (!userId) throw invalidResetToken();
        const locked = await lockUser(tx, userId);
        if (!locked) throw invalidResetToken();
        if (!(await consumePasswordReset(tx, body.token, userId, now))) {
          throw invalidResetToken();
        }

        const [updated] = await tx
          .update(users)
          .set({ passwordHash, updatedAt: now })
          .where(and(eq(users.id, userId), eq(users.status, "active")))
          .returning({ id: users.id, name: users.name });
        // Paused/archived since the link was issued: roll back, token stays unused.
        if (!updated) throw invalidResetToken();

        await revokeUserRefreshTokens(tx, updated.id);
        await logActivity(tx, {
          actorId: updated.id,
          action: "user.password_reset",
          targetType: "user",
          targetId: updated.id,
          summary: updated.name,
        });
      });

      // No session: the person signs in with the new password next.
      return reply.status(204).send();
    },
  );

  app.post("/logout", async (request, reply) => {
    const rawToken = request.cookies[REFRESH_COOKIE];
    if (rawToken) {
      await app.db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(eq(refreshTokens.tokenHash, hashToken(rawToken)));
    }
    reply.clearCookie(REFRESH_COOKIE, { path: REFRESH_COOKIE_PATH });
    return { success: true };
  });

  app.get(
    "/google/connect",
    async (request, reply) => {
      const config = googleCalendarConfigFromEnv(app.config);
      if (!config) {
        throw new AppError(
          503,
          "GOOGLE_NOT_CONFIGURED",
          "Google Calendar is not configured on this server",
        );
      }

      const user = await userFromRefreshCookie(app, request);
      const scope = googleConnectScope(user.role);
      if (!scope) {
        throw forbidden("Only admins and teachers can connect Google Calendar");
      }

      request.log.info(
        {
          event: "google_oauth_connect_started",
          userId: user.id,
          scope,
          requestedScopes: GOOGLE_OAUTH_SCOPES,
          accessType: "offline",
          prompt: "consent",
        },
        "Starting Google OAuth consent",
      );

      const state = signGoogleState(user.id, app.config.JWT_SECRET);
      return reply.redirect(googleAuthUrl(config, state));
    },
  );

  app.get(
    "/google/callback",
    async (request, reply) => {
      const query = googleCallbackSchema.parse(request.query);
      const config = googleCalendarConfigFromEnv(app.config);
      if (!config) {
        request.log.error(
          { event: "google_oauth_callback_failed", reason: "not_configured" },
          "Google OAuth callback arrived without Google configuration",
        );
        return reply.redirect(googleResultUrl(app, "error"));
      }
      if (query.error) {
        request.log.warn(
          { event: "google_oauth_callback_denied", reason: query.error },
          "Google OAuth consent was denied",
        );
        return reply.redirect(googleResultUrl(app, "denied"));
      }

      const userId = verifyGoogleState(query.state, app.config.JWT_SECRET);
      if (!userId || !query.code) {
        request.log.error(
          {
            event: "google_oauth_callback_failed",
            reason: "invalid_state_or_code",
            hasState: Boolean(query.state),
            hasCode: Boolean(query.code),
          },
          "Google OAuth callback had an invalid state or code",
        );
        return reply.redirect(googleResultUrl(app, "error"));
      }

      // Granular consent can return a code while omitting the Calendar grant.
      // Storing that token would leave every lesson on the static fallback.
      if (!googleScopeGrantsCalendarEvents(query.scope)) {
        request.log.error(
          {
            event: "google_oauth_callback_failed",
            reason: "missing_calendar_scope",
            userId,
            grantedScopes: query.scope ?? "",
            requiredScopes: GOOGLE_OAUTH_SCOPES,
          },
          "Google OAuth callback did not grant Calendar event access",
        );
        return reply.redirect(googleResultUrl(app, "error"));
      }

      try {
        const [user] = await app.db
          .select()
          .from(users)
          .where(eq(users.id, userId))
          .limit(1);
        if (!user || user.status !== "active") {
          request.log.error(
            {
              event: "google_oauth_callback_failed",
              reason: "inactive_user",
              userId,
            },
            "Google OAuth callback user is missing or inactive",
          );
          return reply.redirect(googleResultUrl(app, "error"));
        }
        const scope = googleConnectScope(user.role);
        if (!scope) {
          request.log.error(
            {
              event: "google_oauth_callback_failed",
              reason: "unsupported_role",
              userId,
              role: user.role,
            },
            "Google OAuth callback user cannot own a Google connection",
          );
          return reply.redirect(googleResultUrl(app, "error"));
        }

        const exchange = await exchangeGoogleCode(config, query.code).catch(
          (error: unknown) => {
            request.log.error(
              {
                event: "google_oauth_token_exchange_failed",
                reason:
                  error instanceof GoogleRefreshTokenError
                    ? "no_refresh_token"
                    : "token_exchange_failed",
                userId,
                scope,
                ...googleErrorFields(error),
                err: error,
              },
              "Google OAuth token exchange failed",
            );
            return null;
          },
        );
        if (!exchange) return reply.redirect(googleResultUrl(app, "error"));

        const encrypted = encryptToken(exchange.refreshToken, config.tokenKey);
        const now = new Date();
        try {
          await persistGoogleConnection(app.db, {
            scope,
            userId,
            encryptedToken: encrypted,
            accountEmail: exchange.accountEmail,
            now,
          });
        } catch (error) {
          request.log.error(
            {
              event: "google_oauth_persist_failed",
              reason: "db_write_failed",
              userId,
              scope,
              accountEmail: exchange.accountEmail,
              err: error,
            },
            "Google Calendar connection was not saved",
          );
          return reply.redirect(googleResultUrl(app, "error"));
        }

        // The token is already stored; an audit-log failure must not turn a
        // successful connection into an error redirect.
        try {
          if (scope === "school") {
            await logActivity(app.db, {
              actorId: userId,
              action: "school.google_calendar_connected",
              targetType: "school",
              targetId: "google_meet_account",
              summary:
                exchange.accountEmail ?? "School Google Calendar connected",
            });
          } else {
            await logActivity(app.db, {
              actorId: userId,
              action: "user.google_calendar_connected",
              targetType: "user",
              targetId: userId,
              summary: exchange.accountEmail ?? "Google Calendar connected",
            });
          }
        } catch (error) {
          request.log.warn(
            {
              event: "google_oauth_activity_log_failed",
              userId,
              scope,
              err: error,
            },
            "Google Calendar connection activity log failed",
          );
        }

        request.log.info(
          {
            event: "google_oauth_callback_succeeded",
            userId,
            scope,
            accountEmail: exchange.accountEmail,
          },
          "Google Calendar connected",
        );
        return reply.redirect(googleResultUrl(app, "connected"));
      } catch (error) {
        request.log.error(
          {
            event: "google_oauth_callback_failed",
            reason: "unexpected_failure",
            userId,
            err: error,
          },
          "Google Calendar connect failed",
        );
        return reply.redirect(googleResultUrl(app, "error"));
      }
    },
  );

  app.get(
    "/google/status",
    { preHandler: app.authenticate },
    async (request) => {
      const scope = googleConnectScope(request.user.role);
      if (!scope) {
        throw forbidden("Only admins and teachers can connect Google Calendar");
      }

      const [school] = await app.db
        .select({
          refreshToken: googleMeetAccount.refreshToken,
          accountEmail: googleMeetAccount.accountEmail,
          connectedAt: googleMeetAccount.connectedAt,
        })
        .from(googleMeetAccount)
        .where(eq(googleMeetAccount.id, 1))
        .limit(1);
      const schoolManaged = Boolean(school?.refreshToken);

      if (scope === "school") {
        return {
          configured: Boolean(googleCalendarConfigFromEnv(app.config)),
          scope,
          connected: schoolManaged,
          accountEmail: school?.accountEmail ?? null,
          connectedAt: school?.connectedAt?.toISOString() ?? null,
          schoolManaged,
        };
      }

      const [profile] = await app.db
        .select({
          googleRefreshToken: teacherProfiles.googleRefreshToken,
          googleAccountEmail: teacherProfiles.googleAccountEmail,
          googleConnectedAt: teacherProfiles.googleConnectedAt,
        })
        .from(teacherProfiles)
        .where(eq(teacherProfiles.userId, request.user.sub))
        .limit(1);

      return {
        configured: Boolean(googleCalendarConfigFromEnv(app.config)),
        scope,
        connected: Boolean(profile?.googleRefreshToken),
        accountEmail: profile?.googleAccountEmail ?? null,
        connectedAt: profile?.googleConnectedAt?.toISOString() ?? null,
        schoolManaged,
      };
    },
  );

  app.post(
    "/google/disconnect",
    { preHandler: app.authenticate },
    async (request) => {
      const scope = googleConnectScope(request.user.role);
      if (!scope) {
        throw forbidden("Only admins and teachers can connect Google Calendar");
      }

      if (scope === "school") {
        await app.db
          .update(googleMeetAccount)
          .set({
            refreshToken: null,
            accountEmail: null,
            connectedAt: null,
            updatedAt: new Date(),
          })
          .where(eq(googleMeetAccount.id, 1));

        await logActivity(app.db, {
          actorId: request.user.sub,
          action: "school.google_calendar_disconnected",
          targetType: "school",
          targetId: "google_meet_account",
          summary: "School Google Calendar disconnected",
        });
      } else {
        await app.db
          .update(teacherProfiles)
          .set({
            googleRefreshToken: null,
            googleAccountEmail: null,
            googleConnectedAt: null,
          })
          .where(eq(teacherProfiles.userId, request.user.sub));

        await logActivity(app.db, {
          actorId: request.user.sub,
          action: "user.google_calendar_disconnected",
          targetType: "user",
          targetId: request.user.sub,
          summary: "Google Calendar disconnected",
        });
      }

      return { success: true };
    },
  );

  app.get(
    "/me",
    { preHandler: app.authenticate },
    async (request) => {
      const [user] = await app.db
        .select()
        .from(users)
        .where(eq(users.id, request.user.sub))
        .limit(1);
      if (!user) throw unauthorized("Account no longer exists");

      let profile: unknown = null;
      if (user.role === "teacher") {
        // Explicit columns: the raw row now holds the encrypted Google refresh
        // token, which must never reach the browser.
        const [teacher] = await app.db
          .select({
            id: teacherProfiles.id,
            userId: teacherProfiles.userId,
            managerId: teacherProfiles.managerId,
            headline: teacherProfiles.headline,
            specializations: teacherProfiles.specializations,
            languages: teacherProfiles.languages,
            bio: teacherProfiles.bio,
            hireDate: teacherProfiles.hireDate,
            weeklyGoalHours: teacherProfiles.weeklyGoalHours,
            meetingUrl: teacherProfiles.meetingUrl,
            googleAccountEmail: teacherProfiles.googleAccountEmail,
            googleConnectedAt: teacherProfiles.googleConnectedAt,
          })
          .from(teacherProfiles)
          .where(eq(teacherProfiles.userId, user.id))
          .limit(1);
        profile = teacher ?? null;
      } else if (user.role === "student") {
        const [student] = await app.db
          .select()
          .from(studentProfiles)
          .where(eq(studentProfiles.userId, user.id))
          .limit(1);
        profile = student ?? null;
      }

      return { user: publicUser(app.storage, user), profile };
    },
  );
};
