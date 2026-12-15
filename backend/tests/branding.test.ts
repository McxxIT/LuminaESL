import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/build-app";
import { envSchema } from "../src/config/env";
import type { Env } from "../src/config/env";
import { brandingLogoUrl, DEFAULT_SCHOOL_NAME } from "../src/lib/branding";
import { renderInviteEmail } from "../src/lib/invite-email";
import { renderPasswordResetEmail } from "../src/lib/password-reset-email";
import { createStorage } from "../src/lib/storage";

const base = {
  DATABASE_URL: "postgres://user:pass@localhost:5432/lumina_test",
  JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
};

const supabase = {
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
};

function storage(overrides: Record<string, string | undefined> = {}) {
  return createStorage(envSchema.parse({ ...base, ...overrides }));
}

const updatedAt = new Date("2026-12-11T10:00:00.000Z");

describe("brandingLogoUrl", () => {
  it("returns null when the school has no logo", () => {
    expect(brandingLogoUrl(storage(supabase), null, null)).toBeNull();
    expect(brandingLogoUrl(storage(supabase), undefined, undefined)).toBeNull();
  });

  it("uses the public bucket URL when the avatars bucket is public", () => {
    const url = brandingLogoUrl(storage(supabase), "branding/logo-abc.png", updatedAt);
    expect(url).toBe(
      "https://project.supabase.co/storage/v1/object/public/avatars/branding/logo-abc.png",
    );
  });

  it("falls back to the public API route and versions it by update time", () => {
    const local = storage({ STORAGE_DRIVER: "local", UPLOAD_DIR: "uploads" });
    expect(brandingLogoUrl(local, "branding/logo-abc.png", updatedAt)).toBe(
      `/api/v1/branding/logo?v=${encodeURIComponent(updatedAt.toISOString())}`,
    );
    expect(brandingLogoUrl(local, "branding/logo-abc.png", null)).toBe(
      "/api/v1/branding/logo",
    );
  });
});

describe("school name in email", () => {
  const link = "https://school.example/#set-password=abcDEF123_-";

  it("uses the default name in both email subjects", () => {
    const invite = renderInviteEmail({
      name: "Ada",
      link,
      hours: 72,
      schoolName: DEFAULT_SCHOOL_NAME,
    });
    const reset = renderPasswordResetEmail({
      name: "Ada",
      link,
      minutes: 60,
      schoolName: DEFAULT_SCHOOL_NAME,
    });
    expect(invite.subject).toBe("Set your Lumina ESL password");
    expect(reset.subject).toBe("Reset your Lumina ESL password");
  });

  it("uses the admin-saved name in the subject and both parts", () => {
    const invite = renderInviteEmail({
      name: "Ada",
      link,
      hours: 72,
      schoolName: "Bright Path English",
    });
    expect(invite.subject).toBe("Set your Bright Path English password");
    expect(invite.text).toContain("Bright Path English");
    expect(invite.html).toContain("Bright Path English");

    const reset = renderPasswordResetEmail({
      name: "Ada",
      link,
      minutes: 60,
      schoolName: "Bright Path English",
    });
    expect(reset.subject).toBe("Reset your Bright Path English password");
    expect(reset.text).toContain("Bright Path English");
    expect(reset.html).toContain("Bright Path English");
  });

  it("cleans control characters and escapes a hostile school name", () => {
    const email = renderInviteEmail({
      name: "Ada",
      link,
      hours: 72,
      schoolName: "<script>alert(1)</script>\u0000 English",
    });
    // The subject is a plain-text header: control characters are stripped so it
    // cannot inject headers, while the HTML body escapes the angle brackets.
    expect(email.subject).not.toContain("\u0000");
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
  });
});

const routeEnv: Env = {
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

/** A minimal multipart body; the route reads the first file part. */
function multipart(filename: string, contentType: string, body: Buffer | string) {
  const boundary = "----lumina-branding-test";
  return {
    boundary,
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`,
      ),
      Buffer.from(body),
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  };
}

describe("branding routes", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp({ env: routeEnv });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  function token(role: "admin" | "teacher" | "student") {
    return app.jwt.sign({
      sub: "00000000-0000-4000-8000-000000000001",
      role,
      email: `${role}@example.test`,
    });
  }

  function upload(authorization: string, filename: string, contentType: string, body: Buffer | string) {
    const form = multipart(filename, contentType, body);
    return app.inject({
      method: "POST",
      url: "/api/v1/settings/logo",
      headers: {
        authorization: `Bearer ${authorization}`,
        "content-type": `multipart/form-data; boundary=${form.boundary}`,
      },
      payload: form.payload,
    });
  }

  it("keeps branding reads public and logo writes admin-only", () => {
    expect(app.hasRoute({ method: "GET", url: "/api/v1/branding" })).toBe(true);
    expect(app.hasRoute({ method: "GET", url: "/api/v1/branding/logo" })).toBe(true);
    // Compatibility alias for cached logo URLs from older clients.
    expect(app.hasRoute({ method: "GET", url: "/api/v1/settings/logo" })).toBe(true);
    expect(app.hasRoute({ method: "POST", url: "/api/v1/settings/logo" })).toBe(true);
    expect(app.hasRoute({ method: "DELETE", url: "/api/v1/settings/logo" })).toBe(true);
  });

  it("rejects anonymous and non-admin logo writes before any storage work", async () => {
    const anonymous = await app.inject({ method: "POST", url: "/api/v1/settings/logo" });
    expect(anonymous.statusCode).toBe(401);

    const teacher = await upload(token("teacher"), "logo.png", "image/png", "png");
    expect(teacher.statusCode).toBe(403);

    const studentDelete = await app.inject({
      method: "DELETE",
      url: "/api/v1/settings/logo",
      headers: { authorization: `Bearer ${token("student")}` },
    });
    expect(studentDelete.statusCode).toBe(403);
  });

  it("rejects SVG, empty, and oversized images before touching the database", async () => {
    const authorization = token("admin");

    const svg = await upload(authorization, "logo.svg", "image/svg+xml", "<svg/>");
    expect(svg.statusCode).toBe(400);
    expect(svg.json()).toMatchObject({
      error: { message: "Upload a PNG, JPEG, or WebP image." },
    });

    const empty = await upload(authorization, "logo.png", "image/png", Buffer.alloc(0));
    expect(empty.statusCode).toBe(400);
    expect(empty.json()).toMatchObject({ error: { message: "The image is empty" } });

    const oversized = await upload(
      authorization,
      "logo.png",
      "image/png",
      Buffer.alloc(1024 * 1024 + 1),
    );
    expect(oversized.statusCode).toBe(400);
    expect(oversized.json()).toMatchObject({
      error: { message: "School logos must be 1 MB or smaller." },
    });
  });
});
