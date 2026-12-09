/**
 * One-time "connect Google Calendar" nudge shown after a teacher's first
 * sign-in. The marker lives in this browser only: clearing storage can show the
 * prompt once more, which is harmless. Settings always keeps a manual connect
 * and disconnect path, so a skipped prompt is not a dead end.
 */
const KEY_PREFIX = "lumina-google-prompt:";

function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

/** True until this browser has shown (and the teacher acted on) the prompt. */
export function shouldPromptForGoogle(userId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(storageKey(userId)) === null;
  } catch {
    return false;
  }
}

/** Record that the prompt was handled so it never interrupts a later login. */
export function markGooglePromptSeen(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), "1");
  } catch {
    // Storage can be full or blocked; the prompt may reappear once.
  }
}
