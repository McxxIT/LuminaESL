"use client";

import Icon from "../Icon";
import { formatLessonTime } from "../../lib/lesson-time";
import { countdownParts, formatStartRelative, nextUpcomingLesson, slotStartDate } from "../../lib/scheduling";
import type { LessonAlarm } from "../../lib/hooks/useLessonAlarm";
import { formatLessonDate } from "../../lib/student";
import type { TeacherLesson } from "../../lib/types";

type NextClassProps = {
  lessons: TeacherLesson[];
  now: Date;
  /** False during the first render, when the countdown shows placeholders instead of numbers. */
  ready: boolean;
  alarm: LessonAlarm;
  remindersEnabled: boolean;
  onEnableReminders: () => void;
  onNavigate: (page: string) => void;
  variant?: "panel" | "banner";
  showEmpty?: boolean;
  /** Viewer profile timezone used by the `showLocalTimezone` preference. */
  timezone?: string;
  /** Append the timezone label to the lesson time, from `showLocalTimezone`. */
  showTimezone?: boolean;
};

const pad = (value: number) => String(value).padStart(2, "0");
const HOUR_MS = 60 * 60_000;
/** Inside this window the card switches to its amber "starting soon" accent. */
const SOON_MS = 10 * 60_000;

/** Live "next class" spotlight: a dark countdown card with an opt-in chime + browser reminder. */
export default function TeacherNextClass({
  lessons,
  now,
  ready,
  alarm,
  remindersEnabled,
  onEnableReminders,
  onNavigate,
  variant = "panel",
  showEmpty = true,
  timezone = "",
  showTimezone = false,
}: NextClassProps) {
  const lesson = nextUpcomingLesson(lessons, now);
  const timeOptions = { timezone, showTimezone };

  if (!lesson) {
    if (!showEmpty) return null;
    return <section className={`teacher-next-class is-empty ${variant}`} data-testid="teacher-next-class">
      <div className="teacher-next-class-empty">
        <span className="teacher-next-class-empty-icon" aria-hidden="true"><Icon name="calendar" size={17} /></span>
        <div className="teacher-next-class-empty-copy">
          <strong>No class scheduled</strong>
          <p>Open a booking slot and it will show up here.</p>
        </div>
        <button type="button" className="text-button" onClick={() => onNavigate("Booking slots")}>Open slots <Icon name="arrow" size={14} /></button>
      </div>
    </section>;
  }

  const start = slotStartDate(lesson.date, lesson.time).getTime();
  const end = slotStartDate(lesson.date, lesson.endTime).getTime();
  const isLive = now.getTime() >= start && now.getTime() < end;
  const remaining = (isLive ? end : start) - now.getTime();
  const parts = countdownParts(remaining);
  const minutesLeft = Math.max(0, Math.ceil(remaining / 60_000));
  const soon = !isLive && remaining > 0 && remaining <= SOON_MS;
  const label = !ready ? "Calculating…"
    : isLive ? (minutesLeft <= 0 ? "Ending now" : `Ends in ${minutesLeft} min`)
      : formatStartRelative(lesson.date, lesson.time, now);
  // The accent state is gated on `ready` so the server render and the first client paint agree.
  const state = !ready ? "" : isLive ? " is-live" : soon ? " is-soon" : "";
  const stateLabel = !ready ? "Next class" : isLive ? "Live now" : soon ? "Starting soon" : "Next class";

  // Before class the bar fills across the final hour; while live it tracks the lesson itself.
  const windowMs = isLive ? Math.max(end - start, 1) : HOUR_MS;
  const elapsed = isLive ? now.getTime() - start : windowMs - Math.min(remaining, windowMs);
  const progress = ready ? Math.min(100, Math.max(0, (elapsed / windowMs) * 100)) : 0;

  return <section className={`teacher-next-class ${variant}${state}`} data-testid="teacher-next-class" aria-label="Next class countdown">
    <div className="teacher-next-class-top">
      <span className="teacher-next-class-state">
        <i className="teacher-next-class-dot" aria-hidden="true" />
        {stateLabel}
      </span>
      <span className="teacher-next-class-badge">{formatLessonTime(lesson.time, lesson.endTime, timeOptions)}</span>
    </div>

    <div className="teacher-next-class-main">
      <div className="teacher-next-class-details">
        <span className={`avatar avatar-${lesson.studentColor || "indigo"}`}>{lesson.studentInitials}</span>
        <div className="teacher-next-class-copy">
          <strong className="teacher-next-class-title" title={lesson.title}>{lesson.title}</strong>
          <span className="teacher-next-class-meta">{lesson.studentName} · {formatLessonDate(lesson.date)}</span>
        </div>
      </div>

      <div className="teacher-next-class-clock" role="timer" aria-live="off" data-testid="next-class-countdown">
        <div className="teacher-next-class-segment">
          <strong>{ready ? pad(parts.hours) : "--"}</strong>
          <span>{isLive ? "hrs left" : "hours"}</span>
        </div>
        <span className="teacher-next-class-divider" aria-hidden="true"><i /><i /></span>
        <div className="teacher-next-class-segment">
          <strong>{ready ? pad(parts.minutes) : "--"}</strong>
          <span>{isLive ? "min left" : "minutes"}</span>
        </div>
        <span className="teacher-next-class-divider" aria-hidden="true"><i /><i /></span>
        <div className="teacher-next-class-segment is-accent">
          <strong>{ready ? pad(parts.seconds) : "--"}</strong>
          <span>{isLive ? "sec left" : "seconds"}</span>
        </div>
      </div>
    </div>

    <div className="teacher-next-class-timeline">
      <div className="teacher-next-class-track" aria-hidden="true">
        <i className="teacher-next-class-fill" style={{ width: `${progress}%` }} />
      </div>
      <div className="teacher-next-class-caption">
        <span className="teacher-next-class-label" data-testid="next-class-label">{label}</span>
        <span className="teacher-next-class-length">{isLive ? `Ends at ${formatLessonTime(lesson.endTime, undefined, timeOptions)}` : `${lesson.duration} min lesson`}</span>
      </div>
    </div>

    <div className="teacher-next-class-foot">
      {alarm.status !== "checking" && <div className="teacher-next-class-alert">
        {alarm.status === "on" ? <>
          <span className="teacher-next-class-alert-on"><i /> Alerts on</span>
          <button type="button" className="teacher-next-class-link" onClick={alarm.test}>Test chime</button>
        </> : alarm.status === "off" || alarm.status === "needs-permission" ? <>
          <span className="teacher-next-class-alert-hint">{remindersEnabled ? "Chime + pop-up 10 min and 1 min before class." : "Reminders are off in Settings. Turn them on for a chime and pop-up."}</span>
          <button type="button" className="teacher-next-class-alert-button" onClick={() => { onEnableReminders(); alarm.enable(); }}><Icon name="bell" size={13} /> {remindersEnabled ? "Enable alerts" : "Turn on reminders"}</button>
        </> : alarm.status === "denied" ? <span className="teacher-next-class-alert-blocked"><Icon name="bell" size={13} /> Alerts blocked in browser settings</span>
          : alarm.status === "unsupported" ? <span className="teacher-next-class-alert-blocked"><Icon name="bell" size={13} /> Alerts not supported here</span>
            : null}
      </div>}
      <button type="button" className="teacher-next-class-cta" onClick={() => onNavigate("Lessons")}>{isLive ? "Open classroom" : "Open lesson"} <Icon name="arrow" size={14} /></button>
    </div>
  </section>;
}
