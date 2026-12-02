import type { ObjectStorage } from "./storage.js";

/**
 * Resolve the URL a client should use for a user's profile picture.
 *
 * - A public avatars bucket yields a stable Supabase public URL.
 * - A private bucket (or local disk) yields the authenticated API route, which
 *   streams the object after the normal visibility check. The path is relative
 *   to the API origin.
 * - No stored key means no picture; the client keeps the initials/colour avatar.
 */
export function avatarUrl(
  storage: ObjectStorage,
  userId: string,
  avatarKey: string | null | undefined,
): string | null {
  if (!avatarKey) return null;
  return (
    storage.publicUrl("avatars", avatarKey) ??
    `/api/v1/users/${userId}/avatar`
  );
}
