"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Icon from "../Icon";
import TeacherNextClass from "./TeacherNextClass";
import TeacherSlotInspector from "./TeacherSlotInspector";
import TeacherUpcomingToday from "./TeacherUpcomingToday";
import TeacherWeekGrid, { type SlotSelection } from "./TeacherWeekGrid";
import WeekToolbar from "../shared/WeekToolbar";
import type { CancelLessonRequestInput, CompleteLessonInput } from "./useTeacherWorkspace";
import type { ServiceCall } from "../../lib/school/services";
import type { LessonAlarm } from "../../lib/hooks/useLessonAlarm";
import { todayISO } from "../../lib/student";
import { buildWeekSlots, deriveWeek, shiftWeek, weekDates, weekStartOf } from "../../lib/teacherWeek";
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
  /** 1-second clock for the countdown card; the grid keeps its own 30-second tick. */
  liveNow: Date;
  liveReady: boolean;
  alarm: LessonAlarm;
  remindersEnabled: boolean;
  onEnableReminders: () => void;
  onRequestSlotClosure: (date: string, time: string, reason: string) => ServiceCall<unknown>;
  onCancelSlotClosureRequest: (date: string, time: string) => ServiceCall<unknown>;
  onOpenSlot: (date: string, time: string) => ServiceCall<unknown>;
  onCompleteLesson: (id: string, input: CompleteLessonInput) => ServiceCall<unknown>;
  onRequestLessonCancellation: (id: string, input: CancelLessonRequestInput) => ServiceCall<unknown>;
  onWithdrawLessonCancellationRequest: (id: string) => ServiceCall<unknown>;
  onNavigate: (page: string) => void;
  onNotice: (message: string) => void;
  /** Denser schedule rows, from the `compactSchedule` preference. */
  compact?: boolean;
  /** Append the timezone label to lesson times, from `showLocalTimezone`. */
  showTimezone?: boolean;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const STACK_BREAKPOINT = 1000;

/** Teacher "Booking slots": a Monday-first weekly grid with a sticky Active Slot Inspector. */
export default function TeacherBookingSlots({ lessons, students, timezone, closedSlots, openedSlots, liveNow, liveReady, alarm, remindersEnabled, onEnableReminders, onNavigate, onNotice, compact = false, showTimezone = false, ...actions }: BookingSlotsProps) {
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

  return <div className={`role-workspace teacher-page${compact ? " is-compact" : ""}`}>
    <section className="page-heading student-page-heading">
      <div><p className="eyebrow">TEACHER AVAILABILITY</p><h1>Booking slots</h1><p className="subheading">Slots stay closed until you open them. Opening is instant; closing a slot needs manager approval.</p></div>
      <div className="page-heading-actions">
        <button type="button" className="primary-button" onClick={() => onNavigate("Lessons")}><Icon name="video" size={15} /> View lessons</button>
      </div>
    </section>

    <section className="teacher-week-page">
      <div className="teacher-week-split">
        <div className="panel teacher-week-panel">
          <WeekToolbar weekStart={weekStart} jumpDate={jumpDate} onPrev={() => goToWeek(shiftWeek(weekStart, -1))} onNext={() => goToWeek(shiftWeek(weekStart, 1))}
            onToday={goToday} onJump={jumpTo} dateAriaLabel="Booking slot date" />
          <TeacherWeekGrid week={week} selection={selection} timezone={timezone} now={now} onSelect={select} />
        </div>

        <div className="teacher-week-side">
          <TeacherNextClass
            lessons={lessons}
            now={liveNow}
            ready={liveReady}
            alarm={alarm}
            remindersEnabled={remindersEnabled}
            onEnableReminders={onEnableReminders}
            onNavigate={onNavigate}
            timezone={timezone}
            showTimezone={showTimezone}
          />
          <TeacherSlotInspector ref={inspectorRef} cell={selectedCell} students={students} now={now} onNotice={onNotice} {...actions} />
          <TeacherUpcomingToday lessons={lessons} now={liveNow} ready={liveReady} onNotice={onNotice} timezone={timezone} showTimezone={showTimezone} />
        </div>
      </div>
    </section>
  </div>;
}
