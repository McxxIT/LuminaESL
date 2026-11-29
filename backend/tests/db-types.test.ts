import { describe, expect, it } from "vitest";
import postgres from "postgres";
import { pgTypes } from "../src/plugins/db";
import {
  PRODUCTION_LIMITER_MAX,
  envSchema,
  resolveTrustProxy,
} from "../src/config/env";

describe("numeric type parser", () => {
  it("targets the numeric OID 1700", () => {
    expect(pgTypes.numeric.to).toBe(1700);
    expect(pgTypes.numeric.from).toContain(1700);
  });

  it("should register the numeric parser for OID 1700 via the from option", async () => {
    const client = postgres("postgres://x@127.0.0.1:1/x", { types: pgTypes });
    const parser = client.options.parsers[1700];
    expect(typeof parser).toBe("function");
    expect(parser?.("12.00")).toBe(12);
    expect(parser?.("-0.50")).toBe(-0.5);
    await client.end({ timeout: 0 });
  });

  it("should parse numeric 12.00 as number 12", () => {
    expect(pgTypes.numeric.parse("12.00")).toBe(12);
    expect(pgTypes.numeric.serialize(1.5)).toBe("1.5");
  });
});

describe("env defaults", () => {
  it("should default RATE_LIMIT_MAX to 300", () => {
    const env = envSchema.parse({
      DATABASE_URL: "postgres://x@localhost/x",
      JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
    });
    expect(env.RATE_LIMIT_MAX).toBe(300);
  });

  const base = {
    DATABASE_URL: "postgres://x@localhost/x",
    JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
  };

  it("should default AUTH_RATE_LIMIT_MAX to 30 and reject wildcard CORS_ORIGIN in production", () => {
    expect(envSchema.parse(base).AUTH_RATE_LIMIT_MAX).toBe(30);
    expect(envSchema.parse({ ...base, AUTH_RATE_LIMIT_MAX: "100000" }).AUTH_RATE_LIMIT_MAX).toBe(100000);

    for (const CORS_ORIGIN of ["*", "", " , ", "http://a.example,*", "ftp://files.example"]) {
      const result = envSchema.safeParse({ ...base, NODE_ENV: "production", CORS_ORIGIN });
      expect(result.success, `CORS_ORIGIN=${JSON.stringify(CORS_ORIGIN)}`).toBe(false);
      if (!result.success) {
        expect(result.error.issues.some((issue) => issue.path.includes("CORS_ORIGIN"))).toBe(true);
      }
    }
  });

  it("should leave INVITE_SEND_MAX_PER_HOUR optional and reject non-positive values", () => {
    expect(envSchema.parse(base).INVITE_SEND_MAX_PER_HOUR).toBeUndefined();
    expect(envSchema.parse({ ...base, INVITE_SEND_MAX_PER_HOUR: "" }).INVITE_SEND_MAX_PER_HOUR).toBeUndefined();
    expect(envSchema.parse({ ...base, INVITE_SEND_MAX_PER_HOUR: "5" }).INVITE_SEND_MAX_PER_HOUR).toBe(5);
    expect(envSchema.safeParse({ ...base, INVITE_SEND_MAX_PER_HOUR: "0" }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, INVITE_SEND_MAX_PER_HOUR: "-1" }).success).toBe(false);
  });

  it("should accept explicit CORS origins in production and wildcard outside production", () => {
    expect(
      envSchema.safeParse({
        ...base,
        NODE_ENV: "production",
        CORS_ORIGIN: "https://app.lumina.school, https://admin.lumina.school",
        // Production also requires a complete mail configuration (env-mail.test.ts).
        MAIL_MAILER: "smtp",
        MAIL_HOST: "smtp.lumina.school",
        MAIL_ENCRYPTION: "ssl",
        MAIL_FROM_ADDRESS: "school@lumina.school",
        APP_URL: "https://app.lumina.school",
      }).success,
    ).toBe(true);
    expect(envSchema.safeParse({ ...base, NODE_ENV: "development", CORS_ORIGIN: "*" }).success).toBe(true);
  });
});

