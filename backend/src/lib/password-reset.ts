import { and, desc, eq, gt, isNull, lt } from "drizzle-orm";
import type { Env } from "../config/env.js";
import { authTokens } from "../db/schema.js";
import type { DbOrTx } from "./db-handle.js";
import { DEFAULT_SCHOOL_NAME } from "./branding.js";
import { AppError, notFound } from "./errors.js";
import { appBaseUrl, cooldownRemainingSeconds, lockUser } from "./invites.js";
import type { Mailer, MailerKind } from "./mailer.js";
import { renderPasswordResetEmail } from "./password-reset-email.js";
import { generateToken, hashToken } from "./tokens.js";

/** Password-reset links expire this many minutes after they are issued. */
export const PASSWORD_RESET_TTL_MINUTES = 60;
/** Resolved default for `PASSWORD_RESET_COOLDOWN_SECONDS`. */
export const DEFAULT_PASSWORD_RESET_COOLDOWN_SECONDS = 60;
/** Expired reset rows older than this are deleted lazily on the next issue. */
export const PASSWORD_RESET_ROW_RETENTION_DAYS = 7;
/** The only client-visible mail error; SMTP detail never reaches a client. */
export const RESET_SEND_FAILED_MESSAGE =
  "The password reset email could not be sent.";
/** Purpose value stored in `auth_tokens` for self-service resets. */
export const PASSWORD_RESET_PURPOSE = "reset";

/** Response shape of a reset-link request. */
export type ResetOutcome = {
  sent: boolean;
  mode: MailerKind;
  error?: string;
  link?: string;
};

export function resolveResetTtl(
  env: Pick<Env, "PASSWORD_RESET_TTL_MINUTES">,
): number {
  return env.PASSWORD_RESET_TTL_MINUTES ?? PASSWORD_RESET_TTL_MINUTES;
}

export function resolveResetCooldown(
  env: Pick<Env, "PASSWORD_RESET_COOLDOWN_SECONDS">,
): number {
  return (
    env.PASSWORD_RESET_COOLDOWN_SECONDS ??
    DEFAULT_PASSWORD_RESET_COOLDOWN_SECONDS
  );
}

export function resetExpiry(now: Date, ttlMinutes: number): Date {
  return new Date(now.getTime() + ttlMinutes * 60_000);
}

/** `<base>/#reset-password=<token>`. A fragment never reaches a server or a log. */
export function resetLink(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/#reset-password=${token}`;
}

/**
 * Link exposure is limited to non-production runs that do not really send mail
 * (log/array). The caller is always the account owner, so — unlike invites —
 * there is no actor-role check. Production smtp always hides the link.
 */
export function shouldExposeResetLink(input: {
  nodeEnv: Env["NODE_ENV"];
  mailerKind: MailerKind;
  sent: boolean;
}): boolean {
  if (!input.sent) return false;
  return input.mailerKind !== "smtp" && input.nodeEnv !== "production";
}

/** Expire every open (unused, unexpired) reset token of a user. */
export async function expireOpenResets(
  tx: DbOrTx,
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const expired = await tx
    .update(authTokens)
    .set({ expiresAt: now })
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.purpose, PASSWORD_RESET_PURPOSE),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .returning({ id: authTokens.id });
  return expired.length;
}

/**
 * Issue a reset token inside the caller's transaction: lock the user row,
 * require an active account, enforce the per-user cooldown against the newest
 * reset row, expire open resets, prune stale rows, insert the new token.
 * Returns the raw token (never stored).
 *
 * Lock order matches the invite flows (user row, then token rows), so reset,
 * invite, pause, archive and delete paths cannot deadlock with each other.
 */
