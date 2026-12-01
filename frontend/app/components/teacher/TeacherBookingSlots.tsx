"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import TeacherSlotInspector from "./TeacherSlotInspector";
import TeacherUpcomingToday from "./TeacherUpcomingToday";
import TeacherWeekGrid, { type SlotSelection } from "./TeacherWeekGrid";
import type { CancelLessonRequestInput, CompleteLessonInput } from "./useTeacherWorkspace";
import type { ServiceCall } from "../../lib/school/services";
import { todayISO } from "../../lib/student";
import { buildWeekSlots, deriveWeek, formatWeekRange, shiftWeek, weekDates, weekStartOf } from "../../lib/teacherWeek";
import type {
  TeacherLesson,
  TeacherSlotClosure,
  TeacherSlotOpening,
  TeacherStudent,
} from "../../lib/types";

type BookingSlotsProps = {
  lessons: TeacherLesson[];
  students: TeacherStudent[];
  timezone: string;
  closedSlots: TeacherSlotClosure[];
  openedSlots: TeacherSlotOpening[];
  onRequestSlotClosure: (date: string, time: string, reason: string) => ServiceCall<unknown>;
  onCancelSlotClosureRequest: (date: string, time: string) => ServiceCall<unknown>;
  onOpenSlot: (date: string, time: string) => ServiceCall<unknown>;
  onCompleteLesson: (id: string, input: CompleteLessonInput) => ServiceCall<unknown>;
  onRequestLessonCancellation: (id: string, input: CancelLessonRequestInput) => ServiceCall<unknown>;
  onWithdrawLessonCancellationRequest: (id: string) => ServiceCall<unknown>;
  onNavigate: (page: string) => void;
  onNotice: (message: string) => void;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STACK_BREAKPOINT = 1000;

/** Teacher "Booking slots": a Monday-first weekly grid with a sticky Active Slot Inspector. */
export default function TeacherBookingSlots({ lessons, students, timezone, closedSlots, openedSlots, onNavigate, onNotice, ...actions }: BookingSlotsProps) {
  const [weekStart, setWeekStart] = useState(() => weekStartOf(todayISO()));
  const [jumpDate, setJumpDate] = useState(() => todayISO());
  const [selection, setSelection] = useState<SlotSelection | null>(null);
  const [now, setNow] = useState(() => new Date());
  const inspectorRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // The slot composition never depends on the clock; only the cheap derive pass re-runs on the tick.
  const weekSlots = useMemo(
    () => buildWeekSlots({ weekStart, closures: closedSlots, openedSlots, lessons }),
    [weekStart, closedSlots, openedSlots, lessons],
  );
  const week = useMemo(() => deriveWeek(weekSlots, lessons, now), [weekSlots, lessons, now]);
  const selectedCell = selection
    ? week.days.find((day) => day.date === selection.date)?.cells.find((cell) => cell.time === selection.time) ?? null
    : null;

  function goToWeek(next: string) {
    setWeekStart(next);
    if (selection && !weekDates(next).includes(selection.date)) setSelection(null);
  }

  function jumpTo(value: string) {
    setJumpDate(value);
    if (!ISO_DATE.test(value) || Number.isNaN(new Date(`${value}T12:00:00`).getTime())) return;
    goToWeek(weekStartOf(value));
  }

  function goToday() {
    const today = todayISO();
    setJumpDate(today);
    goToWeek(weekStartOf(today));
  }

  function select(next: SlotSelection) {
    setSelection(next);
    if (window.innerWidth >= STACK_BREAKPOINT) return;
    window.requestAnimationFrame(() => {
      const panel = inspectorRef.current;
      if (!panel) return;
      const rect = panel.getBoundingClientRect();
      if (rect.top < 0 || rect.top > window.innerHeight - 80) panel.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  return <div className="role-workspace teacher-page">
    <section className="page-heading student-page-heading">
      <div><p className="eyebrow">TEACHER AVAILABILITY</p><h1>Booking slots</h1><p className="subheading">Slots stay closed until you open them. Opening is instant; closing a slot needs manager approval.</p></div>
      <div className="page-heading-actions">
        <button type="button" className="primary-button" onClick={() => onNavigate("Lessons")}><Icon name="video" size={15} /> View lessons</button>
      </div>
    </section>

    <section className="teacher-week-page">
      <div className="teacher-week-split">
        <div className="panel teacher-week-panel">
          <div className="teacher-week-toolbar">
            <div className="teacher-slot-nav">
              <button type="button" aria-label="Previous week" onClick={() => goToWeek(shiftWeek(weekStart, -1))}><Icon name="chevronLeft" size={15} /></button>
              <button type="button" className="teacher-week-today" onClick={goToday}>Today</button>
              <button type="button" aria-label="Next week" onClick={() => goToWeek(shiftWeek(weekStart, 1))}><Icon name="chevronRight" size={15} /></button>
            </div>
            <strong className="teacher-week-range-label" data-testid="week-range">{formatWeekRange(weekStart)}</strong>
            <label className="teacher-slot-date"><Icon name="calendar" size={15} /><input type="date" value={jumpDate} onChange={(event) => jumpTo(event.target.value)} aria-label="Booking slot date" /></label>
          </div>
          <TeacherWeekGrid week={week} selection={selection} timezone={timezone} now={now} onSelect={select} />
        </div>

        <div className="teacher-week-side">
          <TeacherSlotInspector ref={inspectorRef} cell={selectedCell} students={students} now={now} onNotice={onNotice} {...actions} />
          <TeacherUpcomingToday lessons={lessons} now={now} onNotice={onNotice} />
        </div>
      </div>
    </section>
  </div>;
}
