import type { ObjectStorage } from "./storage.js";

/** Brand fallback shared by the API, emails, and the frontend. */
export const DEFAULT_SCHOOL_NAME = "Lumina ESL";

/**
 * Resolve the URL a client should use for the school logo.
 *
 * - A public avatars bucket yields a stable Supabase public URL.
 * - A private bucket (or local disk) yields the public API route, which streams
 *   the bytes unauthenticated (sign-in needs it before a session exists).
 * - The `v` query carries `logoUpdatedAt`, so replacing the logo busts the
 *   300-second browser cache without renaming the route.
 * - No stored key means the letter mark.
 */
export function brandingLogoUrl(
  storage: ObjectStorage,
  logoKey: string | null | undefined,
  updatedAt: Date | null | undefined,
): string | null {
  if (!logoKey) return null;
  const direct = storage.publicUrl("avatars", logoKey);
  if (direct) return direct;
  const version = updatedAt ? updatedAt.toISOString() : "";
  return version
    ? `/api/v1/branding/logo?v=${encodeURIComponent(version)}`
    : "/api/v1/branding/logo";
}
