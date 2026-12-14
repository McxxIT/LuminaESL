import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import type {
  SchoolCollections,
  SchoolSettings,
} from "../../frontend/app/lib/school/types";
import { SCHOOL_SCHEMA_VERSION as UI_SCHEMA_VERSION } from "../../frontend/app/lib/school/types";
import { STUDENT_VISIBLE_NOTE_SINCE as UI_NOTE_SINCE } from "../../frontend/app/lib/school/types";
import { buildApp } from "../src/build-app";
import { STUDENT_VISIBLE_NOTE_SINCE } from "../src/lib/lesson-decisions";
import type { Env } from "../src/config/env";
import {
  BOOTSTRAP_COLLECTION_KEYS,
  BOOTSTRAP_SETTINGS_KEYS,
  SCHOOL_SCHEMA_VERSION,
} from "../src/routes/school";
import { DEFAULT_PREFERENCES } from "../src/lib/preferences";
import { DEFAULT_SCHOOL_PREFERENCES } from "../../frontend/app/lib/school/preferences";

/**
 * Contract tests between the API payloads and the frontend school types. These do
 * not touch the database: the type checks fail the build if the two sides drift,
 * and the route checks fail if a command the adapter relies on disappears.
 */

type AssertNever<T extends never> = T;
type MissingCollection = Exclude<
  keyof SchoolCollections,
  (typeof BOOTSTRAP_COLLECTION_KEYS)[number]
>;
type ExtraCollection = Exclude<
  (typeof BOOTSTRAP_COLLECTION_KEYS)[number],
  keyof SchoolCollections
>;
type MissingSetting = Exclude<
  keyof SchoolSettings,
  (typeof BOOTSTRAP_SETTINGS_KEYS)[number]
>;
type ExtraSetting = Exclude<
  (typeof BOOTSTRAP_SETTINGS_KEYS)[number],
  keyof SchoolSettings
>;

const collectionContract: [
  AssertNever<MissingCollection>,
  AssertNever<ExtraCollection>,
] | null = null;
const settingsContract: [
  AssertNever<MissingSetting>,
  AssertNever<ExtraSetting>,
] | null = null;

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

