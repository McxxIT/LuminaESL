import { Blob } from "node:buffer";
import { createReadStream } from "node:fs";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { del as blobDel, get as blobGet, put as blobPut } from "@vercel/blob";
import type { Env } from "../config/env.js";
import { AppError } from "./errors.js";
import { resolveUploadPath } from "./upload-path.js";

/**
 * Attachment byte storage.
 *
 * Local disk works for development, tests, smoke, and the Docker Compose stack (a
 * named volume). Vercel functions have a read-only working directory and a wiped
 * `/tmp`, so production needs object storage: set `STORAGE_DRIVER=vercel-blob`
 * (or connect a Vercel Blob store, which injects its credentials).
 */

export type StorageDriver = "local" | "vercel-blob";

export type StoredObject = {
  stream: Readable;
  contentType?: string;
  size?: number;
};

export type ObjectStorage = {
  driver: StorageDriver;
  /** Stores `data` under `storageKey`. Throws when storage is unavailable. */
  put(storageKey: string, data: Buffer, contentType: string): Promise<void>;
  /** Opens a stored object, or returns null when it does not exist. */
  open(storageKey: string): Promise<StoredObject | null>;
  /** Best-effort removal (used to clean up a failed upload). */
  remove(storageKey: string): Promise<void>;
};

const STORAGE_NOT_CONFIGURED =
  "File storage is not configured. Connect a Vercel Blob store to this project (BLOB_READ_WRITE_TOKEN or BLOB_STORE_ID + VERCEL_OIDC_TOKEN), or set STORAGE_DRIVER=local with a writable UPLOAD_DIR.";

/**
 * `STORAGE_DRIVER` wins. Otherwise a Vercel Blob store is used when its credentials
 * are present, and local disk everywhere else (dev, tests, Docker Compose).
 */
export function resolveStorageDriver(env: Env): StorageDriver {
  if (env.STORAGE_DRIVER) return env.STORAGE_DRIVER;
  if (env.BLOB_READ_WRITE_TOKEN) return "vercel-blob";
  if (env.BLOB_STORE_ID && env.VERCEL_OIDC_TOKEN) return "vercel-blob";
  return "local";
}

export function createStorage(env: Env): ObjectStorage {
  const driver = resolveStorageDriver(env);
  if (driver === "vercel-blob") {
    return createVercelBlobStorage(env.BLOB_ACCESS ?? "private");
  }
  // A Vercel deployment without Blob credentials would fail on the read-only
  // filesystem with ENOENT/EROFS. Fail with an actionable message instead.
  if (env.VERCEL && !env.STORAGE_DRIVER) {
    return createUnavailableStorage();
  }
  return createLocalStorage(env.UPLOAD_DIR);
}

function createUnavailableStorage(): ObjectStorage {
  const unavailable = () => new AppError(503, "STORAGE_NOT_CONFIGURED", STORAGE_NOT_CONFIGURED);
  return {
    driver: "local",
    put: async () => {
      throw unavailable();
    },
    open: async () => {
      throw unavailable();
    },
    remove: async () => undefined,
  };
}

function createLocalStorage(uploadDir: string): ObjectStorage {
  const root = uploadDir;
  const pathFor = (storageKey: string) => {
    const path = resolveUploadPath(root, storageKey);
    if (!path) throw new AppError(404, "NOT_FOUND", "Attachment file is missing from storage");
    return path;
  };

  return {
    driver: "local",
    async put(storageKey, data) {
      await mkdir(root, { recursive: true });
      await writeFile(pathFor(storageKey), data);
    },
    async open(storageKey) {
      const path = resolveUploadPath(root, storageKey);
      if (!path) return null;
      try {
        await access(path);
      } catch {
        return null;
      }
      return { stream: createReadStream(path) };
    },
    async remove(storageKey) {
      const path = resolveUploadPath(root, storageKey);
      if (!path) return;
      try {
        await unlink(path);
      } catch {
        // Already gone (or never written): cleanup is best-effort.
      }
    },
  };
}

function createVercelBlobStorage(access: "private" | "public"): ObjectStorage {
  return {
    driver: "vercel-blob",
    async put(storageKey, data, contentType) {
      await blobPut(storageKey, new Blob([data], { type: contentType }), {
        access,
        contentType,
        addRandomSuffix: false,
      });
    },
    async open(storageKey) {
      const result = await blobGet(storageKey, { access });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      return {
        stream: Readable.fromWeb(
          result.stream as Parameters<typeof Readable.fromWeb>[0],
        ),
        contentType: result.blob.contentType ?? undefined,
        size: result.blob.size ?? undefined,
      };
    },
    async remove(storageKey) {
      try {
        await blobDel(storageKey);
      } catch {
        // Cleanup is best-effort.
      }
    },
  };
}
