import { API_BASE_URL, requestBlob } from "../api/client";

/**
 * Avatar URLs come in two flavours:
 * - an absolute public Supabase URL (or a `data:` URL in demo mode), which the
 *   browser can load directly;
 * - the relative authorized route `/api/v1/users/:id/avatar`, which needs the
 *   bearer token and therefore cannot be used as a plain `<img src>`.
 *
 * This module fetches the authorized route as a blob, keeps one object URL per
 * source, and notifies subscribers when an upload/removal invalidates it.
 */

type CacheEntry = {
  promise: Promise<string | null>;
  objectUrl?: string;
  invalidated?: boolean;
};

const cache = new Map<string, CacheEntry>();
const revokedObjectUrls = new Set<string>();
const listeners = new Set<() => void>();
let version = 0;

export function isDirectAvatarUrl(url: string): boolean {
  return /^(https?:|data:|blob:|\/\/)/i.test(url);
}

function apiPathFor(url: string): string {
  let basePath = API_BASE_URL;
  try {
    basePath = new URL(API_BASE_URL, "http://localhost").pathname;
  } catch {
    // Keep the raw value; the prefix check below still handles `/api/v1/...`.
  }
  basePath = basePath.replace(/\/+$/, "");
  if (basePath && url.startsWith(`${basePath}/`)) return url.slice(basePath.length);
  if (url.startsWith("/api/v1/")) return url.slice("/api/v1".length);
  return url;
}

/** Resolve a source URL into something an `<img>` can render. */
export function resolveAvatarSrc(url: string): Promise<string | null> {
  if (isDirectAvatarUrl(url)) return Promise.resolve(url);

  const existing = cache.get(url);
  if (existing) return existing.promise;

  const entry: CacheEntry = { promise: Promise.resolve(null) };
  entry.promise = requestBlob(apiPathFor(url))
    .then((blob) => {
      if (typeof URL.createObjectURL !== "function") return null;
      const objectUrl = URL.createObjectURL(blob);
      if (entry.invalidated) {
        URL.revokeObjectURL(objectUrl);
        return null;
      }
      entry.objectUrl = objectUrl;
      return objectUrl;
    })
    .catch(() => {
      // A missing/forbidden picture falls back to the initials avatar. Allow a retry later.
      cache.delete(url);
      return null;
    });

  cache.set(url, entry);
  return entry.promise;
}

/** Drop cached bytes after an upload or removal; optionally scoped to one user. */
export function invalidateAvatarCache(userId?: string): void {
  const suffix = userId ? `/users/${encodeURIComponent(userId)}/avatar` : null;
  for (const [key, entry] of cache) {
    if (suffix && !key.includes(suffix)) continue;
    entry.invalidated = true;
    if (entry.objectUrl) {
      revokedObjectUrls.add(entry.objectUrl);
      if (typeof URL.revokeObjectURL === "function") URL.revokeObjectURL(entry.objectUrl);
    }
    cache.delete(key);
  }
  version += 1;
  listeners.forEach((listener) => listener());
}

/** True once an object URL has been revoked by an upload/removal. */
export function isAvatarSrcRevoked(src: string): boolean {
  return revokedObjectUrls.has(src);
}

export function subscribeAvatarCache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAvatarCacheVersion(): number {
  return version;
}
