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
    expect(resolveStorageDriver(env({ STORAGE_DRIVER: "local", BLOB_READ_WRITE_TOKEN: "token" }))).toBe("local");
    expect(resolveStorageDriver(env({ STORAGE_DRIVER: "vercel-blob" }))).toBe("vercel-blob");
  });

  it("detects Vercel Blob from a static token or store id plus OIDC token", () => {
    expect(resolveStorageDriver(env({ BLOB_READ_WRITE_TOKEN: "token" }))).toBe("vercel-blob");
    expect(resolveStorageDriver(env({ BLOB_STORE_ID: "store", VERCEL_OIDC_TOKEN: "oidc" }))).toBe("vercel-blob");
  });

  it("stays local when only one half of the store-id pair is present", () => {
    expect(resolveStorageDriver(env({ BLOB_STORE_ID: "store" }))).toBe("local");
    expect(resolveStorageDriver(env({ VERCEL_OIDC_TOKEN: "oidc" }))).toBe("local");
  });
});

describe("createStorage on Vercel without Blob credentials", () => {
  it("fails with an actionable 503 instead of writing to the read-only filesystem", async () => {
    const storage = createStorage(env({ VERCEL: "1" }));
    expect(storage.driver).toBe("local");
    await expect(storage.put("a.pdf", Buffer.from("x"), "application/pdf")).rejects.toMatchObject({
      statusCode: 503,
      code: "STORAGE_NOT_CONFIGURED",
    });
    await expect(storage.open("a.pdf")).rejects.toBeInstanceOf(AppError);
  });

  it("honours an explicit local driver on Vercel (e.g. a mounted writable volume)", async () => {
    const dir = await tempDir();
    const storage = createStorage(env({ VERCEL: "1", STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));
    await storage.put("a.pdf", Buffer.from("hello"), "application/pdf");
    const object = await storage.open("a.pdf");
    expect(object).not.toBeNull();
  });
});

describe("local storage driver", () => {
  it("round-trips bytes and removes them", async () => {
    const dir = join(await tempDir(), "nested", "uploads");
    const storage = createStorage(env({ STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));

    await storage.put("3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf", Buffer.from("hello world"), "application/pdf");

    const object = await storage.open("3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf");
    if (!object) throw new Error("expected a stored object");
    const chunks: Buffer[] = [];
    for await (const chunk of object.stream) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks).toString()).toBe("hello world");

    await storage.remove("3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf");
    expect(await storage.open("3f1c2a9e-1b2c-4d5e-8f90-123456789abc.pdf")).toBeNull();
  });

  it("returns null for a missing file and refuses traversal keys", async () => {
    const dir = await tempDir();
    const storage = createStorage(env({ STORAGE_DRIVER: "local", UPLOAD_DIR: dir }));

    expect(await storage.open("missing.pdf")).toBeNull();
    await expect(storage.put("../escape.pdf", Buffer.from("x"), "application/pdf")).rejects.toMatchObject({
      statusCode: 404,
      code: "NOT_FOUND",
    });
    await expect(storage.remove("../escape.pdf")).resolves.toBeUndefined();
  });
});
