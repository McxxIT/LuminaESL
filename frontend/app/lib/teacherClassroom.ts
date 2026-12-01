/**
 * Classroom launch logic for the teacher schedule. The classroom value lives in `lessons.roomCode`
 * (max 40 chars): a parseable http(s) URL is opened in a new tab; anything else is a code that is
 * copied to the clipboard. Browser APIs are injectable so the logic stays unit-testable.
 */

export type ClassroomTarget =
  | { type: "link"; url: string }
  | { type: "code"; code: string }
  | { type: "none" };

export type LaunchOutcome = "opened" | "copied" | "failed" | "none";

type OpenedWindow = { opener: unknown };

export type LaunchDeps = {
  open: (url: string) => OpenedWindow | null;
  writeText: (text: string) => Promise<void>;
};

export function classifyRoom(roomCode?: string): ClassroomTarget {
  const value = roomCode?.trim();
  if (!value) return { type: "none" };
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return { type: "link", url: url.href };
  } catch {
    // Not a URL: treat it as a classroom code.
  }
  return { type: "code", code: value };
}

// `noopener` is never passed as a window feature: it makes window.open return null even on success,
// which would hide a blocked popup. The opener is nulled on the returned window instead.
const browserDeps: LaunchDeps = {
  open: (url) => window.open(url, "_blank"),
  writeText: (text) => navigator.clipboard.writeText(text),
};

export async function launchClassroom(room: ClassroomTarget, deps: LaunchDeps = browserDeps): Promise<LaunchOutcome> {
  if (room.type === "none") return "none";
  if (room.type === "link") {
    const opened = deps.open(room.url);
    if (opened) {
      try {
        opened.opener = null;
      } catch {
        // The window did open; opener isolation is best effort.
      }
      return "opened";
    }
  }
  try {
    await deps.writeText(room.type === "link" ? room.url : room.code);
    return "copied";
  } catch {
    return "failed";
  }
}

/** User-facing notice for a launch outcome; the copy path keeps the existing "Classroom X is open" text. */
export function classroomNotice(outcome: LaunchOutcome, lesson: { roomCode?: string; studentName: string }) {
  if (outcome === "opened") return `Classroom opened in a new tab for ${lesson.studentName}'s lesson.`;
  if (outcome === "copied") return `Classroom ${lesson.roomCode} is open. You can join ${lesson.studentName}'s lesson in advance.`;
  if (outcome === "failed") return `Could not copy the classroom code. Copy it manually: ${lesson.roomCode}`;
  return "No classroom is assigned to this lesson yet.";
}
