/**
 * Auth links carry the single-use token in the URL fragment, so it never
 * reaches a server, an access log, or a `Referer` header:
 *
 * - `<APP_URL>/#set-password=<token>` — accept an invitation
 * - `<APP_URL>/#reset-password=<token>` — choose a new password
 *
 * Only API mode reads them; demo mode ignores the hash entirely.
 */
const SET_PASSWORD_HASH = /^#set-password=([A-Za-z0-9_-]{20,128})$/;
const RESET_PASSWORD_HASH = /^#reset-password=([A-Za-z0-9_-]{20,128})$/;

/** The invite token from a `location.hash` value, or null when it is not a well-formed invite hash. */
export function readSetPasswordToken(hash: string): string | null {
  const match = SET_PASSWORD_HASH.exec(hash);
  return match?.[1] ?? null;
}

/** The reset token from a `location.hash` value, or null when it is not a well-formed reset hash. */
export function readPasswordResetToken(hash: string): string | null {
  const match = RESET_PASSWORD_HASH.exec(hash);
  return match?.[1] ?? null;
}

/** Remove the fragment from the address bar and history entry (keeps path and query). */
export function clearAuthHash(): void {
  if (typeof window === "undefined") return;
  const { pathname, search } = window.location;
  window.history.replaceState(null, "", `${pathname}${search}`);
}

/** Backwards-compatible name while the invite screen keeps its original import. */
export const clearInviteHash = clearAuthHash;
