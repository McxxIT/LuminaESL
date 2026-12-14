import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/build-app";
import { envSchema } from "../src/config/env";
import type { Env } from "../src/config/env";
import {
  configuredJobSecrets,
  extractJobSecret,
} from "../src/routes/jobs";

const base = {
  NODE_ENV: "test" as const,
  DATABASE_URL: "postgres://postgres:postgres@localhost:5432/lumina_test",
  JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
};

function env(overrides: Record<string, string | undefined> = {}): Env {
  return envSchema.parse({ ...base, ...overrides });
}

describe("jobs route guards", () => {
  let disabled: FastifyInstance;
  let guarded: FastifyInstance;

  beforeAll(async () => {
    disabled = await buildApp({ env: env() });
    guarded = await buildApp({ env: env({ JOBS_SECRET: "jobs-secret" }) });
    await disabled.ready();
    await guarded.ready();
  });

  afterAll(async () => {
    await disabled.close();
    await guarded.close();
  });

  it("registers the GET route", () => {
    expect(
      guarded.hasRoute({ method: "GET", url: "/api/v1/jobs/notify" }),
    ).toBe(true);
  });

  it("answers 404 when no secret is configured", async () => {
    const response = await disabled.inject({
      method: "GET",
      url: "/api/v1/jobs/notify",
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("answers 401 without a secret and with the wrong secret", async () => {
    const missing = await guarded.inject({
      method: "GET",
      url: "/api/v1/jobs/notify",
    });
    expect(missing.statusCode).toBe(401);

    const wrong = await guarded.inject({
      method: "GET",
      url: "/api/v1/jobs/notify",
      headers: { authorization: "Bearer nope" },
    });
    expect(wrong.statusCode).toBe(401);

    const wrongHeader = await guarded.inject({
      method: "GET",
      url: "/api/v1/jobs/notify",
      headers: { "x-jobs-secret": "nope" },
    });
    expect(wrongHeader.statusCode).toBe(401);
  });
});

describe("job secret helpers", () => {
  it("accepts either configured secret name", () => {
    expect(configuredJobSecrets(env())).toEqual([]);
    expect(configuredJobSecrets(env({ JOBS_SECRET: "a" }))).toEqual(["a"]);
    expect(configuredJobSecrets(env({ CRON_SECRET: "b" }))).toEqual(["b"]);
    expect(
      configuredJobSecrets(env({ JOBS_SECRET: "a", CRON_SECRET: "b" })),
    ).toEqual(["a", "b"]);
  });

  it("reads a bearer token or the x-jobs-secret header", () => {
    expect(extractJobSecret({})).toBeNull();
    expect(extractJobSecret({ authorization: "Basic abc" })).toBeNull();
    expect(extractJobSecret({ authorization: "Bearer abc" })).toBe("abc");
    expect(extractJobSecret({ authorization: "bearer  abc  " })).toBe("abc");
    expect(extractJobSecret({ "x-jobs-secret": "xyz" })).toBe("xyz");
    expect(extractJobSecret({ "x-jobs-secret": ["first", "second"] })).toBe(
      "first",
    );
  });
});