describe("school contract", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("shares the school schema version with the frontend", () => {
    expect(SCHOOL_SCHEMA_VERSION).toBe(UI_SCHEMA_VERSION);
  });

  it("backend and frontend STUDENT_VISIBLE_NOTE_SINCE are equal", () => {
    expect(STUDENT_VISIBLE_NOTE_SINCE).toBe(UI_NOTE_SINCE);
    expect(Number.isFinite(Date.parse(STUDENT_VISIBLE_NOTE_SINCE))).toBe(true);
  });

  it("keeps the bootstrap payload keys in sync with SchoolCollections", () => {
    // The tuple assignments above make the type checker reject any added or
    // removed collection/setting key; the runtime assertion keeps the test honest.
    expect(collectionContract).toBeNull();
    expect(settingsContract).toBeNull();
    expect(BOOTSTRAP_COLLECTION_KEYS).toHaveLength(19);
    expect(BOOTSTRAP_SETTINGS_KEYS).toHaveLength(9);
  });

  it("keeps the backend and frontend preference key sets equal", () => {
    expect(Object.keys(DEFAULT_PREFERENCES).sort()).toEqual(
      Object.keys(DEFAULT_SCHOOL_PREFERENCES).sort(),
    );
  });

  it("exposes self-only preference routes behind authentication", async () => {
    expect(app.hasRoute({ method: "GET", url: "/api/v1/preferences" })).toBe(true);
    expect(app.hasRoute({ method: "PATCH", url: "/api/v1/preferences" })).toBe(true);

    for (const call of [
      { method: "GET" as const, url: "/api/v1/preferences" },
      {
        method: "PATCH" as const,
        url: "/api/v1/preferences",
        payload: { theme: "dark" },
      },
    ]) {
      const response = await app.inject(call);
      expect(response.statusCode).toBe(401);
    }
  });

  it("registers the bootstrap and command routes the adapter uses", () => {
    expect(
      app.hasRoute({ method: "GET", url: "/api/v1/school/bootstrap" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/lessons/:id/complete" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/lessons/:id/ratings" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/lessons/:id/cancel" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/lessons/:id/absence" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/requests/:id/review" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "GET", url: "/api/v1/activity" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/uploads" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "GET", url: "/api/v1/uploads/:id/download" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "GET", url: "/api/v1/notifications" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "GET", url: "/api/v1/notifications/state" }),
    ).toBe(true);
    expect(
      app.hasRoute({ method: "PATCH", url: "/api/v1/notifications/state" }),
    ).toBe(true);
  });

  it("exposes the bootstrap endpoint behind authentication", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/school/bootstrap",
    });
    expect(response.statusCode).toBe(401);
  });

  it("keeps the activity log admin-only", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/activity",
    });
    expect(response.statusCode).toBe(401);
  });

  it("keeps credit administration staff-managed", async () => {
    const anonymous = await app.inject({
      method: "POST",
      url: "/api/v1/credits",
      payload: { studentId: "00000000-0000-0000-0000-000000000000", hours: 1, reason: "purchase" },
    });
    expect(anonymous.statusCode).toBe(401);

    // A student token passes authentication but must be rejected by the role
    // gate before the handler touches the database (Phase 02 policy).
    const studentToken = app.jwt.sign({
      sub: "00000000-0000-0000-0000-000000000001",
      role: "student",
      email: "student@example.test",
    });
    const student = await app.inject({
      method: "POST",
      url: "/api/v1/credits",
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { studentId: "00000000-0000-0000-0000-000000000001", hours: 1, reason: "purchase" },
    });
    expect(student.statusCode).toBe(403);
  });

  it("exposes uploads and notification state behind authentication", async () => {
    const uploads = await app.inject({ method: "POST", url: "/api/v1/uploads" });
    expect(uploads.statusCode).toBe(401);
    const state = await app.inject({
      method: "GET",
      url: "/api/v1/notifications/state",
    });
    expect(state.statusCode).toBe(401);
    const patch = await app.inject({
      method: "PATCH",
      url: "/api/v1/notifications/state",
      payload: { readIds: [] },
    });
    expect(patch.statusCode).toBe(401);
  });

  it("should expose the reset routes and require a session only for the self request", async () => {
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/forgot-password" })).toBe(true);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/password-reset" })).toBe(true);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/password-reset/confirm" })).toBe(true);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/change-password" })).toBe(false);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/users/:id/reset-password" })).toBe(true);

    // The signed-in request needs a session; it has no body to validate.
    const self = await app.inject({ method: "POST", url: "/api/v1/auth/password-reset" });
    expect(self.statusCode).toBe(401);

    // Public routes reject malformed bodies before any lookup.
    for (const [url, payload] of [
      ["/api/v1/auth/forgot-password", {}],
      ["/api/v1/auth/forgot-password", { email: "not-an-email" }],
      ["/api/v1/auth/forgot-password", { email: "a@b.test", next: "/admin" }],
      ["/api/v1/auth/password-reset/confirm", {}],
      ["/api/v1/auth/password-reset/confirm", { token: "short", password: "short" }],
      [
        "/api/v1/auth/password-reset/confirm",
        { token: "a".repeat(43), password: "Password123!", role: "admin" },
      ],
    ] as const) {
      const response = await app.inject({ method: "POST", url, payload });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }

    const target = "00000000-0000-0000-0000-000000000002";
    const anonymous = await app.inject({
      method: "POST",
      url: `/api/v1/users/${target}/reset-password`,
      payload: { newPassword: "Different456!" },
    });
    expect(anonymous.statusCode).toBe(401);

    const studentToken = app.jwt.sign({
      sub: "00000000-0000-0000-0000-000000000001",
      role: "student",
      email: "student@example.test",
    });
    const student = await app.inject({
      method: "POST",
      url: `/api/v1/users/${target}/reset-password`,
      headers: { authorization: `Bearer ${studentToken}` },
      payload: { newPassword: "Different456!" },
    });
    expect(student.statusCode).toBe(403);
  });

  it("should return 401 for an anonymous PATCH /users/:id", async () => {
    expect(app.hasRoute({ method: "PATCH", url: "/api/v1/users/:id" })).toBe(true);
    const anonymous = await app.inject({
      method: "PATCH",
      url: "/api/v1/users/00000000-0000-0000-0000-000000000005",
      payload: { name: "Nobody" },
    });
    expect(anonymous.statusCode).toBe(401);
  });

  it("registers the Curriculum Library routes behind authentication", async () => {
    expect(app.hasRoute({ method: "POST", url: "/api/v1/library" })).toBe(true);
    expect(app.hasRoute({ method: "PATCH", url: "/api/v1/library/:id" })).toBe(true);
    expect(
      app.hasRoute({ method: "POST", url: "/api/v1/lessons/:id/library-items" }),
    ).toBe(true);
    expect(
      app.hasRoute({
        method: "DELETE",
        url: "/api/v1/lessons/:id/library-items/:libraryItemId",
      }),
    ).toBe(true);

    const id = "00000000-0000-0000-0000-000000000003";
    const calls = [
      { method: "POST" as const, url: "/api/v1/library", payload: {} },
      { method: "PATCH" as const, url: `/api/v1/library/${id}`, payload: {} },
      {
        method: "POST" as const,
        url: `/api/v1/lessons/${id}/library-items`,
        payload: { libraryItemId: id },
      },
      {
        method: "DELETE" as const,
        url: `/api/v1/lessons/${id}/library-items/${id}`,
      },
    ];
    for (const call of calls) {
      const response = await app.inject(call);
      expect(response.statusCode).toBe(401);
    }
  });

  it("registers the invitation routes: set-password is public, the rest need a session", async () => {
    expect(app.hasRoute({ method: "POST", url: "/api/v1/users/:id/invite" })).toBe(true);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/set-password" })).toBe(true);

    // Public route: an empty body is a validation error, never a 401.
    const setPassword = await app.inject({
      method: "POST",
      url: "/api/v1/auth/set-password",
      payload: {},
    });
    expect(setPassword.statusCode).toBe(400);
    expect(setPassword.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    const resend = await app.inject({
      method: "POST",
      url: "/api/v1/users/00000000-0000-0000-0000-000000000004/invite",
    });
    expect(resend.statusCode).toBe(401);

    const create = await app.inject({
      method: "POST",
      url: "/api/v1/users",
      payload: { name: "Nobody", email: "nobody@example.com", role: "student" },
    });
    expect(create.statusCode).toBe(401);
    expect(BOOTSTRAP_COLLECTION_KEYS).toHaveLength(19);
  });

  it("keeps the public register URL but always refuses self-registration", async () => {
    // The URL stays stable by contract; the route refuses every caller.
    expect(app.hasRoute({ method: "POST", url: "/api/v1/auth/register" })).toBe(true);

    const first = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { name: "Nobody", email: "nobody@example.com", password: "Password123!" },
    });
    expect(first.statusCode).toBe(403);
    expect(first.json()).toMatchObject({
      error: {
        code: "FORBIDDEN",
        message: "Self-registration is disabled. Accounts are created by invitation only.",
      },
    });
    expect(first.headers["set-cookie"]).toBeUndefined();
    expect(first.json()).not.toHaveProperty("accessToken");
    expect(first.json()).not.toHaveProperty("user");

    // No payload at all (no JSON content-type): same refusal, not a parse error.
    const empty = await app.inject({ method: "POST", url: "/api/v1/auth/register" });
    expect(empty.statusCode).toBe(403);
    expect(empty.json()).toMatchObject({ error: { code: "FORBIDDEN" } });

    // No duplicate-email oracle: a different address is byte-identical.
    const second = await app.inject({
      method: "POST",
      url: "/api/v1/auth/register",
      payload: { name: "Nobody", email: "someone-else@example.com", password: "Password123!" },
    });
    expect(second.statusCode).toBe(403);
    expect(second.json()).toEqual(first.json());
  });
});
