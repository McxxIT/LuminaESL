import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/build-app";
import type { Env } from "../src/config/env";
import {
  REFRESH_COOKIE_PATH,
  refreshCookieOptions,
} from "../src/lib/refresh-tokens";
import {
  forgotPasswordRateLimitKey,
  loginRateLimitKey,
  passwordResetConfirmRateLimitKey,
  passwordResetRequestRateLimitKey,
  refreshRateLimitKey,
} from "../src/routes/auth";

/**
 * Auth lifecycle checks that need no database: refresh-cookie attributes and the
 * per-route auth limiter. Limiter requests use invalid bodies, so each request
 * passes the limiter (preHandler) and then fails Zod validation in the handler
 * with a 400 before any query runs.
 */

const baseEnv: Env = {
  NODE_ENV: "test",
  HOST: "127.0.0.1",
  PORT: 0,
  LOG_LEVEL: "error",
  DATABASE_URL: "postgres://postgres:postgres@localhost:5432/lumina_test",
  JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
  ACCESS_TOKEN_TTL: "15m",
  REFRESH_TOKEN_TTL_DAYS: 30,
  CORS_ORIGIN: "http://localhost:3000",
  UPLOAD_DIR: "uploads",
  SUPABASE_AVATAR_BUCKET: "avatars",
  SUPABASE_UPLOADS_BUCKET: "uploads",
  SUPABASE_SIGNED_URL_EXPIRES_SECONDS: 3600,
  SUPABASE_AVATAR_PUBLIC: true,
  RATE_LIMIT_MAX: 300,
  AUTH_RATE_LIMIT_MAX: 30,
  JOBS_TIMEZONE: "Asia/Singapore",
};

describe("refreshCookieOptions", () => {
  it("should build refresh cookie options with secure only in production", () => {
    const dev = refreshCookieOptions({ NODE_ENV: "development", REFRESH_TOKEN_TTL_DAYS: 30 });
    expect(dev).toEqual({
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/api/v1/auth",
      maxAge: 30 * 86_400,
    });
    expect(REFRESH_COOKIE_PATH).toBe("/api/v1/auth");
    expect(refreshCookieOptions({ NODE_ENV: "test", REFRESH_TOKEN_TTL_DAYS: 7 }).secure).toBe(false);
    const prod = refreshCookieOptions({ NODE_ENV: "production", REFRESH_TOKEN_TTL_DAYS: 7 });
    expect(prod.secure).toBe(true);
    expect(prod.httpOnly).toBe(true);
    expect(prod.sameSite).toBe("lax");
    expect(prod.maxAge).toBe(7 * 86_400);
  });
});

describe("auth limiter key generators", () => {
  const fake = (parts: Record<string, unknown>) =>
    parts as unknown as Parameters<typeof loginRateLimitKey>[0];

  it("should never throw on missing or malformed inputs", () => {
    for (const request of [
      fake({}),
      fake({ ip: "1.2.3.4", body: null }),
      fake({ ip: "1.2.3.4", body: "text" }),
      fake({ ip: "1.2.3.4", body: { email: 42 } }),
      fake({ ip: "1.2.3.4", cookies: null, user: "x" }),
      fake({ ip: "1.2.3.4", cookies: { refresh_token: ["a"] }, user: { sub: 7 } }),
    ]) {
      expect(() => loginRateLimitKey(request)).not.toThrow();
      expect(() => refreshRateLimitKey(request)).not.toThrow();
      expect(() => forgotPasswordRateLimitKey(request)).not.toThrow();
      expect(() => passwordResetRequestRateLimitKey(request)).not.toThrow();
      expect(() => passwordResetConfirmRateLimitKey(request)).not.toThrow();
    }
  });

  it("should normalize and hash the email so keys stay short and case-insensitive", () => {
    const a = loginRateLimitKey(fake({ ip: "1.2.3.4", body: { email: "  Ana@School.TEST " } }));
    const b = loginRateLimitKey(fake({ ip: "1.2.3.4", body: { email: "ana@school.test" } }));
    const huge = loginRateLimitKey(fake({ ip: "1.2.3.4", body: { email: "x".repeat(100_000) } }));
    expect(a).toBe(b);
    expect(a).not.toContain("ana");
    expect(huge.length).toBeLessThan(100);
  });
});

