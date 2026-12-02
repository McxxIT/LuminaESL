import { createReadStream } from "node:fs";
import { access, mkdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable } from "node:stream";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Env } from "../config/env.js";
import { AppError } from "./errors.js";
import { resolveUploadPath } from "./upload-path.js";

/**
 * Attachment byte storage.
 *
 * Supabase Storage is the primary backend (production, Vercel, and the future
 * dedicated host). Local disk is strictly opt-in (`STORAGE_DRIVER=local`) for
 * development, tests, and Docker Compose. Serverless filesystems are read-only
 * and ephemeral, so a deployment without Supabase credentials answers 503
 * instead of failing with `ENOENT`.
 */

export type StorageDriver = "supabase" | "local";

/** Logical buckets. The concrete Supabase bucket names come from env. */
export type StorageBucket = "uploads" | "avatars";

export type StoredObject = {
  stream: Readable;
  contentType?: string;
  size?: number;
};

export type ObjectStorage = {
  driver: StorageDriver;
  /** Stores `data` under `bucket`/`key`. Throws when storage is unavailable. */
  put(
    bucket: StorageBucket,
    key: string,
    data: Buffer,
    contentType: string,
  ): Promise<void>;
  /** Opens a stored object, or returns null when it does not exist. */
  open(bucket: StorageBucket, key: string): Promise<StoredObject | null>;
  /** Best-effort removal (used to replace or clean up an object). */
  remove(bucket: StorageBucket, key: string): Promise<void>;
  /** Stable public URL, or null when the bucket is not public. */
  publicUrl(bucket: StorageBucket, key: string): string | null;
  /**
   * Short-lived signed URL, or null when the driver cannot sign. Omit
   * `expiresInSeconds` to use `SUPABASE_SIGNED_URL_EXPIRES_SECONDS`.
   */
  signedUrl(
    bucket: StorageBucket,
    key: string,
    expiresInSeconds?: number,
  ): Promise<string | null>;
};

const STORAGE_NOT_CONFIGURED =
  "File storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or STORAGE_DRIVER=local with a writable UPLOAD_DIR).";

/**
 * `STORAGE_DRIVER` wins. Otherwise Supabase Storage is used when its credentials
 * are present, and local disk everywhere else (dev, tests, Docker Compose).
 */
export function resolveStorageDriver(env: Env): StorageDriver {
  if (env.STORAGE_DRIVER) return env.STORAGE_DRIVER;
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) return "supabase";
  return "local";
}

export function createStorage(env: Env): ObjectStorage {
  const driver = resolveStorageDriver(env);
  if (driver === "supabase") {
    return createSupabaseStorage(env);
  }
  // A serverless deployment without Supabase credentials would fail on the
  // read-only filesystem with ENOENT/EROFS. Fail with an actionable message.
  if (env.VERCEL && !env.STORAGE_DRIVER) {
    return createUnavailableStorage();
  }
  return createLocalStorage(env.UPLOAD_DIR);
}

function createUnavailableStorage(): ObjectStorage {
  const unavailable = () =>
    new AppError(503, "STORAGE_NOT_CONFIGURED", STORAGE_NOT_CONFIGURED);
  return {
    driver: "local",
    put: async () => {
      throw unavailable();
    },
    open: async () => {
      throw unavailable();
    },
    remove: async () => undefined,
    publicUrl: () => null,
    signedUrl: async () => null,
  };
}

function createLocalStorage(uploadDir: string): ObjectStorage {
  // Uploads keep the legacy layout (`UPLOAD_DIR/<key>`) so existing local files
  // keep resolving; avatars live in a subdirectory to avoid key collisions.
  const rootFor = (bucket: StorageBucket) =>
    bucket === "avatars" ? join(uploadDir, "avatars") : uploadDir;

  const pathFor = (bucket: StorageBucket, storageKey: string) => {
    const path = resolveUploadPath(rootFor(bucket), storageKey);
    if (!path) {
      throw new AppError(404, "NOT_FOUND", "Attachment file is missing from storage");
    }
    return path;
  };

  return {
    driver: "local",
    async put(bucket, storageKey, data) {
      const path = pathFor(bucket, storageKey);
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, data);
    },
    async open(bucket, storageKey) {
      const path = resolveUploadPath(rootFor(bucket), storageKey);
      if (!path) return null;
      try {
        await access(path);
      } catch {
        return null;
      }
      return { stream: createReadStream(path) };
    },
    async remove(bucket, storageKey) {
      const path = resolveUploadPath(rootFor(bucket), storageKey);
      if (!path) return;
      try {
        await unlink(path);
      } catch {
        // Already gone (or never written): cleanup is best-effort.
      }
    },
    publicUrl: () => null,
    signedUrl: async () => null,
  };
}

function storageError(): AppError {
  return new AppError(
    502,
    "STORAGE_UNAVAILABLE",
    "File storage is temporarily unavailable. Try again.",
  );
}

/** True for a Supabase Storage "object not found" error. */
function isMissingObject(
  error: { statusCode?: number | string; message?: string } | null,
) {
  if (!error) return false;
  return (
    error.statusCode === 404 ||
    error.statusCode === "404" ||
    /not\s*found/i.test(error.message ?? "")
  );
}

function createSupabaseStorage(env: Env): ObjectStorage {
  const client: SupabaseClient = createClient(
    env.SUPABASE_URL as string,
    env.SUPABASE_SERVICE_ROLE_KEY as string,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );

  const bucketName = (bucket: StorageBucket) =>
    bucket === "avatars" ? env.SUPABASE_AVATAR_BUCKET : env.SUPABASE_UPLOADS_BUCKET;

  return {
    driver: "supabase",
    async put(bucket, storageKey, data, contentType) {
      const { error } = await client.storage
        .from(bucketName(bucket))
        .upload(storageKey, data, { contentType, upsert: true });
      if (error) throw storageError();
    },
    async open(bucket, storageKey) {
      const { data, error } = await client.storage
        .from(bucketName(bucket))
        .download(storageKey);
      if (error) {
        if (isMissingObject(error)) return null;
        throw storageError();
      }
      if (!data) return null;
      const bytes = Buffer.from(await data.arrayBuffer());
      return {
        stream: Readable.from(bytes),
        contentType: data.type || undefined,
        size: data.size || bytes.length,
      };
    },
    async remove(bucket, storageKey) {
      try {
        await client.storage.from(bucketName(bucket)).remove([storageKey]);
      } catch {
        // Cleanup is best-effort.
      }
    },
    publicUrl(bucket, storageKey) {
      if (bucket !== "avatars" || !env.SUPABASE_AVATAR_PUBLIC) return null;
      return client.storage.from(bucketName(bucket)).getPublicUrl(storageKey).data
        .publicUrl;
    },
    async signedUrl(bucket, storageKey, expiresInSeconds) {
      const { data, error } = await client.storage
        .from(bucketName(bucket))
        .createSignedUrl(
          storageKey,
          expiresInSeconds ?? env.SUPABASE_SIGNED_URL_EXPIRES_SECONDS,
        );
      if (error || !data) return null;
      return data.signedUrl;
    },
  };
}
