import { z } from "zod";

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
     * Attachment byte storage. `local` writes to UPLOAD_DIR (dev, tests, Docker
     * Compose); `vercel-blob` uses Vercel Blob and is required on Vercel, whose
     * function filesystem is read-only. Unset: Vercel Blob when its credentials
     * are present, local otherwise.
     */
    STORAGE_DRIVER: z.preprocess(
      emptyToUndefined,
      z.enum(["local", "vercel-blob"]).optional(),
    ),
    UPLOAD_DIR: z.string().default("uploads"),
    /** Access level of the connected Vercel Blob store (default private). */
    BLOB_ACCESS: z.preprocess(
      emptyToUndefined,
      z.enum(["private", "public"]).optional(),
    ),
    /** Static Vercel Blob read-write token (set when the store is connected). */
    BLOB_READ_WRITE_TOKEN: optionalString,
    /** Vercel Blob store id, paired with the runtime OIDC token. */
    BLOB_STORE_ID: optionalString,
    /** Runtime OIDC token Vercel injects for Blob access. */
    VERCEL_OIDC_TOKEN: optionalString,
    /** Set by Vercel at runtime; used to fail fast instead of writing to /var/task. */
    VERCEL: optionalString,
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** Per-account limit on login, refresh, and change-password (requests per minute). */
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
    if (env.NODE_ENV !== "production") return;
    checkProductionCors(env, ctx);
    checkProductionMail(env, ctx);
    checkProductionLimits(env, ctx);
  });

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
