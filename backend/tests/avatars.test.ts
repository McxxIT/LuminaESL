import { describe, expect, it } from "vitest";
import { envSchema } from "../src/config/env";
import { avatarUrl } from "../src/lib/avatars";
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

describe("avatarUrl", () => {
  it("returns null when the user has no stored picture", () => {
    expect(avatarUrl(storage(supabase), "user-1", null)).toBeNull();
    expect(avatarUrl(storage(supabase), "user-1", undefined)).toBeNull();
  });

  it("uses the public bucket URL when the avatars bucket is public", () => {
    expect(avatarUrl(storage(supabase), "user-1", "user-1/photo.png")).toBe(
      "https://project.supabase.co/storage/v1/object/public/avatars/user-1/photo.png",
    );
  });

  it("falls back to the authorized API route for a private bucket", () => {
    expect(
      avatarUrl(storage({ ...supabase, SUPABASE_AVATAR_PUBLIC: "false" }), "user-1", "user-1/photo.png"),
    ).toBe("/api/v1/users/user-1/avatar");
  });

  it("uses the API route for local disk", () => {
    expect(
      avatarUrl(storage({ STORAGE_DRIVER: "local", UPLOAD_DIR: "uploads" }), "user-1", "user-1/photo.png"),
    ).toBe("/api/v1/users/user-1/avatar");
  });
});