export async function issuePasswordReset(
  tx: DbOrTx,
  userId: string,
  options: { now: Date; cooldownSeconds: number; ttlMinutes: number },
): Promise<string> {
  const { now, cooldownSeconds, ttlMinutes } = options;
  const user = await lockUser(tx, userId);
  if (!user) throw notFound("User not found");
  if (user.status !== "active") {
    throw new AppError(
      400,
      "INVALID_ACCOUNT_STATE",
      "Password resets are only available for active accounts",
    );
  }

  const [latest] = await tx
    .select({ createdAt: authTokens.createdAt })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.purpose, PASSWORD_RESET_PURPOSE),
      ),
    )
    .orderBy(desc(authTokens.createdAt))
    .limit(1);
  const remaining = cooldownRemainingSeconds(
    latest?.createdAt ?? null,
    now,
    cooldownSeconds,
  );
  if (remaining > 0) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      `A reset link was sent recently, retry in ${remaining} seconds`,
    );
  }

  await expireOpenResets(tx, userId, now);
  const retentionCutoff = new Date(
    now.getTime() - PASSWORD_RESET_ROW_RETENTION_DAYS * 86_400_000,
  );
  await tx
    .delete(authTokens)
    .where(
      and(
        eq(authTokens.userId, userId),
        eq(authTokens.purpose, PASSWORD_RESET_PURPOSE),
        lt(authTokens.expiresAt, retentionCutoff),
      ),
    );

  const token = generateToken();
  await tx.insert(authTokens).values({
    userId,
    tokenHash: hashToken(token),
    purpose: PASSWORD_RESET_PURPOSE,
    expiresAt: resetExpiry(now, ttlMinutes),
    createdAt: now,
  });
  return token;
}

/**
 * Find the user a reset token belongs to, without locking. The caller then
 * locks the user row before consuming, so the reset path takes locks in the
 * same order as every other account mutation.
 */
export async function findPasswordResetUserId(
  tx: DbOrTx,
  rawToken: string,
): Promise<string | null> {
  const [row] = await tx
    .select({ userId: authTokens.userId })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(rawToken)),
        eq(authTokens.purpose, PASSWORD_RESET_PURPOSE),
      ),
    )
    .limit(1);
  return row?.userId ?? null;
}

/**
 * Consume an open reset token for an already-locked user. Returns false when
 * the token is used, expired, unknown, or belongs to another user.
 */
export async function consumePasswordReset(
  tx: DbOrTx,
  rawToken: string,
  userId: string,
  now: Date,
): Promise<boolean> {
  const rows = await tx
    .update(authTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(rawToken)),
        eq(authTokens.purpose, PASSWORD_RESET_PURPOSE),
        eq(authTokens.userId, userId),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .returning({ id: authTokens.id });
  return rows.length === 1;
}

type ResetLogger = { warn: (obj: object, message?: string) => void };

function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === "string" && code.length <= 64) return code;
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string" && name.length <= 64) return name;
  }
  return "UNKNOWN";
}

/**
 * Render and send the reset email after the transaction committed. Never
 * throws: a failure becomes `sent:false` with the fixed generic error and one
 * warning that carries only the error code (no token, link, body or address).
 */
export async function deliverPasswordReset(input: {
  mailer: Mailer;
  env: Pick<Env, "NODE_ENV" | "APP_URL" | "CORS_ORIGIN" | "PASSWORD_RESET_TTL_MINUTES">;
  log: ResetLogger;
  user: { name: string; email: string };
  token: string;
  /** Current admin-saved school name; the shared fallback when omitted. */
  schoolName?: string;
}): Promise<ResetOutcome> {
  const { mailer, env, log, user, token } = input;
  const minutes = resolveResetTtl(env);
  const link = resetLink(appBaseUrl(env), token);
  const email = renderPasswordResetEmail({
    name: user.name,
    link,
    minutes,
    schoolName: input.schoolName?.trim() || DEFAULT_SCHOOL_NAME,
  });

  let sent = false;
  try {
    await mailer.send({ to: user.email, ...email });
    sent = true;
  } catch (error) {
    log.warn({ mailErrorCode: errorCode(error) }, "password reset email failed");
  }

  const outcome: ResetOutcome = { sent, mode: mailer.kind };
  if (!sent) outcome.error = RESET_SEND_FAILED_MESSAGE;
  if (
    shouldExposeResetLink({
      nodeEnv: env.NODE_ENV,
      mailerKind: mailer.kind,
      sent,
    })
  ) {
    outcome.link = link;
  }
  return outcome;
}