describe("production limiter ceiling", () => {
  // A complete production env: the CORS and mail guards must pass so the
  // limiter guard is the only thing under test.
  const prodBase = {
    NODE_ENV: "production",
    DATABASE_URL: "postgres://x@localhost/x",
    JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
    CORS_ORIGIN: "https://app.lumina.school",
    MAIL_MAILER: "smtp",
    MAIL_HOST: "smtp.lumina.school",
    MAIL_ENCRYPTION: "ssl",
    MAIL_FROM_ADDRESS: "school@lumina.school",
    APP_URL: "https://app.lumina.school",
  };

  it("should accept both limiter keys at exactly the ceiling", () => {
    const result = envSchema.safeParse({
      ...prodBase,
      RATE_LIMIT_MAX: String(PRODUCTION_LIMITER_MAX),
      AUTH_RATE_LIMIT_MAX: String(PRODUCTION_LIMITER_MAX),
    });
    expect(result.success).toBe(true);
  });

  it("should reject RATE_LIMIT_MAX above the ceiling in production", () => {
    const result = envSchema.safeParse({
      ...prodBase,
      RATE_LIMIT_MAX: String(PRODUCTION_LIMITER_MAX + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes("RATE_LIMIT_MAX"))).toBe(true);
    }
  });

  it("should reject AUTH_RATE_LIMIT_MAX above the ceiling in production", () => {
    const result = envSchema.safeParse({
      ...prodBase,
      AUTH_RATE_LIMIT_MAX: String(PRODUCTION_LIMITER_MAX + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes("AUTH_RATE_LIMIT_MAX"))).toBe(true);
    }
  });

  it("should leave development and test unconstrained", () => {
    for (const NODE_ENV of ["development", "test"] as const) {
      expect(
        envSchema.safeParse({
          DATABASE_URL: "postgres://x@localhost/x",
          JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
          NODE_ENV,
          RATE_LIMIT_MAX: "100000",
          AUTH_RATE_LIMIT_MAX: "100000",
        }).success,
      ).toBe(true);
    }
  });
});

describe("resolveTrustProxy", () => {
  it("should default to trusting nothing", () => {
    expect(resolveTrustProxy(undefined)).toBe(false);
    expect(resolveTrustProxy("")).toBe(false);
    expect(resolveTrustProxy("   ")).toBe(false);
    expect(resolveTrustProxy("false")).toBe(false);
    expect(resolveTrustProxy("FALSE")).toBe(false);
    expect(resolveTrustProxy("0")).toBe(false);
  });

  it("should accept a boolean or a CIDR list", () => {
    expect(resolveTrustProxy("true")).toBe(true);
    expect(resolveTrustProxy("TRUE")).toBe(true);
    expect(resolveTrustProxy("10.0.0.0/8, 172.16.0.0/12")).toBe("10.0.0.0/8, 172.16.0.0/12");
  });

  it("should reject a hop count, which Fastify 5 fails closed on", () => {
    const result = envSchema.safeParse({
      DATABASE_URL: "postgres://x@localhost/x",
      JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
      TRUST_PROXY: "2",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.path.includes("TRUST_PROXY"))).toBe(true);
    }
  });

  it("should accept an explicit false, true or CIDR list in the env schema", () => {
    for (const TRUST_PROXY of ["false", "true", "0", "10.0.0.0/8"]) {
      expect(
        envSchema.safeParse({
          DATABASE_URL: "postgres://x@localhost/x",
          JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
          TRUST_PROXY,
        }).success,
        `TRUST_PROXY=${TRUST_PROXY}`,
      ).toBe(true);
    }
  });

  it("should leave TRUST_PROXY optional in the env schema", () => {
    const parsed = envSchema.parse({
      DATABASE_URL: "postgres://x@localhost/x",
      JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
    });
    expect(parsed.TRUST_PROXY).toBeUndefined();
    expect(resolveTrustProxy(parsed.TRUST_PROXY)).toBe(false);
  });
});
