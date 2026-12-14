import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/build-app";
import type { Env } from "../src/config/env";

const env: Env = {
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

describe("Lumina API", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("exposes a health check", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok" });
  });

  it("returns a structured 404", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/does-not-exist",
    });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("rejects protected routes without a token", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/lessons",
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
  });

  it("refuses to open a booking slot whose start time has passed", async () => {
    const token = app.jwt.sign({
      sub: "00000000-0000-4000-8000-000000000001",
      role: "admin",
      email: "admin@example.test",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/bookings/slots",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        teacherId: "00000000-0000-4000-8000-000000000002",
        date: "2020-01-01",
        time: "10:00",
      },
    });
    // The past check runs before any teacher/slot lookup, so this is DB-free.
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: { code: "BAD_REQUEST", message: "Past slots cannot be opened" },
    });
  });

  it("refuses to schedule a lesson whose start time has passed", async () => {
    const token = app.jwt.sign({
      sub: "00000000-0000-4000-8000-000000000001",
      role: "admin",
      email: "admin@example.test",
    });
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/lessons",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        teacherId: "00000000-0000-4000-8000-000000000002",
        studentId: "00000000-0000-4000-8000-000000000003",
        date: "2020-01-01",
        time: "10:00",
        title: "Past lesson",
      },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: {
        code: "BAD_REQUEST",
        message: "That time has already passed. Choose a future slot",
      },
    });
  });

  it("validates request bodies before hitting the database", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/auth/login",
      payload: { email: "not-an-email", password: "" },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR" },
    });
  });
});

describe("readiness probe", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    // A closed local port fails with ECONNREFUSED immediately, so the probe
    // exercises the real failure path without a mock or a slow timeout.
    app = await buildApp({
      env: {
        ...env,
        DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:1/lumina_unreachable",
      },
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("keeps /health database-free", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: "ok" });
  });

  it("answers 503 without driver detail when the database is unreachable", async () => {
    const response = await app.inject({ method: "GET", url: "/health/ready" });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: "unavailable" });
  });
});
