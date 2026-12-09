import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/build-app";
import { envSchema } from "../src/config/env";
import { signGoogleState } from "../src/lib/google-calendar";

const env = envSchema.parse({
  NODE_ENV: "test",
  LOG_LEVEL: "error",
  DATABASE_URL: "postgres://postgres:postgres@localhost:5432/lumina_test",
  JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
  MEETING_PROVIDER: "google",
  GOOGLE_CLIENT_ID: "client-id.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:4000/api/v1/auth/google/callback",
});

const USER_ID = "00000000-0000-0000-0000-00000000a11c";

describe("Google OAuth callback scope gate", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("rejects an identity-only grant before touching the database", async () => {
    const state = signGoogleState(USER_ID, env.JWT_SECRET);
    const scope =
      "email https://www.googleapis.com/auth/userinfo.email openid";

    const response = await app.inject({
      method: "GET",
      url:
        `/api/v1/auth/google/callback?code=test-code` +
        `&state=${encodeURIComponent(state)}` +
        `&scope=${encodeURIComponent(scope)}`,
    });

    expect(response.statusCode).toBe(302);
    expect(response.headers.location).toContain("google=error");
  });
});
