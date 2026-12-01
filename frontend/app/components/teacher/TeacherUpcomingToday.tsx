"use client";

import Icon from "../Icon";
import { canJoinLesson } from "../../lib/scheduling";
import { toISODate } from "../../lib/student";
import { classifyRoom, classroomNotice, launchClassroom } from "../../lib/teacherClassroom";
import type { TeacherLesson } from "../../lib/types";

type UpcomingTodayProps = {
  lessons: TeacherLesson[];
  now: Date;
  onNotice: (message: string) => void;
};

/** Today's confirmed classes that have not ended yet, in 24-hour time, each with a Join button. */
export default function TeacherUpcomingToday({ lessons, now, onNotice }: UpcomingTodayProps) {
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
          <strong className="teacher-week-upcoming-time">{lesson.time}</strong>
          <span title={lesson.studentName}>{lesson.studentName}</span>
          <button type="button" className="primary-button compact-button" disabled={classifyRoom(lesson.roomCode).type === "none"} onClick={() => void join(lesson)}><Icon name="video" size={13} /> Join</button>
        </li>)}
      </ul>}
  </section>;
}
