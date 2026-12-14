"use client";

import Icon from "../Icon";
import JoinMeetingButton, { safeMeetingHref } from "../shared/JoinMeetingButton";
import { canJoinLesson, formatStartRelative, slotStartDate } from "../../lib/scheduling";
import { formatLessonTime } from "../../lib/lesson-time";
import { toISODate } from "../../lib/student";
import { classifyRoom, classroomNotice, launchClassroom } from "../../lib/teacherClassroom";
import type { TeacherLesson } from "../../lib/types";

type UpcomingTodayProps = {
  lessons: TeacherLesson[];
  now: Date;
  /** False during the first render, when relative labels are hidden to avoid hydration drift. */
  ready?: boolean;
  onNotice: (message: string) => void;
  /** Viewer profile timezone used by the `showLocalTimezone` preference. */
  timezone?: string;
  /** Append the timezone label to the lesson time, from `showLocalTimezone`. */
  showTimezone?: boolean;
};

/** Today's confirmed classes that have not ended yet, in 24-hour time, each with a Join button. */
export default function TeacherUpcomingToday({ lessons, now, ready = true, onNotice, timezone = "", showTimezone = false }: UpcomingTodayProps) {
  const timeOptions = { timezone, showTimezone };
  const today = toISODate(now);
  const upcoming = lessons
    .filter((lesson) => lesson.date === today && (lesson.status === "scheduled" || lesson.status === "live") && canJoinLesson(lesson, now))
    .sort((a, b) => a.time.localeCompare(b.time));

  async function join(lesson: TeacherLesson) {
    const outcome = await launchClassroom(classifyRoom(lesson.roomCode));
    onNotice(classroomNotice(outcome, lesson));
  }

  return <section className="panel teacher-week-upcoming" data-testid="upcoming-today" aria-label="Upcoming today">
    <div className="teacher-week-upcoming-head"><Icon name="clock" size={15} /><h2>Upcoming Today</h2></div>
    {upcoming.length === 0
      ? <p className="teacher-week-hint" data-testid="upcoming-today-empty">No more classes today.</p>
      : <ul>
        {upcoming.map((lesson) => <li key={lesson.id} data-testid="upcoming-today-item">
          <strong className="teacher-week-upcoming-time">{formatLessonTime(lesson.time, undefined, timeOptions)}</strong>
          <span className="teacher-week-upcoming-student" title={lesson.studentName}>
            {lesson.studentName}
            <small>{ready ? (lesson.status === "live" || slotStartDate(lesson.date, lesson.time).getTime() <= now.getTime() ? "Live now" : formatStartRelative(lesson.date, lesson.time, now)) : ""}</small>
          </span>
          <JoinMeetingButton
            meetingUrl={lesson.meetingUrl}
            className="primary-button compact-button"
            iconSize={13}
            disabled={!safeMeetingHref(lesson.meetingUrl) && classifyRoom(lesson.roomCode).type === "none"}
            onUnavailable={() => void join(lesson)}
          />
        </li>)}
      </ul>}
  </section>;
}
