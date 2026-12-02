import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { envSchema, type Env } from "../src/config/env";
import { AppError } from "../src/lib/errors";
import { createStorage, resolveStorageDriver } from "../src/lib/storage";

const base = {
  DATABASE_URL: "postgres://user:pass@localhost:5432/lumina_test",
  JWT_SECRET: "test-secret-that-is-long-enough-to-pass",
};

const supabase = {
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
};

function env(overrides: Record<string, string | undefined> = {}): Env {
  return envSchema.parse({ ...base, ...overrides });
}

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "lumina-storage-test-"));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("resolveStorageDriver", () => {
  it("defaults to local disk when nothing is configured", () => {
    expect(resolveStorageDriver(env())).toBe("local");
  });

  it("lets an explicit STORAGE_DRIVER win over detected credentials", () => {
    expect(resolveStorageDriver(env({ STORAGE_DRIVER: "local", ...supabase }))).toBe("local");
    expect(resolveStorageDriver(env({ STORAGE_DRIVER: "supabase", ...supabase }))).toBe("supabase");
  });

  it("detects Supabase from the project URL plus service-role key", () => {
    expect(resolveStorageDriver(env(supabase))).toBe("supabase");
  });

  it("rejects a half-configured Supabase pair instead of silently using local disk", () => {
    expect(envSchema.safeParse({ ...base, SUPABASE_URL: supabase.SUPABASE_URL }).success).toBe(false);
    expect(envSchema.safeParse({ ...base, SUPABASE_SERVICE_ROLE_KEY: "key" }).success).toBe(false);
    expect(
      envSchema.safeParse({ ...base, STORAGE_DRIVER: "supabase", SUPABASE_URL: supabase.SUPABASE_URL }).success,
    ).toBe(false);
  });
});

describe("createStorage on a serverless host without Supabase credentials", () => {
  it("fails with an actionable 503 instead of writing to the read-only filesystem", async () => {
    const storage = createStorage(env({ VERCEL: "1" }));
    expect(storage.driver).toBe("local");
    await expect(
      storage.put("uploads", "a.pdf", Buffer.from("x"), "application/pdf"),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "STORAGE_NOT_CONFIGURED",
    });
    await expect(storage.open("uploads", "a.pdf")).rejects.toBeInstanceOf(AppError);
  });

  it("honours an explicit local driver on Vercel (e.g. a mounted writable volume)", async () => {
    const dir = await tempDir();
    const storage = createStorage(env({ VERCEL: "1", STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));
    await storage.put("uploads", "a.pdf", Buffer.from("hello"), "application/pdf");
    const object = await storage.open("uploads", "a.pdf");
    expect(object).not.toBeNull();
  });
});

describe("Supabase driver (no network calls)", () => {
  it("reports its driver and keeps the uploads bucket private", () => {
    const storage = createStorage(env(supabase));
    expect(storage.driver).toBe("supabase");
    expect(storage.publicUrl("uploads", "lesson.pdf")).toBeNull();
  });

  it("exposes a public URL for avatars when the bucket is public", () => {
    const storage = createStorage(env(supabase));
    expect(storage.publicUrl("avatars", "user-1/photo.png")).toBe(
      "https://project.supabase.co/storage/v1/object/public/avatars/user-1/photo.png",
    );
  });

  it("falls back to the API route when the avatars bucket is private", () => {
    const storage = createStorage(env({ ...supabase, SUPABASE_AVATAR_PUBLIC: "false" }));
    expect(storage.publicUrl("avatars", "user-1/photo.png")).toBeNull();
  });

  it("uses the env bucket names", () => {
    const storage = createStorage(
      env({ ...supabase, SUPABASE_AVATAR_BUCKET: "pictures", SUPABASE_UPLOADS_BUCKET: "materials" }),
    );
    expect(storage.publicUrl("avatars", "photo.png")).toContain("/public/pictures/photo.png");
  });
});

describe("local storage driver", () => {
  it("round-trips bytes in the uploads and avatars buckets", async () => {
    const dir = await tempDir();
    const storage = createStorage(env({ STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));

    await storage.put("uploads", "3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf", Buffer.from("lesson"), "application/pdf");
    await storage.put("avatars", "user-1/photo.png", Buffer.from("avatar"), "image/png");

    const lesson = await storage.open("uploads", "3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf");
    if (!lesson) throw new Error("expected the upload to be stored");
    const avatar = await storage.open("avatars", "user-1/photo.png");
    if (!avatar) throw new Error("expected the avatar to be stored");

    const read = async (stream: AsyncIterable<unknown>) => {
      const chunks: Buffer[] = [];
      for await (const chunk of stream) chunks.push(Buffer.from(chunk as Buffer));
      return Buffer.concat(chunks).toString();
    };
    expect(await read(lesson.stream)).toBe("lesson");
    expect(await read(avatar.stream)).toBe("avatar");

    await storage.remove("uploads", "3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf");
    expect(await storage.open("uploads", "3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf")).toBeNull();
  });

  it("returns null for a missing file and refuses traversal keys", async () => {
    const dir = await tempDir();
    const storage = createStorage(env({ STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));

    expect(await storage.open("uploads", "missing.pdf")).toBeNull();
    await expect(
      storage.put("uploads", "../escape.pdf", Buffer.from("x"), "application/pdf"),
    ).rejects.toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
    await expect(storage.remove("uploads", "../escape.pdf")).resolves.toBeUndefined();
  });

  it("cannot produce public or signed URLs", async () => {
    const storage = createStorage(env({ STORAGE_DRIVER: "local", UPLOAD_DIR: await tempDir() }));
    expect(storage.publicUrl("avatars", "photo.png")).toBeNull();
    expect(await storage.signedUrl("uploads", "file.pdf", 3600)).toBeNull();
  });
});
