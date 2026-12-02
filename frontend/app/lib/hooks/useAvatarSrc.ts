"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  getAvatarCacheVersion,
  isAvatarSrcRevoked,
  isDirectAvatarUrl,
  resolveAvatarSrc,
  subscribeAvatarCache,
} from "../school/avatar-cache";

type ResolvedAvatar = { url: string; src: string | null };

/**
 * Turn a `SchoolUser.avatarUrl` into a value an `<img>` can render. Public and
 * data URLs pass through; the authorized API route is fetched with the bearer
 * token. Re-resolves after an upload/removal invalidates the cache.
 */
export function useAvatarSrc(avatarUrl?: string | null): string | null {
  const version = useSyncExternalStore(subscribeAvatarCache, getAvatarCacheVersion, () => 0);
  const [resolved, setResolved] = useState<ResolvedAvatar | null>(null);

  useEffect(() => {
    if (!avatarUrl || isDirectAvatarUrl(avatarUrl)) return;

    let cancelled = false;
    void resolveAvatarSrc(avatarUrl).then((src) => {
      if (!cancelled) setResolved({ url: avatarUrl, src });
    });

    return () => {
      cancelled = true;
    };
  }, [avatarUrl, version]);

  if (!avatarUrl) return null;
  if (isDirectAvatarUrl(avatarUrl)) return avatarUrl;
  // Keep showing the previous bytes for other users; only the invalidated URL is revoked.
  if (!resolved || resolved.url !== avatarUrl || !resolved.src) return null;
  return isAvatarSrcRevoked(resolved.src) ? null : resolved.src;
}
