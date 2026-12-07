"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { slotStartDate } from "../scheduling";
import type { TeacherLesson } from "../types";

/**
 * Teacher lesson reminders: a chime plus a browser notification shortly before a class starts.
 * Browsers gate both behind a user gesture, so the countdown card exposes an "Enable alerts"
 * button; the hook keeps working silently (and persists what has already rung) when blocked.
 */

export type LessonAlarmStatus = "checking" | "unsupported" | "off" | "needs-permission" | "denied" | "on";

export type LessonAlarm = {
  status: LessonAlarmStatus;
  /** Ask for notification permission and unlock audio. Call from a click. */
  enable: () => void;
  /** Play the chime and a sample notification. Call from a click. */
  test: () => void;
};

/** Minutes before the start time that trigger a reminder. Keep in sync with the settings copy. */
export const LESSON_ALARM_MINUTES = [10, 1] as const;

const STORAGE_PREFIX = "lumina-lesson-alerts:";
const MAX_FIRED_KEYS = 200;

type PermissionState = "checking" | "unsupported" | "default" | "denied" | "granted";

type AudioWindow = Window & typeof globalThis & { webkitAudioContext?: typeof AudioContext };

type Options = {
  lessons: TeacherLesson[];
  now: Date;
  enabled: boolean;
  accountEmail: string;
  onNotice: (message: string) => void;
};

function readPermission(): PermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  const permission = window.Notification.permission;
  return permission === "granted" || permission === "denied" ? permission : "default";
}

function alertKey(lesson: TeacherLesson, minutes: number) {
  return `${lesson.id}:${lesson.date}:${lesson.time}:${minutes}`;
}

function loadFired(storageKey: string) {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return new Set<string>();
    const parsed: unknown = JSON.parse(raw);
    return new Set(Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set<string>();
  }
}

export function useLessonAlarm({ lessons, now, enabled, accountEmail, onNotice }: Options): LessonAlarm {
  const [permission, setPermission] = useState<PermissionState>("checking");
  const audioRef = useRef<AudioContext | null>(null);
  const firedRef = useRef<Set<string>>(new Set());
  const noticeRef = useRef(onNotice);
  const storageKey = `${STORAGE_PREFIX}${accountEmail.toLowerCase()}`;

  useEffect(() => {
    noticeRef.current = onNotice;
  }, [onNotice]);

  useEffect(() => {
    firedRef.current = loadFired(storageKey);
    const update = window.setTimeout(() => setPermission(readPermission()), 0);
    return () => window.clearTimeout(update);
  }, [storageKey]);

  const ensureAudio = useCallback(async () => {
    if (typeof window === "undefined") return null;
    const AudioCtor = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
    if (!AudioCtor) return null;
    const context = audioRef.current ?? new AudioCtor();
    audioRef.current = context;
    if (context.state === "suspended") await context.resume().catch(() => undefined);
    return context;
  }, []);

  const chime = useCallback(async () => {
    const context = await ensureAudio();
    if (!context) return;
    const start = context.currentTime;
    [880, 660, 880].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * 0.22;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(at);
      oscillator.stop(at + 0.22);
    });
  }, [ensureAudio]);

  // Audio only starts after a gesture. Resume on the first interaction after permission is
  // granted, so a reminder that fires later in the tab can still ring.
  useEffect(() => {
    if (permission !== "granted") return;
    const unlock = () => { void ensureAudio(); };
    window.addEventListener("pointerdown", unlock, { once: true });
    window.addEventListener("keydown", unlock, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [permission, ensureAudio]);

  const enable = useCallback(() => {
    void (async () => {
      if (typeof window === "undefined" || !("Notification" in window)) {
        void chime();
        setPermission("unsupported");
        noticeRef.current("This browser does not support notifications. The on-screen countdown still works.");
        return;
      }
      // Start the permission prompt inside the click before awaiting anything else.
      let result = window.Notification.permission;
      try {
        result = await window.Notification.requestPermission();
      } catch {
        result = window.Notification.permission;
      }
      void chime();
      setPermission(result === "granted" ? "granted" : result === "denied" ? "denied" : "default");
      if (result === "granted") noticeRef.current("Lesson reminders on — a chime plays 10 minutes and 1 minute before class.");
      else if (result === "denied") noticeRef.current("Browser notifications are blocked. Enable them in your browser settings to get pop-ups.");
      else noticeRef.current("Notifications were not allowed. The countdown still updates on screen.");
    })();
  }, [chime]);

  const test = useCallback(() => {
    void (async () => {
      await chime();
      if (typeof window !== "undefined" && "Notification" in window && window.Notification.permission === "granted") {
        try {
          const notification = new window.Notification("Lumina reminder test", {
            body: "This is how a class reminder will look.",
            tag: "lumina-alarm-test",
            icon: "/favicon.ico",
          });
          notification.onclick = () => { window.focus(); notification.close(); };
        } catch {
          // Some browsers allow the permission but block the constructor; the chime still played.
        }
      }
      noticeRef.current("Alarm test — you should hear three chimes.");
    })();
  }, [chime]);

  useEffect(() => {
    if (!enabled || permission !== "granted") return;
    const nowTime = now.getTime();
    for (const lesson of lessons) {
      if (lesson.status !== "scheduled" && lesson.status !== "live") continue;
      const start = slotStartDate(lesson.date, lesson.time).getTime();
      if (Number.isNaN(start) || start <= nowTime) continue;
      const untilStart = start - nowTime;
      const due = LESSON_ALARM_MINUTES.filter(
        (minutes) => untilStart <= minutes * 60_000 && !firedRef.current.has(alertKey(lesson, minutes)),
      );
      if (due.length === 0) continue;
      for (const minutes of due) firedRef.current.add(alertKey(lesson, minutes));
      try {
        window.localStorage.setItem(storageKey, JSON.stringify([...firedRef.current].slice(-MAX_FIRED_KEYS)));
      } catch {
        // Storage can be full or blocked; reminders still fire for this session.
      }

      const minutesLeft = Math.max(1, Math.ceil(untilStart / 60_000));
      void chime();
      if ("Notification" in window && window.Notification.permission === "granted") {
        try {
          const notification = new window.Notification(minutesLeft <= 1 ? "Class starting now" : "Class starting soon", {
            body: `${lesson.title} with ${lesson.studentName} · ${lesson.time}`,
            tag: alertKey(lesson, Math.min(...due)),
            icon: "/favicon.ico",
          });
          notification.onclick = () => { window.focus(); notification.close(); };
        } catch {
          // The in-app toast and chime still announced the class.
        }
      }
      noticeRef.current(`${lesson.studentName}'s class starts in ${minutesLeft} min (${lesson.time}).`);
    }
  }, [now, lessons, enabled, permission, chime, storageKey]);

  const status: LessonAlarmStatus = permission === "checking" ? "checking"
    : permission === "unsupported" ? "unsupported"
      : permission === "denied" ? "denied"
        : !enabled ? "off"
          : permission === "granted" ? "on"
            : "needs-permission";

  return { status, enable, test };
}
