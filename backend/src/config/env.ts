import { z } from "zod";
import { isValidTimeZone } from "../lib/zoned-time.js";

function isHttpOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/** Empty strings from an env file count as unset. */
export function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== "string") return value;
  return value.trim() === "" ? undefined : value;
}

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

/** `true`/`false` (also 1/0, yes/no, on/off); empty counts as unset. */
const optionalBoolean = z.preprocess((value) => {
  const cleaned = emptyToUndefined(value);
  if (typeof cleaned !== "string") return cleaned;
  const lower = cleaned.trim().toLowerCase();
  if (["true", "1", "yes", "on"].includes(lower)) return true;
  if (["false", "0", "no", "off"].includes(lower)) return false;
  return cleaned;
}, z.boolean().optional());

/** Mail transport encryption names accepted in `MAIL_ENCRYPTION`. */
export const MAIL_ENCRYPTIONS = ["ssl", "smtps", "tls", "starttls", "none", "null"] as const;
export type MailEncryption = (typeof MAIL_ENCRYPTIONS)[number];
const ENCRYPTED_MAIL_TRANSPORTS: readonly MailEncryption[] = ["ssl", "smtps", "tls", "starttls"];

export const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    HOST: z.string().default("0.0.0.0"),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z
      .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
      .default("info"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    ACCESS_TOKEN_TTL: z.string().default("15m"),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
    CORS_ORIGIN: z.string().default("http://localhost:3000"),
    /**
     * Attachment byte storage. `supabase` uses Supabase Storage and is the
     * production default; `local` writes to UPLOAD_DIR and is opt-in for
     * development, tests and the Docker Compose stack. Unset: Supabase when its
     * URL and service-role key are present, local otherwise.
     */
    STORAGE_DRIVER: z.preprocess(
      emptyToUndefined,
      z.enum(["supabase", "local"]).optional(),
    ),
    /** Local directory for uploaded files (`STORAGE_DRIVER=local` only). */
    UPLOAD_DIR: z.string().default("uploads"),
    /** Supabase project URL, e.g. https://your-project.supabase.co */
    SUPABASE_URL: optionalString,
    /** Service-role key. Server-only: never expose it to the browser. */
    SUPABASE_SERVICE_ROLE_KEY: optionalString,
    /** Public (or private) bucket for profile pictures. */
    SUPABASE_AVATAR_BUCKET: z.string().trim().min(1).default("avatars"),
    /** Private bucket for lesson materials and other uploads. */
    SUPABASE_UPLOADS_BUCKET: z.string().trim().min(1).default("uploads"),
    /** Lifetime of signed URLs for private objects (seconds). */
    SUPABASE_SIGNED_URL_EXPIRES_SECONDS: z.coerce
      .number()
      .int()
      .positive()
      .default(3600),
    /**
     * When the avatars bucket is public, expose its public URL directly. Set
     * `false` to serve avatars through the authenticated API route instead.
     */
    SUPABASE_AVATAR_PUBLIC: optionalBoolean.default(true),
    /** Set by Vercel at runtime; used to fail fast instead of writing to /var/task. */
    VERCEL: optionalString,
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** Per-account limit on login, refresh, and password reset (requests per minute). */
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    // Mail and invitations. All optional with no zod defaults; defaults are
    // resolved in code (lib/mailer.ts, lib/invites.ts).
    MAIL_MAILER: z.preprocess(
      emptyToUndefined,
      z.enum(["smtp", "log", "array"]).optional(),
    ),
    MAIL_HOST: optionalString,
    MAIL_PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().optional(),
    ),
    MAIL_USERNAME: optionalString,
    MAIL_PASSWORD: optionalString,
    MAIL_ENCRYPTION: z.preprocess(
      (value) => {
        const cleaned = emptyToUndefined(value);
        return typeof cleaned === "string" ? cleaned.trim().toLowerCase() : cleaned;
      },
      z.enum(MAIL_ENCRYPTIONS).optional(),
    ),
    MAIL_FROM_ADDRESS: optionalString,
    MAIL_FROM_NAME: optionalString,
    APP_URL: optionalString,
    /**
     * Trust `X-Forwarded-For`. Default `false`: without a proxy in front, a
     * client could otherwise pick its own IP bucket for every IP-keyed limiter.
     * Accepts `true`, `false`, a hop count, or a comma-separated CIDR list.
     */
    TRUST_PROXY: optionalString,
    /** Minimum seconds between two invitations for one user (resolved default 30). */
    INVITE_RESEND_COOLDOWN_SECONDS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().nonnegative().optional(),
    ),
    /** Maximum mail-sending invitations per actor per hour (resolved default 20). */
    INVITE_SEND_MAX_PER_HOUR: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().optional(),
    ),
    /** Minutes a self-service password-reset link stays valid (resolved default 60). */
    PASSWORD_RESET_TTL_MINUTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().positive().optional(),
    ),
    /** Minimum seconds between two password-reset links for one user (resolved default 60). */
    PASSWORD_RESET_COOLDOWN_SECONDS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().nonnegative().optional(),
    ),
    /**
     * Where lesson video rooms come from. `static` uses the teacher's personal
     * `meeting_url`; `daily` creates a per-lesson Daily.co room with the API key;
     * `google` creates a Google Calendar event with a Meet link, using the
     * teacher's stored Google refresh token. Unset behaves like `static`.
     */
    MEETING_PROVIDER: z.preprocess(
      emptyToUndefined,
      z.enum(["static", "daily", "google"]).optional(),
    ),
    /** Daily.co REST API key. Server-only: never expose it to the browser. */
    DAILY_API_KEY: optionalString,    /** Minutes a generated room stays joinable past the lesson end (resolved default 15). */
    MEETING_ROOM_EXPIRY_GRACE_MINUTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(0).max(240).optional(),
    ),
    /** Minutes before the lesson start when a generated room opens (resolved default 5). */
    MEETING_ROOM_OPEN_EARLY_MINUTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(0).max(120).optional(),
    ),
    /**
     * Google Cloud OAuth client used by the per-teacher "Connect Google
     * Calendar" flow. All three are required when MEETING_PROVIDER=google.
     * Server-only secrets: never expose them through NEXT_PUBLIC_*.
     */
    GOOGLE_CLIENT_ID: optionalString,
    GOOGLE_CLIENT_SECRET: optionalString,
    /** Must match the authorized redirect URI in the Google Cloud console. */
    GOOGLE_REDIRECT_URI: optionalString,
    /**
     * IANA timezone for Calendar events, e.g. `Asia/Singapore`. Times in the
     * database are naive local clock times, so this keeps events from shifting
     * when the server runs in UTC. Unset: the server's timezone.
     */
    GOOGLE_CALENDAR_TIMEZONE: optionalString,
    /**
     * Optional 32-byte base64 key used to encrypt stored Google refresh
     * tokens (AES-256-GCM). Unset: a key derived from JWT_SECRET, which means
     * rotating JWT_SECRET disconnects every Google Calendar integration.
     */
    GOOGLE_TOKEN_ENCRYPTION_KEY: optionalString,
    /**
     * Shared secret for `GET /api/v1/jobs/notify`. Either this or `CRON_SECRET`
     * enables the route; when neither is set the route 404s. Server-only: never
     * expose it through `NEXT_PUBLIC_*`.
     */
    JOBS_SECRET: optionalString,
    /** Vercel Cron's secret name; accepted as a fallback for `JOBS_SECRET`. */
    CRON_SECRET: optionalString,
    /**
     * IANA timezone the notification job resolves naive lesson wall clocks in.
     * Lesson rows have no offset, so an hourly job must not rely on the server's
     * timezone. Default `Asia/Singapore` (the seed data's zone).
     */
    JOBS_TIMEZONE: z
      .string()
      .trim()
      .min(1)
      .default("Asia/Singapore")
      .refine(isValidTimeZone, "JOBS_TIMEZONE must be an IANA timezone"),
  })
  .superRefine((env, ctx) => {
    const trustProxy = env.TRUST_PROXY?.trim();
    if (trustProxy && /^\d+$/.test(trustProxy) && trustProxy !== "0") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["TRUST_PROXY"],
        message:
          "TRUST_PROXY does not accept a hop count: Fastify fails closed on hop-only trust. Use a comma-separated IP/CIDR list, true, or false.",
      });
    }
  })
  .superRefine((env, ctx) => {
    if (env.MEETING_PROVIDER === "daily" && !env.DAILY_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["DAILY_API_KEY"],
        message: "DAILY_API_KEY is required when MEETING_PROVIDER=daily",
      });
    }
  })
  .superRefine((env, ctx) => {
    if (env.MEETING_PROVIDER !== "google") return;
    const missing: Array<"GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET" | "GOOGLE_REDIRECT_URI"> = [];
    if (!env.GOOGLE_CLIENT_ID) missing.push("GOOGLE_CLIENT_ID");
    if (!env.GOOGLE_CLIENT_SECRET) missing.push("GOOGLE_CLIENT_SECRET");
    if (!env.GOOGLE_REDIRECT_URI) missing.push("GOOGLE_REDIRECT_URI");
    for (const key of missing) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when MEETING_PROVIDER=google`,
      });
    }
    if (env.GOOGLE_REDIRECT_URI && !isHttpOrigin(env.GOOGLE_REDIRECT_URI)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GOOGLE_REDIRECT_URI"],
        message: "GOOGLE_REDIRECT_URI must be an absolute http(s) URL",
      });
    }
  })
  .superRefine((env, ctx) => {
    const key = env.GOOGLE_TOKEN_ENCRYPTION_KEY;
    if (!key) return;
    if (Buffer.from(key, "base64").length !== 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["GOOGLE_TOKEN_ENCRYPTION_KEY"],
        message:
          "GOOGLE_TOKEN_ENCRYPTION_KEY must be 32 bytes encoded as base64 (e.g. `openssl rand -base64 32`)",
      });
    }
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== "production") return;
    checkProductionCors(env, ctx);
    checkProductionMail(env, ctx);
    checkProductionLimits(env, ctx);
  })
  .superRefine(checkStorageConfig);

type ParsedEnv = z.infer<typeof envSchema>;

function checkProductionCors(env: ParsedEnv, ctx: z.RefinementCtx): void {
  const origins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (origins.length === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["CORS_ORIGIN"],
      message: "CORS_ORIGIN must list explicit origins in production",
    });
    return;
  }
  for (const origin of origins) {
    if (origin === "*" || !isHttpOrigin(origin)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CORS_ORIGIN"],
        message:
          "CORS_ORIGIN must not contain '*' or non-http(s) origins in production",
      });
      return;
    }
  }
}

/**
 * Production mail guard. A separate block from the CORS checks so an early
 * CORS return can never skip it. Messages name the key, never the value.
 */
function checkProductionMail(env: ParsedEnv, ctx: z.RefinementCtx): void {
  const fail = (key: keyof ParsedEnv, message: string) => {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
  };
  if (env.MAIL_MAILER !== "smtp") {
    fail("MAIL_MAILER", "MAIL_MAILER must be smtp in production");
  }
  if (!env.MAIL_HOST) fail("MAIL_HOST", "MAIL_HOST is required in production");
  if (!env.MAIL_FROM_ADDRESS) {
    fail("MAIL_FROM_ADDRESS", "MAIL_FROM_ADDRESS is required in production");
  }
  if (!env.APP_URL) {
    fail("APP_URL", "APP_URL is required in production");
  } else if (!isHttpOrigin(env.APP_URL)) {
    fail("APP_URL", "APP_URL must be an http(s) URL in production");
  }
  if (!env.MAIL_ENCRYPTION || !ENCRYPTED_MAIL_TRANSPORTS.includes(env.MAIL_ENCRYPTION)) {
    fail(
      "MAIL_ENCRYPTION",
      "MAIL_ENCRYPTION must be ssl, smtps, tls or starttls in production",
    );
  }
}

/**
 * Storage guard. An explicit `supabase` driver must have both the project URL
 * and the service-role key; a URL that is present must be a real http(s) origin.
 * A half-configured pair is rejected so a deployment cannot silently fall back
 * to a read-only serverless filesystem.
 */
type StorageEnv = {
  STORAGE_DRIVER?: "supabase" | "local";
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
};

function checkStorageConfig(env: StorageEnv, ctx: z.RefinementCtx): void {
  const fail = (key: keyof StorageEnv, message: string) => {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
  };
  const hasUrl = Boolean(env.SUPABASE_URL);
  const hasKey = Boolean(env.SUPABASE_SERVICE_ROLE_KEY);

  if (env.SUPABASE_URL && !isHttpOrigin(env.SUPABASE_URL)) {
    fail("SUPABASE_URL", "SUPABASE_URL must be an http(s) URL");
  }
  if (env.STORAGE_DRIVER === "supabase") {
    if (!hasUrl) fail("SUPABASE_URL", "SUPABASE_URL is required when STORAGE_DRIVER=supabase");
    if (!hasKey) {
      fail(
        "SUPABASE_SERVICE_ROLE_KEY",
        "SUPABASE_SERVICE_ROLE_KEY is required when STORAGE_DRIVER=supabase",
      );
    }
  } else if (hasUrl !== hasKey) {
    fail(
      hasUrl ? "SUPABASE_SERVICE_ROLE_KEY" : "SUPABASE_URL",
      "Set both SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY, or neither",
    );
  }
}

export type Env = z.infer<typeof envSchema>;

/**
 * Hard ceiling for the IP-keyed limiter values in production. The test and
 * smoke harnesses set both to 100000; without this guard a copied env file
 * would silently disable rate limiting in a real deployment.
 */
export const PRODUCTION_LIMITER_MAX = 1000;

/**
 * A separate block from the CORS and mail checks so an early return in either
 * can never skip the limiter guard.
 */
function checkProductionLimits(env: ParsedEnv, ctx: z.RefinementCtx): void {
  const ceiling = (key: "RATE_LIMIT_MAX" | "AUTH_RATE_LIMIT_MAX", value: number) => {
    if (value > PRODUCTION_LIMITER_MAX) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} must not exceed ${PRODUCTION_LIMITER_MAX} in production`,
      });
    }
  };
  ceiling("RATE_LIMIT_MAX", env.RATE_LIMIT_MAX);
  ceiling("AUTH_RATE_LIMIT_MAX", env.AUTH_RATE_LIMIT_MAX);
}

/** Value accepted by Fastify's `trustProxy` option (no hop count: see below). */
export type TrustProxy = boolean | string;

/**
 * Parse `TRUST_PROXY`. Absent, empty, `false` or `0` means no proxy is trusted.
 * `true` trusts every hop. Anything else is passed through as an IP/CIDR list
 * for Fastify's proxy-addr parser. A bare hop count is rejected by the env
 * schema: Fastify 5 fails closed on hop-only trust, so accepting one would
 * silently disable `X-Forwarded-For` handling.
 */
export function resolveTrustProxy(value: string | undefined): TrustProxy {
  const trimmed = value?.trim() ?? "";
  if (trimmed === "" || trimmed === "0") return false;
  const lower = trimmed.toLowerCase();
  if (lower === "false") return false;
  if (lower === "true") return true;
  return trimmed;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

export function corsOrigins(env: Env): string[] {
  return env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}