describe("auth rate limits", () => {
  let perAccount: FastifyInstance;
  let perIp: FastifyInstance;

  beforeAll(async () => {
    perAccount = await buildApp({ env: { ...baseEnv, AUTH_RATE_LIMIT_MAX: 3, RATE_LIMIT_MAX: 1000 } });
    perIp = await buildApp({ env: { ...baseEnv, AUTH_RATE_LIMIT_MAX: 1000, RATE_LIMIT_MAX: 4 } });
    await perAccount.ready();
    await perIp.ready();
  });

  afterAll(async () => {
    await perAccount.close();
    await perIp.close();
  });

  const login = (app: FastifyInstance, email: string) =>
    app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email, password: "" } });

  it("should return 429 after the auth cap with per-email buckets and a per-IP ceiling", async () => {
    for (let i = 0; i < 3; i += 1) {
      expect((await login(perAccount, "first-not-an-email")).statusCode).toBe(400);
    }
    const tripped = await login(perAccount, "first-not-an-email");
    expect(tripped.statusCode).toBe(429);

    // A different email has its own bucket on the same IP.
    expect((await login(perAccount, "second-not-an-email")).statusCode).toBe(400);
    // Email keys are normalized, so case changes do not open a new bucket.
    expect((await login(perAccount, "FIRST-NOT-AN-EMAIL")).statusCode).toBe(429);

    // Rotating emails cannot evade the coarse per-IP ceiling.
    const statuses: number[] = [];
    for (let i = 0; i < 6; i += 1) {
      statuses.push((await login(perIp, `rotating-${i}-not-an-email`)).statusCode);
    }
    expect(statuses.slice(0, 4)).toEqual([400, 400, 400, 400]);
    expect(statuses.slice(4)).toEqual([429, 429]);
  });

  it("should key the signed-in reset request by the verified user.sub", () => {
    const fake = (parts: Record<string, unknown>) =>
      parts as unknown as Parameters<typeof passwordResetRequestRateLimitKey>[0];
    const alice = "00000000-0000-0000-0000-00000000a11c";
    const a = passwordResetRequestRateLimitKey(fake({ ip: "1.2.3.4", user: { sub: alice } }));
    const b = passwordResetRequestRateLimitKey(fake({ ip: "1.2.3.4", user: { sub: alice } }));
    const other = passwordResetRequestRateLimitKey(
      fake({ ip: "1.2.3.4", user: { sub: "00000000-0000-0000-0000-000000000b0b" } }),
    );
    expect(a).toBe(b);
    expect(a).not.toBe(other);
    expect(a).not.toContain(alice);
  });

  it("should bucket forgot-password by IP and email without touching the database", async () => {
    const body = (email: string) => ({ method: "POST" as const, url: "/api/v1/auth/forgot-password", payload: { email } });
    for (let i = 0; i < 3; i += 1) {
      // Invalid address: Zod rejects it before any lookup.
      expect((await perAccount.inject(body("first-not-an-email"))).statusCode).toBe(400);
    }
    expect((await perAccount.inject(body("first-not-an-email"))).statusCode).toBe(429);
    // Normalized keys: case changes share the bucket.
    expect((await perAccount.inject(body("FIRST-NOT-AN-EMAIL"))).statusCode).toBe(429);
    // A different email has its own bucket.
    expect((await perAccount.inject(body("second-not-an-email"))).statusCode).toBe(400);
  });

  it("should bucket reset-confirm by IP and reject a weak payload before any query", async () => {
    const confirm = () =>
      perAccount.inject({
        method: "POST",
        url: "/api/v1/auth/password-reset/confirm",
        payload: { token: "short", password: "short" },
      });
    for (let i = 0; i < 3; i += 1) {
      expect((await confirm()).statusCode).toBe(400);
    }
    expect((await confirm()).statusCode).toBe(429);
  });

  it("should limit refresh by cookie without touching the database", async () => {
    const refresh = (cookie?: string) =>
      perAccount.inject({
        method: "POST",
        url: "/api/v1/auth/refresh",
        ...(cookie ? { cookies: { refresh_token: cookie } } : {}),
      });
    // No cookie: rejected 401 by the handler before any query.
    for (let i = 0; i < 3; i += 1) {
      expect((await refresh()).statusCode).toBe(401);
    }
    expect((await refresh()).statusCode).toBe(429);
  });
});
